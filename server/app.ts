import { getDatabase } from '@netlify/database'
import { Hono } from 'hono'
import { collect } from './phone'
import { addCard, deleteRow, getData, saveExpense, saveLoan, setField, type DB } from './repo'
import { isFieldTable, isUuid, parseCard, parseExpense, parseField, parseLoan } from './validate'

const app = new Hono().basePath('/api')

// Created on first use: it reads NETLIFY_DB_URL, which mac.ts sets once the database is running.
let database: DB | undefined
export const db = () => (database ??= getDatabase())

// Postgres codes starting with 23 are its own rules saying no: the card's name is taken, or there's no such card.
app.onError((e, c) => {
  const { code } = (e.cause ?? e) as { code?: string } // db.sql wraps the database's error, db.pool doesn't
  if (code?.startsWith('23')) return c.body(null, 400)
  console.error(e)
  return c.body(null, 500)
})

app.get('/data', async c => c.json(await getData(db()), 200, { 'Cache-Control': 'no-store' }))

app.post('/phone', async c => c.json(await collect(db(), process.env.EXPENSES_PHONE!))) // set by mac.ts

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

app.post('/cards', async c => {
  const card = parseCard(await c.req.json().catch(() => null))
  if (!card) return c.body(null, 400)
  await addCard(db(), card)
  return c.body(null, 204)
})

app.delete('/:table{expenses|loans}/:id', async c => {
  const id = c.req.param('id')
  if (!isUuid(id)) return c.body(null, 404)
  await deleteRow(db(), c.req.param('table') as 'expenses' | 'loans', id) // already gone is fine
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
