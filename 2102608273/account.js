import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createSupabaseAccountService } from './supabase-account.js'

const deriveKey = promisify(scrypt)
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const cookieName = 'dataforge_session'
const sessionSeconds = 7 * 24 * 60 * 60
const defaultDatabase = fileURLToPath(new URL('./.dataforge-accounts.sqlite', import.meta.url))
const missingUserSalt = randomBytes(16)
const missingUserHash = Buffer.alloc(32)

function cookie(token, seconds) {
  return `${cookieName}=${token}; Max-Age=${seconds}; Path=/api/account; HttpOnly; SameSite=Strict`
}

function sessionKey(headers) {
  const match = (headers.cookie || '').match(/(?:^|;\s*)dataforge_session=([A-Za-z0-9_-]{43})(?:;|$)/)
  return match ? createHash('sha256').update(match[1]).digest('hex') : null
}

function openDatabase(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA busy_timeout = 2000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      salt BLOB NOT NULL,
      password_hash BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
  `)
  return db
}

export function createAccountHandler(filename = defaultDatabase, env = {}) {
  const supabase = createSupabaseAccountService(env)
  let db
  const attempts = []
  let hashing = 0

  return async function account(req, res) {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
      res.end(JSON.stringify(body))
    }

    const origin = req.headers.origin
    if (origin && origin !== `http://${req.headers.host}`) {
      return send(403, { error: 'Use the account page on your local DataForge server.' })
    }

    const key = sessionKey(req.headers)
    try {
      if (req.method === 'GET') {
        if (supabase) return await supabase.status(req, send)
        if (!key) return send(200, { user: null })
        db ??= openDatabase(filename)
        const user = db.prepare(`
          SELECT users.id, users.email FROM sessions
          JOIN users ON users.id = sessions.user_id
          WHERE token_hash = ? AND expires_at > ?
        `).get(key, Date.now())
        return send(200, { user: user || null }, user ? {} : { 'Set-Cookie': cookie('', 0) })
      }
      if (req.method !== 'POST') return send(405, { error: 'Use GET or POST.' }, { Allow: 'GET, POST' })
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
        return send(415, { error: 'Expected a JSON request.' })
      }

      const chunks = []
      let size = 0
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        size += chunk.length
        if (size > 4096) {
          req.resume()
          return send(413, { error: 'Account request is too large.' })
        }
        chunks.push(chunk)
      }

      let body
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {
        return send(400, { error: 'Invalid account request.' })
      }

      const { action, email, password } = body || {}
      if (action === 'logout') {
        if (supabase) return await supabase.logout(req, send)
        if (key) {
          db ??= openDatabase(filename)
          db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(key)
        }
        return send(200, { user: null }, { 'Set-Cookie': cookie('', 0) })
      }
      if (action !== 'signup' && action !== 'login') return send(400, { error: 'Unknown account action.' })

      const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
      if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        return send(400, { error: 'Enter a valid email address.' })
      }
      if (typeof password !== 'string' || !password.length || password.length > 128 || (action === 'signup' && password.length < 12)) {
        return send(400, { error: action === 'signup' ? 'Use a password with 12 to 128 characters.' : 'Enter your password.' })
      }

      if (supabase) return await supabase.authenticate(req, send, action, address, password)

      const now = Date.now()
      while (attempts.length && attempts[0] <= now - 60_000) attempts.shift()
      if (attempts.length >= 12 || hashing >= 2) {
        return send(429, { error: 'Too many account attempts. Wait a moment and try again.' }, { 'Retry-After': '60' })
      }
      attempts.push(now)
      db ??= openDatabase(filename)

      const signup = action === 'signup'
      const existing = signup ? null : db.prepare('SELECT * FROM users WHERE email = ?').get(address)
      const salt = signup ? randomBytes(16) : existing?.salt || missingUserSalt
      hashing += 1
      let hash
      try { hash = await deriveKey(password, salt, 32, passwordOptions) } finally { hashing -= 1 }
      if (!signup && (!timingSafeEqual(hash, existing?.password_hash || missingUserHash) || !existing)) {
        return send(401, { error: 'The email or password is incorrect.' })
      }

      const user = { id: existing?.id || randomUUID(), email: address }
      const token = randomBytes(32).toString('base64url')
      const tokenHash = createHash('sha256').update(token).digest('hex')
      db.exec('BEGIN IMMEDIATE')
      try {
        if (signup) {
          const result = db.prepare('INSERT INTO users VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
            .run(user.id, user.email, salt, hash)
          if (!result.changes) {
            db.exec('ROLLBACK')
            return send(409, { error: 'That email already has an account. Sign in to continue.' })
          }
        }
        db.prepare('DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?').run(now, key)
        db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenHash, user.id, now + sessionSeconds * 1000)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
      return send(signup ? 201 : 200, { user }, { 'Set-Cookie': cookie(token, sessionSeconds) })
    } catch (error) {
      console.error('DataForge account request failed:', error.code || error.name)
      return send(500, { error: 'The local account service could not complete your request.' })
    }
  }
}
