import { getDatabase } from '@netlify/database'
import { NetlifyDB } from '@netlify/database-dev'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { deleteRow, getData, saveExpense, saveLoan, setField, type DB } from './repo'

const ID1 = '11111111-1111-4111-8111-111111111111'
const ID2 = '22222222-2222-4222-8222-222222222222'
let server: NetlifyDB
let db: DB

beforeAll(async () => {
  server = new NetlifyDB({ logger: () => {} })
  const connectionString = await server.start()
  await server.applyMigrations('./netlify/database/migrations')
  db = getDatabase({ connectionString })
})
afterAll(async () => { await db.pool.end(); await server.stop() })
beforeEach(async () => { await db.sql`TRUNCATE expenses, loans, months` })

const tea = {
  id: ID1, date: '2026-12-10', card: 'UPI', description: 'Tea', category: 'Food & Dining', amount: 20.55,
  discountPct: 0.1, discountRs: null, refund: false, who: 'Shared', month: '2026-12',
} as const
const loan = { id: ID1, date: '2026-12-10', person: 'Friend', reason: 'Cab', amount: 500, received: null }

test('an empty database still has the settings and the three cards', async () => {
  const d = await getData(db)
  expect(d).toMatchObject({ expenses: [], months: [], loans: [], settings: { rentShare: 0.5, electricityShare: 0.5, sharedShare: 0.5 } })
  expect(d.cards.map(c => [c.name, c.cycleStart])).toEqual([['Jupiter RuPay Card', 17], ['Swiggy HDFC Card', 23], ['Amazon ICICI Card', 2]])
})

test('an expense comes back exactly as saved: real numbers, plain dates', async () => {
  await saveExpense(db, tea)
  expect((await getData(db)).expenses).toEqual([tea])
})

test('saving the same id again updates it, never adds a second one', async () => {
  await saveExpense(db, tea)
  await saveExpense(db, { ...tea, amount: 30, discountPct: null, refund: true })
  expect((await getData(db)).expenses).toEqual([{ ...tea, amount: 30, discountPct: null, refund: true }])
})

test('newest first; on the same day, the last one added comes first', async () => {
  await saveExpense(db, tea)
  await saveExpense(db, { ...tea, id: ID2 })
  expect((await getData(db)).expenses.map(e => e.id)).toEqual([ID2, ID1])
  await saveExpense(db, { ...tea, date: '2026-12-11' })
  expect((await getData(db)).expenses.map(e => e.id)).toEqual([ID1, ID2])
})

test('two fields of a month saved one after the other both stay', async () => {
  await setField(db, 'months', '2026-12', 'electricity', 1860)
  await setField(db, 'months', '2026-12', 'received', 15000)
  await setField(db, 'months', '2026-12', 'electricity', null)
  expect((await getData(db)).months).toEqual([{ month: '2026-12', electricity: null, received: 15000 }])
})

test('settings and cards: saved, and an unknown card is reported', async () => {
  expect(await setField(db, 'settings', 'flat', 'rentShare', 0.4)).toBe(true)
  expect(await setField(db, 'cards', 'Swiggy HDFC Card', 'discountPct', 0.1)).toBe(true)
  expect(await setField(db, 'cards', 'Nope', 'dueDay', 1)).toBe(false)
  const d = await getData(db)
  expect(d.settings.rentShare).toBe(0.4)
  expect(d.cards[1].discountPct).toBe(0.1)
  await setField(db, 'settings', 'flat', 'rentShare', 0.5)
  await setField(db, 'cards', 'Swiggy HDFC Card', 'discountPct', null)
})

test('the first month in the tabs: empty at first, saved, and cleared', async () => {
  const saved = async () => (await getData(db)).settings.firstMonth
  expect(await saved()).toBeNull()
  expect(await setField(db, 'settings', 'flat', 'firstMonth', '2027-01')).toBe(true)
  expect(await saved()).toBe('2027-01')
  await setField(db, 'settings', 'flat', 'firstMonth', null)
  expect(await saved()).toBeNull()
})

test('loans: save, change the received amount, delete; deleting again is not an error', async () => {
  await saveLoan(db, loan)
  expect(await setField(db, 'loans', ID1, 'received', 200)).toBe(true)
  expect((await getData(db)).loans).toEqual([{ ...loan, received: 200 }])
  await deleteRow(db, 'loans', ID1)
  await deleteRow(db, 'loans', ID1)
  expect((await getData(db)).loans).toEqual([])
})

test('deleting an expense leaves the others', async () => {
  await saveExpense(db, tea)
  await saveExpense(db, { ...tea, id: ID2 })
  await deleteRow(db, 'expenses', ID1)
  expect((await getData(db)).expenses.map(e => e.id)).toEqual([ID2])
})
