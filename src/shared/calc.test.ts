import { expect, test } from 'vitest'
import { byCategory, cardColour, cardCycle, finalAmount, monthList, monthsInUse, myMonth, myShare, overDiscounted, ranked, roommateMonth, roommateOwes, settleMonth, statementCloses, stillOwed, sum, toCsv, yearAllowed } from './calc'
import type { Data, Expense } from './types'

const J = 'Jupiter RuPay Card', S = 'Swiggy HDFC Card', A = 'Amazon ICICI Card'

const data = (expenses: Expense[] = [], over: Partial<Data> = {}): Data => ({
  expenses,
  months: [{ month: '2026-12', electricity: 1860, received: 15000, tab: null }],
  settings: { rent: 18000, rentShare: 0.5, electricityShare: 0.5, sharedShare: 0.5, myName: 'Me', roommateName: 'Roommate' },
  cards: [
    { name: J, cycleStart: 17, dueDay: null, discountPct: null, removed: false },
    { name: S, cycleStart: 23, dueDay: null, discountPct: null, removed: false },
    { name: A, cycleStart: 2, dueDay: null, discountPct: 0.05, removed: false },
    { name: 'UPI', cycleStart: null, dueDay: null, discountPct: null, removed: false },
  ],
  loans: [],
  ...over,
})
const exp = (over: Partial<Expense> = {}): Expense => ({
  id: 'x', date: '2026-12-10', card: J, description: 'Dinner', category: 'Food & Dining', amount: 1000,
  discountPct: null, discountRs: null, refund: false, who: 'Me', month: '2026-12', ...over,
})

test('final amount: % off, ₹ off, both, refund', () => {
  const d = data()
  expect(finalAmount(d, exp())).toBe(1000)
  expect(finalAmount(d, exp({ discountPct: 0.1 }))).toBe(900)
  expect(finalAmount(d, exp({ discountRs: 350 }))).toBe(650)
  expect(finalAmount(d, exp({ discountPct: 0.1, discountRs: 50 }))).toBe(850)
  expect(finalAmount(d, exp({ discountPct: 0.1, refund: true }))).toBe(-900)
})

test("final amount: the card's default % applies only when both discounts are blank", () => {
  const d = data()
  expect(finalAmount(d, exp({ card: A }))).toBe(950)
  expect(finalAmount(d, exp({ card: A, discountPct: 0 }))).toBe(1000)
  expect(finalAmount(d, exp({ card: A, discountRs: 10 }))).toBe(990)
})

test('who pays: roommate + me always add up to the final amount', () => {
  const d = data([], { settings: { ...data().settings, sharedShare: 0.4 } })
  for (const [who, his, mine] of [['Me', 0, 900], ['Roommate', 900, 0], ['Shared', 360, 540]] as const) {
    const e = exp({ who, discountPct: 0.1 })
    expect(roommateOwes(d, e)).toBe(his)
    expect(myShare(d, e)).toBe(mine)
  }
})

test('statement closes the day before the cycle day, this month or next', () => {
  const d = data()
  expect(statementCloses(d, '2026-12-16', J)).toBe('2026-12-16')
  expect(statementCloses(d, '2026-12-17', J)).toBe('2027-01-16')
  expect(statementCloses(d, '2026-12-01', A)).toBe('2026-12-01')
  expect(statementCloses(d, '2026-12-02', A)).toBe('2027-01-01')
  expect(statementCloses(d, '2026-12-16', 'UPI')).toBeNull()
})

test('settle month: the statement month, but one closing on the 1st counts as the month before', () => {
  const d = data()
  expect(settleMonth(d, '2026-12-16', J)).toBe('2026-12')
  expect(settleMonth(d, '2026-12-17', J)).toBe('2027-01')
  expect(settleMonth(d, '2026-12-10', A)).toBe('2026-12')
  expect(settleMonth(d, '2026-12-28', 'UPI')).toBe('2026-12')
})

test("roommate's month: card part + rent + electricity − received", () => {
  const d = data([exp({ who: 'Shared', discountPct: 0.1 }), exp({ who: 'Roommate', month: '2027-01' })])
  expect(roommateMonth(d, '2026-12')).toEqual({ month: '2026-12', bill: 1860, card: 450, rent: 9000, electricity: 930, total: 10380, received: 15000, due: -4620 })
  expect(roommateMonth(d, '2027-01')).toEqual({ month: '2027-01', bill: null, card: 1000, rent: 9000, electricity: 0, total: 10000, received: null, due: 10000 })
})

