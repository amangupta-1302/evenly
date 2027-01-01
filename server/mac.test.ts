import { NetlifyDB } from '@netlify/database-dev'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, expect, test } from 'vitest'
import { backUp, folders, start } from './mac'

const ID = '11111111-1111-4111-8111-111111111111'
const tea = {
  date: '2026-12-10', card: 'UPI', description: 'Tea', category: 'Food & Dining', amount: 20.55,
  discountPct: null, discountRs: null, refund: false, who: 'Shared', month: '2026-12',
}
const temp = () => mkdtempSync(join(tmpdir(), 'expenses-'))
const dir = temp()
const web = join(dir, 'web')
let mac: Awaited<ReturnType<typeof start>>

beforeAll(async () => {
  mkdirSync(web)
  writeFileSync(join(web, 'index.html'), '<title>Expenses</title>')
  writeFileSync(join(dir, 'private.txt'), 'private')
  mac = await start({ ...folders(dir), web, migrations: './server/migrations', port: 0 })
})

test('a run on other data never looks in the real iPhone folder', () => {
  expect(folders('/tmp/try')).toEqual({ dir: '/tmp/try', phone: '/tmp/try/phone' })
  expect(folders('').phone).toBe('phone') // what EXPENSES_DIR="$(a failed mktemp)" gives
  expect(folders().phone).toMatch(/Mobile Documents/)
})

test('expenses from the iPhone are added when the app’s window asks', async () => {
  const collect = (origin: string) => fetch(`${mac.url}/api/phone`, { method: 'POST', headers: { origin } })
  expect((await collect('https://evil.example')).status).toBe(403)
  expect(await (await collect(mac.url)).json()).toEqual({ added: 0, waiting: [], problem: '' })
  expect(readdirSync(join(dir, 'phone')).sort()).toEqual(['lists.json', 'new'])
})

// fetch won't send a made-up Host or an uncleaned path, so go one level lower.
const raw = (path: string, host: string) => new Promise<number>((resolve, reject) => {
  request({ host: '127.0.0.1', port: new URL(mac.url).port, path, headers: { host } }, res => { res.resume(); resolve(res.statusCode!) }).on('error', reject).end()
})

test('the page opens', async () => {
  const res = await fetch(mac.url)
  expect(res.headers.get('content-type')).toBe('text/html')
  expect(await res.text()).toBe('<title>Expenses</title>')
})

test('an expense saves and loads', async () => {
  const saved = await fetch(`${mac.url}/api/expenses/${ID}`, { method: 'PUT', body: JSON.stringify(tea), headers: { 'content-type': 'application/json' } })
  expect(saved.status).toBe(204)
  expect((await (await fetch(`${mac.url}/api/data`)).json()).expenses).toEqual([{ id: ID, ...tea }])
})

test('cards: any sign in a name works; a taken name or an unknown card is refused, not a crash', async () => {
  const send = async (method: string, path: string, body: unknown) =>
    (await fetch(mac.url + path, { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })).status
  expect(await send('POST', '/api/cards', { name: 'HDFC 5% / new?', cycleStart: 5 })).toBe(204)
  expect(await send('PATCH', `/api/cards/${encodeURIComponent('HDFC 5% / new?')}`, { field: 'name', value: 'HDFC' })).toBe(204)
  expect(await send('POST', '/api/cards', { name: 'HDFC', cycleStart: null })).toBe(400)
  expect(await send('PATCH', '/api/cards/HDFC', { field: 'name', value: 'UPI' })).toBe(400)
  expect(await send('PUT', `/api/expenses/${ID}`, { ...tea, card: 'Visa' })).toBe(400)
})

test('a website posing as this Mac is refused', async () => {
  const port = new URL(mac.url).port
  expect(await raw('/api/data', `evil.example:${port}`)).toBe(403)
  expect(await raw('/api/data', `127.0.0.1:${port}`)).toBe(200)
})

test('a website open in the browser can’t change anything; the app’s own window can', async () => {
  const addCard = async (origin: string, name: string) =>
    (await fetch(`${mac.url}/api/cards`, { method: 'POST', body: JSON.stringify({ name, cycleStart: 1 }), headers: { 'content-type': 'text/plain', origin } })).status
  expect(await addCard('https://evil.example', 'Fake')).toBe(403)
  expect(await addCard('null', 'Fake too')).toBe(403) // what a sandboxed frame sends
  expect(await addCard(mac.url, 'Real')).toBe(204)
})

test('only files in the web folder are served', async () => {
  const host = new URL(mac.url).host
  for (const path of ['/../private.txt', '/%2e%2e/private.txt', '/..%2fprivate.txt', '/missing.js']) expect(await raw(path, host)).toBe(404)
})

test('a second copy is refused before it touches the data', async () => {
  const other = temp()
  await expect(start({ ...folders(other), web, migrations: './server/migrations', port: Number(new URL(mac.url).port) })).rejects.toThrow('EADDRINUSE')
  expect(readdirSync(other)).toEqual([])
})

test('backs up once a day and keeps the newest 14', () => {
  const home = temp()
  const saved = (day: string) => readFileSync(join(home, 'backups', day, 'file'), 'utf8')
  backUp(home, '2026-11-30') // nothing to copy yet
  expect(existsSync(join(home, 'backups'))).toBe(false)

  mkdirSync(join(home, 'db'))
  writeFileSync(join(home, 'db', 'file'), 'morning')
  backUp(home, '2026-12-01')
  writeFileSync(join(home, 'db', 'file'), 'evening')
  backUp(home, '2026-12-01')
  expect(saved('2026-12-01')).toBe('morning')

  for (let day = 2; day <= 15; day++) backUp(home, `2026-12-${String(day).padStart(2, '0')}`)
  expect(readdirSync(join(home, 'backups'))).toHaveLength(14)
  expect(existsSync(join(home, 'backups', '2026-12-01'))).toBe(false)
  expect(saved('2026-12-15')).toBe('evening')
})

// Last: it quits the server the tests above use.
test('quitting leaves the saved expense on disk', async () => {
  await mac.stop()
  await expect(fetch(mac.url)).rejects.toThrow()
  const db = new NetlifyDB({ directory: join(dir, 'db'), logger: () => {} })
  await db.start()
  expect((await db.query('SELECT description FROM expenses')).rows).toEqual([{ description: 'Tea' }])
  await db.stop()
})
