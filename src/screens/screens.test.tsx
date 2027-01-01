import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Donut } from '../components/charts'
import type { Data } from '../shared/types'
import Expenses from './Expenses'
import { ExpenseForm } from './forms'
import MyExpenses from './MyExpenses'
import Phone from './Phone'
import Settings from './Settings'
import Transactions from './Transactions'

const data: Data = {
  expenses: [{ id: 'x', date: '2026-12-10', card: 'UPI', description: 'Dinner', category: 'Health', amount: 750, discountPct: null, discountRs: null, refund: false, who: 'Me', month: '2026-12' }],
  months: [], settings: { rent: 0, rentShare: 0.5, electricityShare: 0.5, sharedShare: 0.5, myName: 'Me', roommateName: 'Ravi' },
  cards: ['UPI', 'Cash'].map(name => ({ name, cycleStart: null, dueDay: null, discountPct: null, removed: false })),
  loans: [{ id: 'y', date: '2026-12-10', person: 'Friend', reason: '', amount: 500, received: null }],
}
const nothing = () => {}
const settings = (d: Data) => renderToStaticMarkup(<Settings data={d} saveField={async () => true} setTab={nothing} onAddCard={nothing} onLoan={nothing} />)

test('every list row has a visible Edit button', () => {
  const lists = [
    <Expenses data={data} month="2026-12" setTab={nothing} onEdit={nothing} />,
    <Transactions data={data} month="2026-12" whose="Me" onEdit={nothing} />,
  ]
  for (const list of lists) expect(renderToStaticMarkup(list)).toMatch(/<button[^>]*aria-label="Edit Dinner"[^>]*>Edit<\/button>/)
  expect(settings(data)).toMatch(/<button[^>]*aria-label="Edit Friend"[^>]*>Edit<\/button>/)
})

test('both transaction lists: every column except Edit has a filter, and the total is shown', () => {
  const month = renderToStaticMarkup(<Expenses data={data} month="2026-12" setTab={nothing} onEdit={nothing} />)
  const list = renderToStaticMarkup(<Transactions data={data} month="2026-12" whose="Me" onEdit={nothing} />)
  const filters = (html: string) => [...html.matchAll(/<button[^>]*aria-label="([^"]*), filter"/g)].map(m => m[1])
  expect(filters(month)).toEqual(['Date', 'Card', 'Description', 'Category', 'Amount', 'Discount %', 'Discount ₹', 'Refund?', 'Final amount', 'Who used it', 'Ravi owes', 'My share'])
  expect(filters(list)).toEqual(['Date', 'Description', 'Category', 'Card', 'Who used it', 'My share'])
  expect(month).toContain('<b>1</b> transaction · Final amount <b>₹750.00</b>')
  expect(list).toContain('<b>1</b> transaction · My share <b>₹750.00</b>')
})

test('a filter lists amounts that look the same once', () => {
  const [e] = data.expenses
  const expenses = [{ ...e, amount: 89.99 }, { ...e, id: 'z', amount: 99.99, discountPct: 0.1 }] // the second comes to 89.991
  const html = renderToStaticMarkup(<Expenses data={{ ...data, expenses }} month="2026-12" setTab={nothing} onEdit={nothing} />)
  const [, choices] = html.match(/aria-label="Filter Final amount"[^>]*>(.*?)<\/div>/)!
  expect(choices.match(/₹[\d.]+/g)).toEqual(['₹89.99'])
})

test("month tab: no yellow cells, because nothing there can be typed in", () => {
  expect(renderToStaticMarkup(<Expenses data={data} month="2026-12" setTab={nothing} onEdit={nothing} />)).not.toMatch(/<td class="[^"]*\bin\b/)
})

test('month tab: one in use can be removed, a removed one put back', () => {
  const d = { ...data, months: [['2026-12', false], ['2027-02', true], ['2027-03', true]].map(([month, tab]) => ({ month, electricity: null, received: null, tab }) as Data['months'][0]) }
  const button = (month: string) => renderToStaticMarkup(<Expenses data={d} month={month} setTab={nothing} onEdit={nothing} />).match(/>((?:Remove|Put back) \w+ \d+)</)?.[1]
  expect(['2026-12', '2027-02'].map(button)).toEqual(['Put back Dec 2026', 'Remove Feb 2027'])
})

test('a removed card is only offered on an expense that already has it, and the last card has no Remove', () => {
  const d = { ...data, cards: data.cards.map(c => ({ ...c, removed: c.name === 'UPI' })) }
  const offered = (expense: Data['expenses'][0] | null) =>
    [...renderToStaticMarkup(<ExpenseForm data={d} expense={expense} save={async () => ''} onClose={nothing} />).matchAll(/<option[^>]*>(UPI|Cash)</g)].map(m => m[1])
  expect(offered(null)).toEqual(['Cash'])
  expect(offered(data.expenses[0])).toEqual(['UPI', 'Cash'])
  expect(settings(d)).toContain('aria-label="Put back UPI"')
  expect(settings(d)).not.toContain('aria-label="Remove Cash"')
})

