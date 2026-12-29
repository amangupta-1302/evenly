import { lastYear, overDiscounted, yearAllowed } from '../src/shared/calc'
import { CARDS, CATEGORIES, WHO } from '../src/shared/lists'
import type { Expense, FieldTable, Loan } from '../src/shared/types'

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export const isUuid = (s: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

const maxYear = () => lastYear(new Date().toISOString())

// A real calendar date: '2026-02-30' parses but rolls over to March, so compare it back.
function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || !yearAllowed(s, maxYear())) return false
  const t = Date.parse(`${s}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s
}

type Check = (v: unknown) => boolean
const isMonth: Check = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
// A December statement can settle in the next January, so one year more than a date.
const isSettleMonth: Check = v => isMonth(v) && yearAllowed(v as string, maxYear() + 1)
// 2 decimals at most: the database would round the rest without a word.
const money: Check = v => typeof v === 'number' && v >= 0 && v <= 1e8 && +v.toFixed(2) === v
const paid: Check = v => money(v) && v !== 0
const fraction: Check = v => typeof v === 'number' && v >= 0 && v <= 1
const day = (max: number): Check => v => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max
const orBlank = (check: Check): Check => v => v === null || check(v)
const oneOf = (list: object): Check => v => typeof v === 'string' && Object.hasOwn(list, v)
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export function parseExpense(b: unknown): Omit<Expense, 'id'> | null {
  if (!isObject(b)) return null
  const { date, card, category, amount, discountPct, discountRs, refund, who, month } = b
  const description = text(b.description)
  const ok = isDate(date) && oneOf(CARDS)(card) && description !== '' && description.length <= 200 && oneOf(CATEGORIES)(category) && paid(amount)
    && orBlank(fraction)(discountPct) && orBlank(money)(discountRs) && typeof refund === 'boolean' && oneOf(WHO)(who) && isSettleMonth(month)
  const expense = { date, card, description, category, amount, discountPct, discountRs, refund, who, month } as Omit<Expense, 'id'>
  return ok && !overDiscounted(expense) ? expense : null
}

export function parseLoan(b: unknown): Omit<Loan, 'id'> | null {
  if (!isObject(b)) return null
  const { date, amount, received } = b
  const person = text(b.person), reason = text(b.reason)
  const ok = isDate(date) && person !== '' && person.length <= 200 && reason.length <= 200 && paid(amount) && orBlank(money)(received)
  return ok ? ({ date, person, reason, amount, received } as Omit<Loan, 'id'>) : null
}

const FIELDS: Record<FieldTable, { key: (s: string) => boolean; fields: Record<string, Check> }> = {
  months: { key: isSettleMonth, fields: { electricity: orBlank(money), received: orBlank(money) } },
  settings: { key: s => s === 'flat', fields: { rent: money, rentShare: fraction, electricityShare: fraction, sharedShare: fraction, firstMonth: orBlank(isSettleMonth) } },
  cards: { key: () => true, fields: { cycleStart: day(28), dueDay: orBlank(day(31)), discountPct: orBlank(fraction) } },
  loans: { key: isUuid, fields: { amount: paid, received: orBlank(money) } },
}

export const isFieldTable = (s: string): s is FieldTable => Object.hasOwn(FIELDS, s)

export function parseField(table: string, key: string, b: unknown): { field: string; value: number | string | null } | null {
  if (!isFieldTable(table) || !isObject(b) || typeof b.field !== 'string') return null
  const { fields, key: isKey } = FIELDS[table]
  if (!isKey(key) || !Object.hasOwn(fields, b.field) || !fields[b.field](b.value)) return null
  return { field: b.field, value: b.value as number | string | null }
}
