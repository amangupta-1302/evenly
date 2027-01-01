import { getDatabase } from '@netlify/database'
import { NetlifyDB } from '@netlify/database-dev'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { collect } from './phone'
import { getData, saveExpense, setField, type DB } from './repo'

const home = mkdtempSync(join(tmpdir(), 'expenses-'))
const dir = join(home, 'Expenses'), inbox = join(dir, 'new')
let server: NetlifyDB
let db: DB

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  server = new NetlifyDB({ logger: () => {} })
  const connectionString = await server.start()
  await server.applyMigrations('./server/migrations')
  db = getDatabase({ connectionString })
  await setField(db, 'settings', 'flat', 'roommateName', 'Ravi')
})
afterAll(async () => { await db.pool.end(); await server.stop() })
beforeEach(async () => {
  await db.sql`TRUNCATE expenses, loans, months`
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(inbox, { recursive: true })
})

const dinner = {
  saved: '2027-01-01T20:15:30+05:30', date: '2027-01-01', amount: '450', description: 'Dinner', card: 'UPI', category: 'Food & Dining',
  who: 'Shared', month: '', discountPct: '', discountRs: '', refund: '',
}
const send = (change: object = {}, name = 'a.json') => writeFileSync(join(inbox, name), JSON.stringify({ ...dinner, ...change }))
const expenses = async () => (await getData(db)).expenses

test('every field carries over, and the file is cleared', async () => {
  send({ who: 'Ravi', month: 'Mar 2027', discountPct: '10', discountRs: '5.5', refund: 'Yes' })
  expect(await collect(db, dir)).toEqual({ added: 1, waiting: [], problem: '' })
  expect(await expenses()).toEqual([{
    id: expect.any(String), date: '2027-01-01', card: 'UPI', description: 'Dinner', category: 'Food & Dining', amount: 450,
    discountPct: 0.1, discountRs: 5.5, refund: true, who: 'Roommate', month: '2027-03',
  }])
  expect(readdirSync(inbox)).toEqual([])
})

test('left blank: no discount of its own, and the settle month follows the card', async () => {
  send({ date: '2027-01-25', amount: 1450.5 }, 'a.json')
  send({ date: '2027-01-25', amount: '1,450.50', card: 'Swiggy HDFC Card' }, 'b.json') // its cycle starts on the 23rd
  expect((await collect(db, dir)).added).toBe(2)
  expect((await expenses()).map(e => [e.card, e.amount, e.discountPct, e.discountRs, e.month]).sort()).toEqual([
    ['Swiggy HDFC Card', 1450.5, null, null, '2027-02'], ['UPI', 1450.5, null, null, '2027-01'],
  ])
})

test('one that can’t be added waits with the reason, and doesn’t stop the others', async () => {
  const unclear = 'Something in it isn’t allowed. Check each field.'
  const wrong: [object, string, object][] = [
    [{ card: 'Old card' }, 'There’s no card called “Old card”.', { card: '', amount: 450, month: '2027-01' }],
    [{ who: 'Sam' }, 'There’s no one called “Sam”.', {}],
    [{ discountRs: '500' }, 'The discount is more than the amount.', { discountRs: 500 }],
    [{ amount: '' }, unclear, { amount: 0 }],
    [{ amount: 'abc' }, unclear, { amount: 0 }],
    [{ amount: '1.555' }, unclear, { amount: 1.555 }],
    [{ discountPct: '150' }, 'The discount is more than the amount.', {}],
    [{ date: '2027-02-30' }, unclear, { date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) }],
    [{ category: 'toString' }, unclear, { category: 'Other' }],
    [{ description: '  ' }, unclear, { description: '' }],
    [{ month: 'Foo 2027' }, unclear, { month: expect.stringMatching(/^\d{4}-\d\d$/) }],
    [{ refund: 'maybe' }, unclear, { refund: false }],
    [{ amount: '-5', discountRs: '' }, unclear, { amount: -5 }], // not "the discount is more"
  ]
  wrong.forEach(([change], i) => send(change, `${10 + i}.json`))
  send({}, 'good.json')
  const { added, waiting } = await collect(db, dir)
  expect(added).toBe(1)
  expect(waiting.map(w => w.why)).toEqual(wrong.map(([, why]) => why))
  wrong.forEach(([, , shown], i) => expect(waiting[i].expense).toMatchObject(shown))
  expect(readdirSync(inbox)).toHaveLength(wrong.length)
  expect(await expenses()).toHaveLength(1)
})

