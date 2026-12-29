import { expect, test } from 'vitest'
import { isUuid, parseExpense, parseField, parseLoan } from './validate'

const expense = {
  date: '2026-12-10', card: 'UPI', description: ' Tea ', category: 'Food & Dining', amount: 20,
  discountPct: null, discountRs: null, refund: false, who: 'Me', month: '2026-12',
}
const loan = { date: '2026-12-10', person: ' Friend ', reason: '', amount: 500, received: null }

test('expense: keeps known fields, trims the description', () => {
  expect(parseExpense({ ...expense, extra: 1 })).toEqual({ ...expense, description: 'Tea' })
  expect(parseExpense({ ...expense, discountPct: 0.1, discountRs: 5 })).toMatchObject({ discountPct: 0.1, discountRs: 5 })
})

test.each([
  ['not an object', null],
  ['impossible date', { ...expense, date: '2026-02-30' }],
  ['unknown card', { ...expense, card: 'Visa' }],
  ['unknown category', { ...expense, category: 'Misc' }],
  ['unknown person', { ...expense, who: 'Him' }],
  ['zero amount', { ...expense, amount: 0 }],
  ['negative amount', { ...expense, amount: -5 }],
  ['amount as text', { ...expense, amount: '20' }],
  ['amount not a number', { ...expense, amount: NaN }],
  ['discount over 100%', { ...expense, discountPct: 1.1 }],
  ['negative ₹ discount', { ...expense, discountRs: -1 }],
  ['₹ discount over the amount', { ...expense, discountRs: 21 }],
  ['missing discount',{ ...expense, discountRs: undefined }],
  ['refund as text', { ...expense, refund: 'Yes' }],
  ['blank description', { ...expense, description: '  ' }],
  ['very long description', { ...expense, description: 'x'.repeat(201) }],
  ['month 13', { ...expense, month: '2026-13' }],
  ['year typed as 26', { ...expense, date: '0026-12-10' }],
  ['year typed as 2062', { ...expense, date: '2062-12-10' }],
  ['settle month in 2062', { ...expense, month: '2062-12' }],
])('expense rejected: %s', (_, body) => expect(parseExpense(body)).toBeNull())

test('expense: dates up to the end of next year, settling as late as the January after', () => {
  const next = new Date().getFullYear() + 1
  expect(parseExpense({ ...expense, date: `${next}-12-31`, month: `${next + 1}-01` })).not.toBeNull()
  expect(parseExpense({ ...expense, date: `${next + 1}-01-01` })).toBeNull()
})

test('loan: person and amount needed, reason optional', () => {
  expect(parseLoan(loan)).toEqual({ ...loan, person: 'Friend' })
  expect(parseLoan({ ...loan, person: ' ' })).toBeNull()
  expect(parseLoan({ ...loan, amount: 0 })).toBeNull()
  expect(parseLoan({ ...loan, received: -1 })).toBeNull()
  expect(parseLoan({ ...loan, date: '10 Dec' })).toBeNull()
  expect(parseLoan({ ...loan, date: '2062-12-10' })).toBeNull()
})

test('single field: only listed fields, each with its own limits', () => {
  expect(parseField('months', '2026-12', { field: 'electricity', value: 1860 })).toEqual({ field: 'electricity', value: 1860 })
  expect(parseField('months', '2026-12', { field: 'received', value: null })).toEqual({ field: 'received', value: null })
  expect(parseField('months', '2026-13', { field: 'electricity', value: 1 })).toBeNull()
  expect(parseField('months', '2026-12', { field: 'electricity', value: -1 })).toBeNull()
  expect(parseField('months', '2026-12', { field: 'month', value: 1 })).toBeNull()
  expect(parseField('months', '2026-12', { field: 'constructor', value: 1 })).toBeNull()
  expect(parseField('settings', 'flat', { field: 'rent', value: null })).toBeNull()
  expect(parseField('settings', 'flat', { field: 'rentShare', value: 1.5 })).toBeNull()
  expect(parseField('cards', 'x', { field: 'cycleStart', value: 29 })).toBeNull()
  expect(parseField('cards', 'x', { field: 'cycleStart', value: 1.5 })).toBeNull()
  expect(parseField('cards', 'x', { field: 'dueDay', value: 31 })).toEqual({ field: 'dueDay', value: 31 })
  expect(parseField('loans', 'nope', { field: 'received', value: 1 })).toBeNull()
  expect(parseField('expenses', 'x', { field: 'amount', value: 1 })).toBeNull()
})

test('money: 2 decimals at most, so nothing is rounded behind your back', () => {
  for (const value of [0, 0.01, 19.99, 1860.5, 99999999.99, 1e8]) expect(parseField('months', '2026-12', { field: 'electricity', value })).toEqual({ field: 'electricity', value })
  for (const value of [0.004, 1.005, 1234.567]) {
    expect(parseField('months', '2026-12', { field: 'electricity', value })).toBeNull()
    expect(parseField('loans', '3f2c1a9e-0b4d-4c8e-9f1a-2b3c4d5e6f70', { field: 'amount', value })).toBeNull()
    expect(parseExpense({ ...expense, amount: value })).toBeNull()
  }
})

test('the first month in the tabs is a real month or empty', () => {
  for (const value of ['2027-01', null]) expect(parseField('settings', 'flat', { field: 'firstMonth', value })).toEqual({ field: 'firstMonth', value })
  for (const value of ['2026-13', '2062-01', '', 202701, undefined]) expect(parseField('settings', 'flat', { field: 'firstMonth', value })).toBeNull()
})

test('a bill can only go in a month the app could list', () => {
  expect(parseField('months', '2062-12', { field: 'electricity', value: 1 })).toBeNull()
})

test('isUuid', () => {
  expect(isUuid('3f2c1a9e-0b4d-4c8e-9f1a-2b3c4d5e6f70')).toBe(true)
  expect(isUuid('nope')).toBe(false)
})