test('my month includes rent and electricity; the category split does not', () => {
  const d = data([exp({ who: 'Shared' }), exp({ who: 'Roommate', category: 'Travel' })])
  expect(sum(myMonth(d, '2026-12'), r => r.value)).toBe(500 + 9000 + 930)
  expect(sum(byCategory(d, '2026-12', 'Me'), r => r.value)).toBe(500)
  expect(sum(byCategory(d, '2026-12', 'Roommate'), r => r.value)).toBe(1500)
  expect(sum(byCategory(d, '2026-12', 'Both'), r => r.value)).toBe(2000)
})

test('ranked: biggest first, empty categories dropped, shares of the total', () => {
  expect(ranked([{ name: 'a', value: 25 }, { name: 'b', value: 0 }, { name: 'c', value: 75 }]))
    .toEqual([{ name: 'c', value: 75, share: 0.75 }, { name: 'a', value: 25, share: 0.25 }])
  expect(ranked([])).toEqual([])
})

test('shares: part of what was spent, so refunds that cancel it out never give 50000%', () => {
  expect(ranked([{ name: 'a', value: 500 }, { name: 'b', value: -500 }])).toEqual([{ name: 'a', value: 500, share: 1 }, { name: 'b', value: -500, share: 0 }])
  expect(ranked([{ name: 'a', value: 300 }, { name: 'b', value: 100 }, { name: 'c', value: -9000 }]).map(r => r.share)).toEqual([0.75, 0.25, 0])
  expect(ranked([{ name: 'a', value: -500 }]).map(r => r.share)).toEqual([0])
})

test('a discount can equal the amount but not pass it', () => {
  expect(overDiscounted({ amount: 100, discountPct: null, discountRs: 100 })).toBe(false)
  expect(overDiscounted({ amount: 100.1, discountPct: 0.1, discountRs: 90.09 })).toBe(false) // 90.08999999999999 in float maths
  expect(overDiscounted({ amount: 100, discountPct: null, discountRs: 100.01 })).toBe(true)
  expect(overDiscounted({ amount: 100, discountPct: 1, discountRs: 50 })).toBe(true)
})

test('card cycle: raw amounts minus refunds, only from the open statement', () => {
  const d = data([
    exp({ date: '2026-12-16' }), // closed on the 16th
    exp({ date: '2026-12-17', discountPct: 0.1 }),
    exp({ date: '2026-12-20', amount: 200, refund: true }),
    exp({ date: '2026-12-20', card: S }),
  ])
  expect(cardCycle(d, d.cards[0], '2026-12-28')).toEqual({ closes: '2027-01-16', spent: 800 })
  expect(cardCycle(d, d.cards[3], '2026-12-28')).toEqual({ closes: null, spent: null }) // no cycle day, no statement
})

test('card colours: by place, and they start again after the last', () => {
  const [card] = data().cards
  const d = data([], { cards: Array.from({ length: 10 }, (_, i) => ({ ...card, name: `Card ${i}` })) })
  expect(cardColour(d, 'Card 0')).toBe('#dcd0f7')
  expect(cardColour(d, 'Card 1')).not.toBe('#dcd0f7')
  expect(cardColour(d, 'Card 9')).toBe('#dcd0f7')
})

test('months: run to Dec 2027, then keep going one month ahead of today', () => {
  const list = monthList(data(), '2026-12-28')
  expect([list.length, list[0], list.at(-1)]).toEqual([13, '2026-12', '2027-12'])
  expect(monthList(data(), '2027-12-05').at(-1)).toBe('2028-01')
  expect(monthList(data([exp({ month: '2026-11' })]), '2026-12-28')[0]).toBe('2026-11')
})

test('months: one with a bill or a payment stays listed without expenses; a cleared one does not', () => {
  const first = (electricity: number | null, received: number | null) => monthList(data([], { months: [{ month: '2026-09', electricity, received, tab: null }] }), '2026-12-28')[0]
  expect([first(500, null), first(null, 0), first(null, null)]).toEqual(['2026-09', '2026-09', '2026-12'])
})

