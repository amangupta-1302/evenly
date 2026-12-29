import { expect, test } from 'vitest'
import { checkPassword, makeToken, verifyToken } from './auth'

test('password: exact match only; empty expected never matches', () => {
  expect(checkPassword('hunter2', 'hunter2')).toBe(true)
  expect(checkPassword('hunter3', 'hunter2')).toBe(false)
  expect(checkPassword('', 'hunter2')).toBe(false)
  expect(checkPassword('', '')).toBe(false)
})

test('token valid for 90 days, then not', () => {
  const t = makeToken('s', 0)
  expect(verifyToken(t, 's', 1000)).toBe(true)
  expect(verifyToken(t, 's', 7_776_000_000 + 1)).toBe(false)
})

test('tampered, foreign, missing or garbage token fails', () => {
  const t = makeToken('s', 0)
  const flipped = t.slice(0, -1) + (t.endsWith('0') ? '1' : '0')
  expect(verifyToken(flipped, 's', 1)).toBe(false)
  expect(verifyToken(t, 'other', 1)).toBe(false)
  expect(verifyToken(undefined, 's', 1)).toBe(false)
  expect(verifyToken('garbage', 's', 1)).toBe(false)
  expect(verifyToken(t + '.junk', 's', 1)).toBe(false)
})

test('empty secret (blank env var) never signs or verifies', () => {
  expect(() => makeToken('', 0)).toThrow()
  expect(verifyToken(makeToken('s', 0), '', 1)).toBe(false)
})
