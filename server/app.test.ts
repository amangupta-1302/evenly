import { beforeEach, expect, test } from 'vitest'
import app from './app'
import { makeToken } from './auth'

const ID = '11111111-1111-4111-8111-111111111111'
const json = { 'content-type': 'application/json' }
const login = (password: string, path = '/api/login') => app.request(path, { method: 'POST', body: JSON.stringify({ password }), headers: json })
const signedIn = (path: string, method: string, body?: unknown) =>
  app.request(path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { ...json, cookie: `et_session=${makeToken('s', Date.now())}` } })

beforeEach(() => { process.env.SESSION_SECRET = 's'; process.env.APP_PASSWORD = 'pw-long-enough' })

test('login: wrong → 401; right → 204 with a locked-down cookie', async () => {
  expect((await login('nope')).status).toBe(401)
  const ok = await login('pw-long-enough')
  expect(ok.status).toBe(204)
  expect(ok.headers.get('set-cookie')).toMatch(/^et_session=.+Max-Age=7776000.+Path=\/.+HttpOnly.+Secure.+SameSite=Strict/i)
})

test('login with SESSION_SECRET unset: right and wrong password look the same', async () => {
  delete process.env.SESSION_SECRET
  expect((await login('pw-long-enough')).status).toBe((await login('nope')).status)
})

test('login is only reachable at its literal path (an encoded one would dodge the rate limit)', async () => {
  const res = await login('pw-long-enough', '/api/%6Cogin')
  expect(res.status).toBe(401)
  expect(res.headers.get('set-cookie')).toBeNull()
})

test('login: garbage body → 401, not a crash', async () => {
  expect((await app.request('/api/login', { method: 'POST', body: 'not json', headers: json })).status).toBe(401)
})

test.each([
  ['GET', '/api/data'], ['PUT', `/api/expenses/${ID}`], ['DELETE', `/api/expenses/${ID}`], ['PUT', `/api/loans/${ID}`],
  ['DELETE', `/api/loans/${ID}`], ['PATCH', '/api/months/2026-12'], ['PATCH', '/api/settings/flat'], ['PATCH', '/api/cards/UPI'],
])('locked without a cookie: %s %s', async (method, path) => {
  const res = await app.request(path, { method })
  expect(res.status).toBe(401)
  expect(await res.text()).toBe('Locked') // the middleware answered, not a missing route
})

test('bad ids and bad bodies are refused before the database is touched', async () => {
  expect((await signedIn('/api/expenses/nope', 'PUT', {})).status).toBe(404)
  expect((await signedIn('/api/expenses/nope', 'DELETE')).status).toBe(404)
  expect((await signedIn(`/api/expenses/${ID}`, 'PUT', { amount: 1 })).status).toBe(400)
  expect((await signedIn(`/api/loans/${ID}`, 'PUT', { amount: 1 })).status).toBe(400)
  expect((await signedIn('/api/months/2026-12', 'PATCH', { field: 'month', value: 1 })).status).toBe(400)
  expect((await signedIn('/api/expenses/x', 'PATCH', { field: 'amount', value: 1 })).status).toBe(404)
})
