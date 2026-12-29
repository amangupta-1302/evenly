import { getDatabase } from '@netlify/database'
import { Hono } from 'hono'
import { setCookie } from 'hono/cookie'
import { checkPassword, makeToken, requireSession, SESSION_COOKIE, SESSION_MAX_AGE_S } from './auth'
import { deleteRow, getData, saveExpense, saveLoan, setField, type DB } from './repo'
import { isFieldTable, isUuid, parseExpense, parseField, parseLoan } from './validate'

// Match the raw path, as Netlify's router does: Hono's default decodes it, so /api/%6Cogin
// would reach the login handler through the un-rate-limited api function.
const app = new Hono({ getPath: req => new URL(req.url).pathname }).basePath('/api')

// Created on first use: it reads the Netlify environment, which unit tests don't have.
let database: DB | undefined
export const db = () => (database ??= getDatabase())

app.post('/login', async c => {
  // Mint first: with SESSION_SECRET unset this throws (500) for every password, so the status never reveals a match.
  const token = makeToken(process.env.SESSION_SECRET ?? '', Date.now())
  const body = await c.req.json().catch(() => null)
  const password = body?.password
  if (typeof password !== 'string' || !checkPassword(password, process.env.APP_PASSWORD ?? '')) {
    return c.body(null, 401)
  }
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: SESSION_MAX_AGE_S,
  })
  return c.body(null, 204)
})

// Everything registered below this line needs a valid session cookie.
app.use('*', requireSession)

app.get('/data', async c => c.json(await getData(db()), 200, { 'Cache-Control': 'no-store' }))

app.put('/expenses/:id', async c => {
  const id = c.req.param('id')
  if (!isUuid(id)) return c.body(null, 404)
  const expense = parseExpense(await c.req.json().catch(() => null))
  if (!expense) return c.body(null, 400)
  await saveExpense(db(), { id, ...expense })
  return c.body(null, 204)
})

app.put('/loans/:id', async c => {
  const id = c.req.param('id')
  if (!isUuid(id)) return c.body(null, 404)
  const loan = parseLoan(await c.req.json().catch(() => null))
  if (!loan) return c.body(null, 400)
  await saveLoan(db(), { id, ...loan })
  return c.body(null, 204)
})

app.delete('/:table{expenses|loans}/:id', async c => {
  const id = c.req.param('id')
  if (!isUuid(id)) return c.body(null, 404)
  await deleteRow(db(), c.req.param('table') as 'expenses' | 'loans', id) // already gone is fine: the other device may have deleted it
  return c.body(null, 204)
})

app.patch('/:table/:key', async c => {
  const { table, key } = c.req.param()
  if (!isFieldTable(table)) return c.body(null, 404)
  const change = parseField(table, key, await c.req.json().catch(() => null))
  if (!change) return c.body(null, 400)
  return c.body(null, (await setField(db(), table, key, change.field, change.value)) ? 204 : 404)
})

export default app