test('fixing one in the app clears its file', async () => {
  send({ card: 'Old card' })
  const [{ expense }] = (await collect(db, dir)).waiting
  await saveExpense(db, { ...expense!, card: 'Cash' })
  expect(await collect(db, dir)).toEqual({ added: 0, waiting: [], problem: '' })
  expect(readdirSync(inbox)).toEqual([])
  expect((await expenses()).map(e => e.card)).toEqual(['Cash'])
})

test('the same file again adds nothing and keeps a later edit; two identical teas are two', async () => {
  send({}, 'a.json')
  send({ saved: '2027-01-01T20:15:31+05:30' }, 'b.json')
  expect((await collect(db, dir)).added).toBe(2)
  const [first] = await expenses()
  await saveExpense(db, { ...first, amount: 999 })
  send({}, 'a 2.json')
  send({ saved: '2027-01-01T20:15:31+05:30' }, 'b 2.json')
  expect(await collect(db, dir)).toEqual({ added: 0, waiting: [], problem: '' })
  expect((await expenses()).map(e => e.amount).sort()).toEqual([450, 999])
  expect(readdirSync(inbox)).toEqual([])
})

test('a file that isn’t an expense is shown and kept, whatever its name; only hidden ones are passed over', async () => {
  for (const [name, text] of [['.DS_Store', ''], ['cut.json', '{"amount": 4'], ['null.json', 'null'], ['test.txt', 'hello']]) writeFileSync(join(inbox, name), text)
  const { added, waiting } = await collect(db, dir)
  expect([added, waiting.map(w => [w.file, w.expense])]).toEqual([0, [['cut.json', null], ['null.json', null], ['test.txt', null]]])
  expect(readdirSync(inbox)).toHaveLength(4)
})

test('a file that never finishes downloading waits, and doesn’t hold up the others', async () => {
  execFileSync('mkfifo', [join(inbox, 'stuck.json')]) // reading a pipe nobody writes to blocks the same way
  send()
  const { added, waiting } = await collect(db, dir, 300)
  expect([added, waiting.map(w => [w.file, w.expense])]).toEqual([1, [['stuck.json', null]]])
  expect(readdirSync(inbox)).toEqual(['stuck.json'])
})

test('a folder macOS won’t open says what to do', async () => {
  send()
  chmodSync(inbox, 0)
  const phone = await collect(db, dir)
  chmodSync(inbox, 0o700)
  expect(phone).toMatchObject({ added: 0, waiting: [], problem: expect.stringContaining('System Settings') })
  expect(readdirSync(inbox)).toEqual(['a.json'])
})

test('without iCloud Drive nothing happens, and no folder is made', async () => {
  expect(await collect(db, join(home, 'missing', 'Expenses'))).toEqual({ added: 0, waiting: [], problem: '' })
  expect(existsSync(join(home, 'missing'))).toBe(false)
})

test('the phone gets the cards in use, the names and the months, written only when they change', async () => {
  const path = join(dir, 'lists.json'), lists = () => JSON.parse(readFileSync(path, 'utf8'))
  rmSync(dir, { recursive: true })
  await collect(db, dir)
  expect(lists()).toMatchObject({ who: ['Me', 'Ravi', 'Shared'], categories: expect.arrayContaining(['Groceries', 'Other']), months: expect.arrayContaining(['Dec 2026', 'Jan 2027']) })
  expect(lists().cards).toContain('Cash')

  const { mtimeNs } = statSync(path, { bigint: true })
  await collect(db, dir)
  expect(statSync(path, { bigint: true }).mtimeNs).toBe(mtimeNs)

  await setField(db, 'cards', 'Cash', 'removed', true)
  await collect(db, dir)
  await setField(db, 'cards', 'Cash', 'removed', false)
  expect(lists().cards).not.toContain('Cash')
})
