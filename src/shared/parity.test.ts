// Compares the app's results with the ones the Sheet worked out itself. Skipped when the private export isn't there.
import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { cardCycle, finalAmount, myMonth, myShare, roommateMonth, roommateOwes, settleMonth, statementCloses, stillOwed, sum } from './calc'
import type { Data } from './types'

interface Sheet {
  rows: Record<string, { final: number; roommate: number; mine: number; closes: string | null }>
  roommateMonths: Record<string, number[]>
  myMonths: Record<string, number>
  myCategories: { month: string; values: Record<string, number>; uncategorised: number }
  cards: Record<string, [string, number]>
  owedToMe: number
}

const FILE = 'data/sheet.xlsx'

describe.skipIf(!existsSync(FILE))('same numbers as the Sheet', () => {
  const { data, sheet } = existsSync(FILE)
    ? (JSON.parse(execFileSync('python3', ['scripts/import_sheet.py', '--print'], { encoding: 'utf8' })) as { data: Data; sheet: Sheet })
    : ({} as { data: Data; sheet: Sheet })

  test('every expense: final amount, roommate owes, my share, statement date', () => {
    expect(data.expenses.length).toBeGreaterThan(100)
    expect(Object.keys(sheet.rows)).toHaveLength(data.expenses.length)
    for (const e of data.expenses) {
      const own = sheet.rows[e.id], name = `${e.date} ${e.description}`
      expect(finalAmount(data, e), name).toBeCloseTo(own.final, 6)
      expect(roommateOwes(data, e), name).toBeCloseTo(own.roommate, 6)
      expect(myShare(data, e), name).toBeCloseTo(own.mine, 6)
      expect(statementCloses(data, e.date, e.card), name).toBe(own.closes)
    }
  })

  test("every month of the roommate's split", () => {
    for (const [month, own] of Object.entries(sheet.roommateMonths)) {
      const m = roommateMonth(data, month)
      ;[m.card, m.rent, m.electricity, m.total, m.due].forEach((v, i) => expect(v, month).toBeCloseTo(own[i], 6))
    }
  })

  test('what I spent: every month, and every category of the picked month', () => {
    for (const [month, own] of Object.entries(sheet.myMonths)) expect(sum(myMonth(data, month), r => r.value), month).toBeCloseTo(own, 6)
    expect(sheet.myCategories.uncategorised).toBe(0)
    const rows = myMonth(data, sheet.myCategories.month)
    expect(rows.map(r => r.name)).toEqual(Object.keys(sheet.myCategories.values))
    for (const r of rows) expect(r.value, r.name).toBeCloseTo(sheet.myCategories.values[r.name], 6)
  })

  test('card cycles on the day of the export, and money owed to me', () => {
    const day = statSync(FILE).mtime.toLocaleDateString('en-CA')
    for (const card of data.cards) {
      const { closes, spent } = cardCycle(data, card, day)
      expect(closes).toBe(sheet.cards[card.name][0])
      expect(spent).toBeCloseTo(sheet.cards[card.name][1], 6)
    }
    expect(stillOwed(data.loans)).toBeCloseTo(sheet.owedToMe, 6)
  })

  test('the month the form suggests is the one Aman picked, for all but one old row', () => {
    const off = data.expenses.filter(e => settleMonth(data, e.date, e.card) !== e.month)
    expect(off.map(e => [e.date, e.card])).toEqual([['2026-11-22', 'Swiggy HDFC Card']])
  })
})
