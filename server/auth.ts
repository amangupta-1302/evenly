import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'

export const SESSION_COOKIE = 'et_session'
export const SESSION_MAX_AGE_S = 7_776_000 // 90 days

const sha256 = (s: string) => createHash('sha256').update(s).digest()

function sign(secret: string, msg: string): string {
  // HMAC accepts '' as a key, so a blank SESSION_SECRET would mint forgeable tokens.
  if (!secret) throw new Error('SESSION_SECRET is not set')
  return createHmac('sha256', secret).update(msg).digest('hex')
}

export function checkPassword(input: string, expected: string): boolean {
  // Hashing first gives equal-length buffers, so timingSafeEqual never leaks the length.
  return expected !== '' && timingSafeEqual(sha256(input), sha256(expected))
}

export function makeToken(secret: string, nowMs: number): string {
  const expiresAtMs = String(nowMs + SESSION_MAX_AGE_S * 1000)
  return `${expiresAtMs}.${sign(secret, expiresAtMs)}`
}

export function verifyToken(token: string | undefined, secret: string, nowMs: number): boolean {
  if (!token || !secret) return false
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const [expiresAtMs, mac] = parts
  if (!mac || !(Number(expiresAtMs) > nowMs)) return false
  const given = Buffer.from(mac)
  const expected = Buffer.from(sign(secret, expiresAtMs))
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export const requireSession: MiddlewareHandler = async (c, next) => {
  if (!verifyToken(getCookie(c, SESSION_COOKIE), process.env.SESSION_SECRET ?? '', Date.now())) {
    return c.text('Locked', 401)
  }
  await next()
}
