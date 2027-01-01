import { expect, test } from 'vitest'
import app from './app'

const ID = '11111111-1111-4111-8111-111111111111'
const send = (path: string, method: string, body?: unknown) => app.request(path, { method, body: JSON.stringify(body) })

test('bad ids and bad bodies are refused before the database is touched', async () => {
  expect((await send('/api/expenses/nope', 'PUT', {})).status).toBe(404)
  expect((await send('/api/expenses/nope', 'DELETE')).status).toBe(404)
  expect((await send(`/api/expenses/${ID}`, 'PUT', { amount: 1 })).status).toBe(400)
  expect((await send(`/api/loans/${ID}`, 'PUT', { amount: 1 })).status).toBe(400)
  expect((await send('/api/cards', 'POST', { name: ' ', cycleStart: null })).status).toBe(400)
  expect((await app.request('/api/cards', { method: 'POST', body: 'not json' })).status).toBe(400)
  expect((await send('/api/months/2026-12', 'PATCH', { field: 'month', value: 1 })).status).toBe(400)
  expect((await send('/api/expenses/x', 'PATCH', { field: 'amount', value: 1 })).status).toBe(404)
})