test('from the iPhone: nothing to show means nothing shown; what waits has its reason, and Fix if it can be read', () => {
  const phone = (change: object) => renderToStaticMarkup(<Phone phone={{ added: 0, waiting: [], problem: '', ...change }} onFix={nothing} />)
  expect(phone({ added: 2 })).toBe('')
  expect(phone({ problem: 'Allow it' })).toContain('Allow it')
  const one = phone({ waiting: [{ file: 'a.json', expense: { ...data.expenses[0], card: '' }, why: 'No such card' }] })
  expect(one).toContain('1 expense from your iPhone needs fixing')
  expect(one).toContain('No such card')
  expect(one).toContain('aria-label="Fix Dinner"')
  const unread = phone({ waiting: [{ file: 'b.json', expense: null, why: 'Unreadable' }] })
  expect(unread).toContain('b.json')
  expect(unread).not.toContain('<button')
})

test('fixing one from the iPhone: the reason is shown, the card is left to pick, and there is no Delete', () => {
  const form = (why?: string) => renderToStaticMarkup(<ExpenseForm data={data} expense={{ ...data.expenses[0], card: why ? '' : 'UPI' }} why={why} save={async () => ''} onClose={nothing} />)
  expect(form('No such card')).toMatch(/Fix expense.*<option value="" selected="">Pick a card<.*No such card/s)
  expect(form('No such card')).not.toContain('>Delete<')
  expect(form()).toMatch(/Edit expense.*>Delete</s)
  expect(form()).not.toContain('Pick a card')
})

const mine = (d: Data) => renderToStaticMarkup(<MyExpenses data={d} view={{ month: '2026-12', whose: 'Me' }} setView={nothing} onEdit={nothing} />)
// The first column of the table with this name.
const firstCells = (html: string, table: string) =>
  [...html.split(`aria-label="${table}"`)[1].split('</table>')[0].matchAll(/<tr><td[^>]*>([^<]*)/g)].map(m => m[1])

test('My Expenses: shares stay sensible when a refund cancels the spending', () => {
  const refund = { ...data.expenses[0], id: 'z', category: 'Travel', refund: true }
  const html = mine({ ...data, expenses: [...data.expenses, refund] })
  const share = (name: string) => html.match(new RegExp(`<td[^>]*>${name}</td><td[^>]*>[^<]*</td><td[^>]*>.*?>(\\d+%)</span></td>`))![1]
  expect([share('Health'), share('Travel')]).toEqual(['100%', '0%'])
})

test('My Expenses: categories run from most to least, without the empty ones', () => {
  const food = { ...data.expenses[0], id: 'z', category: 'Food & Dining', amount: 900 }
  const html = mine({ ...data, expenses: [...data.expenses, food], settings: { ...data.settings, rent: 1600 } })
  expect(firstCells(html, 'What I spent by category')).toEqual(['Food &amp; Dining', 'Rent (my share)', 'Health'])
})

test('My Expenses: a month ahead is listed only once I have spending in it', () => {
  vi.setSystemTime('2027-01-15T12:00:00')
  try {
    const later = (month: string, who: 'Me' | 'Roommate') => ({ ...data.expenses[0], id: month, month, who })
    const months = (d: Data) => firstCells(mine(d), 'Month by month')
    const rent = { ...data, settings: { ...data.settings, rent: 1600 } } // rent alone doesn't make a month to come count
    expect(months(rent)).toEqual(['Jan 2027', 'Dec 2026'])
    expect(months({ ...rent, expenses: [...data.expenses, later('2027-02', 'Me'), later('2027-03', 'Roommate')] })).toEqual(['Feb 2027', 'Jan 2027', 'Dec 2026'])
  } finally {
    vi.useRealTimers()
  }
})

test('My Expenses: the transactions start folded, and the fold says how many are mine', () => {
  const his = { ...data.expenses[0], id: 'z', who: 'Roommate' as const }
  const [, summary, inside] = mine({ ...data, expenses: [...data.expenses, his] }).match(/<details class="fold"><summary>(.*?)<\/summary>(.*)<\/details>/)!
  expect(summary).toBe('Transactions behind these numbers (1)')
  expect(inside).toContain('aria-label="Edit Dinner"')
})

test('every ring label fits, even with one big category and 18 small ones', () => {
  const rows = [{ name: 'Big', value: 90000 }, ...Array.from({ length: 18 }, (_, i) => ({ name: `Small ${i}`, value: 100 + i }))]
  const html = renderToStaticMarkup(<Donut title="t" rows={rows} labels />)
  const height = Number(html.match(/viewBox="0 0 \d+ (\d+)"/)![1])
  const names = [...html.matchAll(/<text x="[^"]*" y="([^"]*)" text-anchor="(\w+)" class="name">/g)].map(m => ({ y: Number(m[1]), side: m[2] }))
  expect(names).toHaveLength(19)
  for (const side of ['start', 'end']) {
    const ys = names.filter(n => n.side === side).map(n => n.y).sort((a, b) => a - b)
    expect(ys[0]).toBeGreaterThan(9) // room for the letters above the line
    expect(ys.at(-1)! + 15).toBeLessThan(height) // the amount goes 15 below the name
    ys.slice(1).forEach((y, i) => expect(y - ys[i]).toBeGreaterThan(30))
  }
})

test('the ring is drawn when one category has all the spending', () => {
  for (const labels of [true, false]) {
    const [, start, end] = renderToStaticMarkup(<Donut title="t" rows={[{ name: 'Health', value: 750 }]} labels={labels} />).match(/ d="M([\d. ]+)A[\d.]+ [\d.]+ 0 1 1 ([\d. ]+)L/)!
    expect(end).not.toBe(start) // SVG draws nothing for an arc that ends where it starts
  }
})
