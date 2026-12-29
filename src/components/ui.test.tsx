import { expect, test } from 'vitest'
import { choices, passing, type Col } from './ui'

interface Spend { card: string; amount: number; off: number | null }
const upi = { card: 'UPI', amount: 950, off: 50 }, upiPlain = { card: 'UPI', amount: 1250, off: null }, cash = { card: 'Cash', amount: 80, off: null }
const rows: Spend[] = [upi, upiPlain, cash]
const card: Col<Spend> = { head: 'Card', value: r => r.card, cell: r => r.card }
const off: Col<Spend> = { head: 'Discount ₹', value: r => r.off, cell: r => r.off }
const cols: Col<Spend>[] = [{ head: 'Edit', cell: () => 'Edit' }, card, off]

test('no filter shows every row', () => {
  expect(passing(rows, cols, {})).toEqual(rows)
})

test('a row must pass every filtered column', () => {
  expect(passing(rows, cols, { Card: ['UPI'] })).toEqual([upi, upiPlain])
  expect(passing(rows, cols, { Card: ['UPI'], 'Discount ₹': [50] })).toEqual([upi])
})

test('blanks can be ticked like any other value', () => {
  expect(passing(rows, cols, { 'Discount ₹': [null] })).toEqual([upiPlain, cash])
})

test('nothing ticked shows nothing', () => {
  expect(passing(rows, cols, { Card: [] })).toEqual([])
})

test('a filter on a column that is no longer shown hides no rows', () => {
  expect(passing(rows, [card], { 'Discount ₹': [50] })).toEqual(rows)
})

test('a tick list has each value once, smallest first and blanks last', () => {
  const list = (value: (r: Spend) => string | number | null) => choices(rows, value).map(([v]) => v)
  expect(list(r => r.card)).toEqual(['Cash', 'UPI'])
  expect(list(r => r.amount)).toEqual([80, 950, 1250]) // as text, 1250 would come first
  expect(list(r => r.off)).toEqual([50, null])
})
