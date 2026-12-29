import { expect, test } from 'vitest'
import { parseRoute } from './routes'

test('maps hashes to screens, unknown or broken → monthly', () => {
  expect(parseRoute('')).toEqual({ name: 'monthly' })
  expect(parseRoute('#/categories')).toEqual({ name: 'categories' })
  expect(parseRoute('#/settings')).toEqual({ name: 'settings' })
  expect(parseRoute('#/expenses/2027-01')).toEqual({ name: 'expenses', month: '2027-01' })
  expect(parseRoute('#/expenses')).toEqual({ name: 'monthly' })
  expect(parseRoute('#/expenses/2027-13')).toEqual({ name: 'monthly' })
  expect(parseRoute('#/nope')).toEqual({ name: 'monthly' })
})
