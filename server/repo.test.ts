import { getDatabase } from '@netlify/database'
import { NetlifyDB } from '@netlify/database-dev'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { addCard, deleteRow, getData, saveExpense, saveLoan, setField, type DB } from './repo'

const ID1 = '11111111-1111-4111-8111-111111111111'
const ID2 = '22222222-2222-4222-8222-222222222222'
let server: NetlifyDB
let db: DB

beforeAll(async () => {
  server = new NetlifyDB({ logger: () => {} })
  const connectionString = await server.start()
  await server.applyMigrations('./server/migrations')
  db = getDatabase({ connectionString })
})
afterAll(async () => { await db.pool.end(); await server.stop() })
beforeEach(async () => { await db.sql`TRUNCATE expenses, loans, months` })

const tea = {
  id: ID1, date: '2026-12-10', card: 'UPI', description: 'Tea', category: 'Food & Dining', amount: 20.55,
  discountPct: 0.1, discountRs: null, refund: false, who: 'Shared', month: '2026-12',
} as const
const loan = { id: ID1, date: '2026-12-10', person: 'Friend', reason: 'Cab', amount: 500, received: null }

test('an empty database still has the settings and the six cards', async () => {
  const d = await getData(db)
  expect(d).toMatchObject({ expenses: [], months: [], loans: [], settings: { rentShare: 0.5, electricityShare: 0.5, sharedShare: 0.5, myName: 'Me', roommateName: 'Roommate' } })
  expect(d.cards.map(c => [c.name, c.cycleStart, c.removed])).toEqual([
    ['Jupiter RuPay Card', 17, false], ['Swiggy HDFC Card', 23, false], ['Amazon ICICI Card', 2, false], ['UPI', null, false], ['Debit card', null, false], ['Cash', null, false],
  ])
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

test('fields of a month saved one after the other all stay', async () => {
  await setField(db, 'months', '2026-12', 'electricity', 1860)
  await setField(db, 'months', '2026-12', 'received', 15000)
  await setField(db, 'months', '2026-12', 'electricity', null)
  await setField(db, 'months', '2026-12', 'tab', false)
  expect((await getData(db)).months).toEqual([{ month: '2026-12', electricity: null, received: 15000, tab: false }])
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

test('names are saved', async () => {
  await setField(db, 'settings', 'flat', 'myName', 'Asha')
  await setField(db, 'settings', 'flat', 'roommateName', 'Ravi')
  expect((await getData(db)).settings).toMatchObject({ myName: 'Asha', roommateName: 'Ravi' })
  await setField(db, 'settings', 'flat', 'myName', 'Me')
  await setField(db, 'settings', 'flat', 'roommateName', 'Roommate')
})

test('a renamed or removed card keeps its place and its past expenses', async () => {
  await saveExpense(db, tea)
  await setField(db, 'cards', 'UPI', 'name', 'GPay')
  await setField(db, 'cards', 'GPay', 'removed', true)
  const d = await getData(db)
  expect(d.expenses).toEqual([{ ...tea, card: 'GPay' }])
  expect(d.cards[3]).toMatchObject({ name: 'GPay', removed: true })
  await setField(db, 'cards', 'GPay', 'name', 'UPI')
  await setField(db, 'cards', 'UPI', 'removed', false)
})

test('a new card goes last; a taken name and an unknown card are refused', async () => {
  await addCard(db, { name: 'New card', cycleStart: 5 })
  expect((await getData(db)).cards.at(-1)).toEqual({ name: 'New card', cycleStart: 5, dueDay: null, discountPct: null, removed: false })
  await expect(addCard(db, { name: 'UPI', cycleStart: null })).rejects.toThrow()
  await expect(setField(db, 'cards', 'New card', 'name', 'UPI')).rejects.toThrow()
  await expect(saveExpense(db, { ...tea, card: 'Visa' })).rejects.toThrow()
  await db.sql`DELETE FROM cards WHERE name = 'New card'`
})

test('months removed before this version are still removed, and nothing else changes', async () => {
  const old = new NetlifyDB({ logger: () => {} })
  await old.start()
  await old.applyMigrations('./server/migrations', '20261228120000')
  await old.exec(`
    INSERT INTO expenses (id, spent_on, card, description, category, amount, refund, who, settle_month) VALUES
      ('${ID1}', '2026-11-10', 'UPI', 'Tea', 'Other', 20, false, 'Me', '2026-11'), ('${ID2}', '2026-12-10', 'Cash', 'Tea', 'Other', 30, false, 'Me', '2026-12');
    INSERT INTO months (month, electricity) VALUES ('2026-11', 500), ('2026-12', 600);
    UPDATE settings SET first_month = '2026-12'`)
  await old.applyMigrations('./server/migrations')
  expect((await old.query('SELECT month, electricity::int, tab FROM months ORDER BY month')).rows)
    .toEqual([{ month: '2026-11', electricity: 500, tab: false }, { month: '2026-12', electricity: 600, tab: null }])
  expect((await old.query('SELECT card, amount::int FROM expenses ORDER BY spent_on')).rows).toEqual([{ card: 'UPI', amount: 20 }, { card: 'Cash', amount: 30 }])
  await old.stop()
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
