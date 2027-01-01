import { expect, test } from 'vitest'
import { allowed, fromText, longDate, monthName, rupees, rupeesExact, toText } from './format'

test('a refused value says what is allowed', () => {
  expect(allowed('cycleStart')).toBe('Enter a whole number from 1 to 28.')
  expect(allowed('dueDay')).toBe('Enter a whole number from 1 to 31.')
  for (const field of ['rentShare', 'electricityShare', 'sharedShare', 'discountPct']) expect(allowed(field)).toBe('Enter a percentage from 0 to 100.')
  expect(allowed('name')).toBe('Enter a name no other card has, 40 letters at most.')
  for (const field of ['myName', 'roommateName']) expect(allowed(field)).toBe('Enter a name, 20 letters at most.')
  expect(allowed('amount')).toBe('Enter an amount from 0.01 to 10 crore, with 2 decimals at most.')
  for (const field of ['electricity', 'received', 'rent']) expect(allowed(field)).toBe('Enter an amount from 0 to 10 crore, with 2 decimals at most.')
})

test('rupees: Indian grouping, no minus zero', () => {
  expect(rupees(123456.4)).toBe('₹1,23,456')
  expect(rupees(-0.2)).toBe('₹0')
  expect(rupeesExact(-1450)).toBe('-₹1,450.00')
  expect(rupeesExact(-1e-12)).toBe('₹0.00')
})

test('dates', () => {
  expect(longDate('2026-12-05')).toBe('5 Dec 2026')
  expect(monthName('2027-01')).toBe('Jan 2027')
})

test('typed values: blank is null, commas are fine, percentages survive the round trip', () => {
  expect(fromText('  ')).toBeNull()
  expect(fromText('1,860.50')).toBe(1860.5)
  expect(fromText('0')).toBe(0)
  expect(fromText('abc')).toBeNaN()
  for (const p of ['7', '10.1', '33.3']) expect(toText(fromText(p, true), true)).toBe(p)
  expect(fromText('10', true)).toBe(0.1)
  expect(toText(null)).toBe('')
})
