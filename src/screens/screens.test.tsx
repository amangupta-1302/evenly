import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { Donut } from '../components/charts'
import type { Data } from '../shared/types'
import Expenses from './Expenses'
import MyExpenses from './MyExpenses'
import Settings from './Settings'
import Transactions from './Transactions'

const data: Data = {
  expenses: [{ id: 'x', date: '2026-12-10', card: 'UPI', description: 'Dinner', category: 'Health', amount: 750, discountPct: null, discountRs: null, refund: false, who: 'Me', month: '2026-12' }],
  months: [], cards: [], settings: { rent: 0, rentShare: 0.5, electricityShare: 0.5, sharedShare: 0.5, firstMonth: null },
  loans: [{ id: 'y', date: '2026-12-10', person: 'Friend', reason: '', amount: 500, received: null }],
}
const nothing = () => {}

test('every list row has a visible Edit button', () => {
  const lists = [
    <Expenses data={data} month="2026-12" first="2026-12" onFirst={nothing} onEdit={nothing} />,
    <Transactions data={data} month="2026-12" whose="Me" onEdit={nothing} />,
  ]
  for (const list of lists) expect(renderToStaticMarkup(list)).toMatch(/<button[^>]*aria-label="Edit Dinner"[^>]*>Edit<\/button>/)
  expect(renderToStaticMarkup(<Settings data={data} saveField={async () => true} onLoan={nothing} />)).toMatch(/<button[^>]*aria-label="Edit Friend"[^>]*>Edit<\/button>/)
})

test('both transaction lists: every column except Edit has a filter, and the total is shown', () => {
  const month = renderToStaticMarkup(<Expenses data={data} month="2026-12" first="2026-12" onFirst={nothing} onEdit={nothing} />)
  const list = renderToStaticMarkup(<Transactions data={data} month="2026-12" whose="Me" onEdit={nothing} />)
  const filters = (html: string) => [...html.matchAll(/<button[^>]*aria-label="([^"]*), filter"/g)].map(m => m[1])
  expect(filters(month)).toEqual(['Date', 'Card', 'Description', 'Category', 'Amount', 'Discount %', 'Discount ₹', 'Refund?', 'Final amount', 'Who used it', 'Roommate owes', 'My share'])
  expect(filters(list)).toEqual(['Date', 'Description', 'Category', 'Card', 'Who used it', 'My share'])
  expect(month).toContain('<b>1</b> transaction · Final amount <b>₹750.00</b>')
  expect(list).toContain('<b>1</b> transaction · My share <b>₹750.00</b>')
})

test('a filter lists amounts that look the same once', () => {
  const [e] = data.expenses
  const expenses = [{ ...e, amount: 89.99 }, { ...e, id: 'z', amount: 99.99, discountPct: 0.1 }] // the second comes to 89.991
  const html = renderToStaticMarkup(<Expenses data={{ ...data, expenses }} month="2026-12" first="2026-12" onFirst={nothing} onEdit={nothing} />)
  const [, choices] = html.match(/aria-label="Filter Final amount"[^>]*>(.*?)<\/div>/)!
  expect(choices.match(/₹[\d.]+/g)).toEqual(['₹89.99'])
})

test("month tab: no yellow cells, because nothing there can be typed in", () => {
  expect(renderToStaticMarkup(<Expenses data={data} month="2026-12" first="2026-12" onFirst={nothing} onEdit={nothing} />)).not.toMatch(/<td class="[^"]*\bin\b/)
})

test('month tab: only the oldest can be removed, and only a removed one put back', () => {
  const button = (month: string) => renderToStaticMarkup(<Expenses data={data} month={month} first="2027-01" onFirst={nothing} onEdit={nothing} />).match(/(Remove|Put back) \w+ \d+/)?.[0]
  expect(['2026-12', '2027-01', '2027-02'].map(button)).toEqual(['Put back Dec 2026', 'Remove Jan 2027', undefined])
})

test('My Expenses: shares stay sensible when a refund cancels the spending', () => {
  const refund = { ...data.expenses[0], id: 'z', category: 'Travel', refund: true }
  const html = renderToStaticMarkup(<MyExpenses data={{ ...data, expenses: [...data.expenses, refund] }} view={{ month: '2026-12', whose: 'Me' }} setView={nothing} onEdit={nothing} />)
  const share = (name: string) => html.match(new RegExp(`<td[^>]*>${name}</td><td[^>]*>[^<]*</td><td[^>]*>([^<]*)</td>`))![1]
  expect([share('Health'), share('Travel'), share('Total')]).toEqual(['100%', '0%', '100%'])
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
