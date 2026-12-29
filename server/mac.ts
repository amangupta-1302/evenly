// The Mac app's server: the built screens and the API, for this Mac only. macapp/Expenses.swift opens it in a window.
import { NetlifyDB } from '@netlify/database-dev'
import { randomUUID } from 'node:crypto'
import { constants, cpSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { homedir } from 'node:os'
import { extname, join } from 'node:path'
import app, { db } from './app'
import { makeToken } from './auth'

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
}

// Call only while the database is closed: a copy taken mid-write may not open again.
export function backUp(dir: string, day: string) {
  const from = join(dir, 'db'), backups = join(dir, 'backups'), to = join(backups, day)
  if (!existsSync(from) || existsSync(to)) return
  rmSync(`${to}.part`, { recursive: true, force: true })
  cpSync(from, `${to}.part`, { recursive: true, mode: constants.COPYFILE_FICLONE }) // on a Mac's disk a clone takes almost no space
  renameSync(`${to}.part`, to) // a copy cut short never passes for a backup
  const days = readdirSync(backups).filter(name => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort()
  for (const old of days.slice(0, -14)) rmSync(join(backups, old), { recursive: true })
}

export async function start({ dir, web, migrations, port }: { dir: string; web: string; migrations: string; port: number }) {
  process.env.SESSION_SECRET = randomUUID()

  async function answer(req: IncomingMessage): Promise<Response> {
    // Any website can point its own name at this Mac; only the app's window uses this address.
    if (req.headers.host !== new URL(url).host) return new Response(null, { status: 403 })
    const { pathname } = new URL(req.url!, url)
    if (pathname.startsWith('/api/')) {
      const body = Buffer.concat(await req.toArray())
      return app.fetch(new Request(url + pathname, {
        method: req.method,
        // No password on your own Mac, so every request arrives signed in.
        headers: { 'content-type': 'application/json', cookie: `et_session=${makeToken(process.env.SESSION_SECRET!, Date.now())}` },
        body: body.length ? body : undefined,
      }))
    }
    const file = pathname === '/' ? '/index.html' : pathname
    const found = await readFile(join(web, file)).catch(() => null)
    return found ? new Response(found, { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' } }) : new Response(null, { status: 404 })
  }

  const server = createServer(async (req, res) => {
    try {
      const out = await answer(req)
      const body = Buffer.from(await out.arrayBuffer())
      res.writeHead(out.status, Object.fromEntries(out.headers)).end(body)
    } catch (e) {
      console.error(e)
      res.writeHead(500).end()
    }
  })
  // Claim the port before opening the data: two servers on one database would ruin it.
  await new Promise<void>((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  backUp(dir, new Date().toLocaleDateString('en-CA')) // en-CA writes 2026-12-29
  const postgres = new NetlifyDB({ directory: join(dir, 'db'), logger: console.error })
  process.env.NETLIFY_DB_URL = await postgres.start()
  await postgres.applyMigrations(migrations)

  return {
    url,
    async stop() {
      await new Promise(resolve => { server.close(resolve); server.closeIdleConnections() })
      await db().pool.end()
      await postgres.stop()
    },
  }
}

if (import.meta.main) {
  const resources = join(import.meta.dirname, '..')
  const { url, stop } = await start({
    dir: process.env.EXPENSES_DIR ?? join(homedir(), 'Library/Application Support/Expenses'),
    web: join(resources, 'web'), migrations: join(resources, 'migrations'),
    port: 47815, // fixed: the light/dark choice is remembered per address
  })
  // The window holds this pipe open, so it closes however the app ends, even in a crash.
  process.stdin.on('end', () => {
    setTimeout(() => process.exit(1), 5000)
    stop().then(() => process.exit())
  }).resume()
  console.log(url)
}
