// Every formula. Everything shown in the app is worked out here from the raw rows.
import { CARD_COLOURS, CATEGORIES } from './lists'
import type { Card, Data, Expense, Loan, Month, Who } from './types'

export type Whose = 'Me' | 'Roommate' | 'Both'
export interface Row { name: string; value: number }

export const sum = <T>(list: T[], f: (x: T) => number): number => list.reduce((total, x) => total + f(x), 0)

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
const parts = (date: string) => date.split('-').map(Number)
export const addMonths = (month: string, n: number) => { const [y, m] = parts(month); return iso(y, m - 1 + n, 1).slice(0, 7) }
const cardOf = (d: Data, name: string): Card | undefined => d.cards.find(c => c.name === name)
export const cardColour = (d: Data, name: string): string => CARD_COLOURS.at(d.cards.findIndex(c => c.name === name) % CARD_COLOURS.length)!
export const whoName = (d: Data, who: Who | Whose): string => (who === 'Me' ? d.settings.myName : who === 'Roommate' ? d.settings.roommateName : who)

export function finalAmount(d: Data, e: Expense): number {
  const pct = e.discountPct ?? (e.discountRs === null ? cardOf(d, e.card)?.discountPct ?? 0 : 0)
  return (e.refund ? -1 : 1) * (e.amount * (1 - pct) - (e.discountRs ?? 0))
}

// Half a paisa of slack, for float maths.
export const overDiscounted = (e: Pick<Expense, 'amount' | 'discountPct' | 'discountRs'>): boolean =>
  (e.discountRs ?? 0) - e.amount * (1 - (e.discountPct ?? 0)) > 0.005

export function roommateOwes(d: Data, e: Expense): number {
  if (e.who === 'Me') return 0
  return finalAmount(d, e) * (e.who === 'Shared' ? d.settings.sharedShare : 1)
}

export const myShare = (d: Data, e: Expense): number => finalAmount(d, e) - roommateOwes(d, e)

export const amountFor = (d: Data, whose: Whose) => (e: Expense): number =>
  whose === 'Me' ? myShare(d, e) : whose === 'Roommate' ? roommateOwes(d, e) : finalAmount(d, e)

export function statementCloses(d: Data, date: string, cardName: string): string | null {
  const start = cardOf(d, cardName)?.cycleStart
  if (!start) return null
  const [y, m, day] = parts(date)
  return iso(y, m - 1 + (day >= start ? 1 : 0), start - 1)
}

// The day before the close, so a statement closing on the 1st settles with the month it covers.
export function settleMonth(d: Data, date: string, cardName: string): string {
  const closes = statementCloses(d, date, cardName)
  if (!closes) return date.slice(0, 7)
  const [y, m, day] = parts(closes)
  return iso(y, m - 1, day - 1).slice(0, 7)
}

// A mistyped year would add a Monthly Split row for every month in between.
export const FIRST_YEAR = 2020
export const lastYear = (today: string) => +today.slice(0, 4) + 1
export function yearAllowed(date: string, last: number): boolean { const [y] = parts(date); return y >= FIRST_YEAR && y <= last }

export const pending = (l: Loan): number => l.amount - (l.received ?? 0)
// Someone who repaid too much doesn't lower what the others owe.
export const stillOwed = (loans: Loan[]): number => sum(loans, l => Math.max(0, pending(l)))

export const inMonth =(d: Data, month: string): Expense[] => d.expenses.filter(e => e.month === month)

const monthOf = (d: Data, month: string): Month => d.months.find(m => m.month === month) ?? { month, electricity: null, received: null, tab: null }
export const isRemoved = (d: Data, month: string): boolean => monthOf(d, month).tab === false

export function roommateMonth(d: Data, month: string) {
  const { electricity: bill, received } = monthOf(d, month)
  const card = sum(inMonth(d, month), e => roommateOwes(d, e))
  const rent = d.settings.rent * d.settings.rentShare
  const electricity = (bill ?? 0) * d.settings.electricityShare
  const total = card + rent + electricity
  return { month, bill, card, rent, electricity, total, received, due: total - (received ?? 0) }
}

export const byCategory = (d: Data, month: string, whose: Whose): Row[] =>
  Object.keys(CATEGORIES).map(name => ({ name, value: sum(inMonth(d, month).filter(e => e.category === name), amountFor(d, whose)) }))

export const myMonth = (d: Data, month: string): Row[] => [
  ...byCategory(d, month, 'Me'),
  { name: 'Rent (my share)', value: d.settings.rent * (1 - d.settings.rentShare) },
  { name: 'Electricity (my share)', value: (monthOf(d, month).electricity ?? 0) * (1 - d.settings.electricityShare) },
]

// Share of what was spent, before refunds: after them the total can be near zero, which gave shares of 50000%.
export function shareIn(rows: Row[]) {
  const spent = sum(rows, r => Math.max(0, r.value))
  return (r: Row): number => (r.value > 0 ? r.value / spent : 0)
}

export function ranked(rows: Row[]) {
  const share = shareIn(rows)
  return rows.filter(r => Math.abs(r.value) >= 0.5).sort((a, b) => b.value - a.value).map(r => ({ ...r, share: share(r) }))
}

export function cardCycle(d: Data, card: Card, today: string): { closes: string | null; spent: number | null } {
  const closes = statementCloses(d, today, card.name)
  if (!closes) return { closes, spent: null }
  const open = d.expenses.filter(e => e.card === card.name && statementCloses(d, e.date, e.card) === closes)
  return { closes, spent: sum(open, e => (e.refund ? -e.amount : e.amount)) }
}

export function monthList(d: Data, today: string): string[] {
  const used = [...d.expenses, ...d.months.filter(m => m.electricity !== null || m.received !== null || m.tab)].map(x => x.month)
  const last = ['2027-12', addMonths(today, 1), ...used].sort().at(-1)!
  const list = [['2026-12', ...used].sort()[0]]
  while (list.at(-1)! < last) list.push(addMonths(list.at(-1)!, 1))
  return list
}

// The month tabs: this month, the next, any with expenses and any added by hand, without the removed ones.
export function monthsInUse(d: Data, today: string): string[] {
  const now = today.slice(0, 7)
  const all = [now, addMonths(now, 1), ...d.expenses.map(e => e.month), ...d.months.filter(m => m.tab).map(m => m.month)]
  const shown = [...new Set(all)].filter(m => !isRemoved(d, m)).sort()
  return shown.length ? shown : [now] // the screens always need a month to show
}

export function toCsv(d: Data): string {
  const cell = (v: string | number | null) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
  const typed = (s: string) => s.replace(/^[=+\-@]/, "'$&") // or Excel would run it as a formula
  const head = ['Date', 'Card', 'Description', 'Category', 'Amount', 'Discount %', 'Discount ₹', 'Refund?', 'Final amount', 'Who used it', typed(`${whoName(d, 'Roommate')} owes`), 'Settle month', 'Statement closes', 'My share']
  const rows = d.expenses.map(e => [
    e.date, typed(e.card), typed(e.description),
    e.category, e.amount, e.discountPct === null ? null : +(e.discountPct * 100).toFixed(4), e.discountRs, e.refund ? 'Yes' : null,
    finalAmount(d, e).toFixed(2), typed(whoName(d, e.who)), roommateOwes(d, e).toFixed(2), e.month, statementCloses(d, e.date, e.card), myShare(d, e).toFixed(2),
  ])
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
}