test('month tabs: this month, the next, and every month with expenses', () => {
  expect(monthsInUse(data(), '2026-12-28')).toEqual(['2026-12', '2027-01'])
  expect(monthsInUse(data([exp(), exp({ month: '2027-01' })]), '2027-02-03')).toEqual(['2026-12', '2027-01', '2027-02', '2027-03'])
})

const tabs = (changes: Record<string, boolean>) => ({ months: Object.entries(changes).map(([month, tab]) => ({ month, electricity: null, received: null, tab })) })

test('month tabs: any month can be added or removed, but one always stays', () => {
  const used = [exp(), exp({ month: '2027-01' }), exp({ month: '2027-02' })]
  expect(monthsInUse(data(used, tabs({ '2027-01': false })), '2027-02-03')).toEqual(['2026-12', '2027-02', '2027-03'])
  expect(monthsInUse(data([], tabs({ '2026-06': true, '2027-09': true })), '2026-12-28')).toEqual(['2026-06', '2026-12', '2027-01', '2027-09'])
  expect(monthsInUse(data([], tabs({ '2026-12': false, '2027-01': false })), '2026-12-28')).toEqual(['2026-12'])
  expect(monthList(data([], tabs({ '2026-06': true })), '2026-12-28')[0]).toBe('2026-06') // so a bill can be typed for it
})

test('a removed month leaves the tabs, but its amounts stay', () => {
  const before = data([exp({ who: 'Shared' }), exp({ month: '2027-01' })])
  const after = { ...before, months: before.months.map(m => ({ ...m, tab: false })) }
  expect(monthsInUse(after, '2027-01-05')).toEqual(['2027-01', '2027-02'])
  expect(monthList(after, '2027-01-05')).toEqual(monthList(before, '2027-01-05'))
  expect(roommateMonth(after, '2026-12')).toEqual(roommateMonth(before, '2026-12'))
  expect(myMonth(after, '2026-12')).toEqual(myMonth(before, '2026-12'))
})

test("still to get back: someone who repaid too much doesn't lower what others owe", () => {
  const loan = { id: 'x', date: '2026-12-10', person: 'Friend', reason: '', amount: 1500, received: null }
  expect(stillOwed([loan, { ...loan, amount: 1000, received: 1300 }, { ...loan, amount: 200, received: 50 }])).toBe(1650)
})

test('years: a mistyped one is caught, an empty date too', () => {
  expect(['2020-01-01', '2027-12-31'].map(d => yearAllowed(d, 2027))).toEqual([true, true])
  expect(['', '0026-12-10', '2019-12-31', '2028-01-01', '20266-12-10'].map(d => yearAllowed(d, 2027))).toEqual([false, false, false, false, false])
})

test("CSV: a description can't run as a formula, and a refund's minus stays a number", () => {
  for (const description of ['=1+1', '+91 98765', '-5 off', '@home']) {
    expect(toCsv(data([exp({ description, refund: true })])).split('\r\n')[1]).toMatch(new RegExp(`,'\\${description.replace('+1', '\\+1')},.*,-1000\\.00,`))
  }
})

test("CSV: shows the names you picked, and they can't run as formulas either", () => {
  const d = data([exp({ card: '=1+1', who: 'Roommate' })], { settings: { ...data().settings, roommateName: '@Ravi' } })
  const [head, row] = toCsv(d).split('\r\n')
  expect(head).toContain(",'@Ravi owes,")
  expect(row).toMatch(/^2026-12-10,'=1\+1,.*,'@Ravi,/)
})

test('CSV: one line per expense, quotes and commas survive', () => {
  const csv = toCsv(data([exp({ description: 'Tea, "special"', who: 'Shared', discountPct: 0.1 })]))
  expect(csv.split('\r\n')).toEqual([
    'Date,Card,Description,Category,Amount,Discount %,Discount ₹,Refund?,Final amount,Who used it,Roommate owes,Settle month,Statement closes,My share',
    '2026-12-10,Jupiter RuPay Card,"Tea, ""special""",Food & Dining,1000,10,,,900.00,Shared,450.00,2026-12,2026-12-16,450.00',
  ])
})
