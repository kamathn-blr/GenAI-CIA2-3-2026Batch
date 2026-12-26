const cookieName = 'dataforge_supabase_session'
const jwtPattern = /^[\w-]+\.[\w-]+\.[\w-]+$/
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

function identity(value) {
  if (typeof value?.id !== 'string' || !uuidPattern.test(value.id) || typeof value.email !== 'string') return null
  return { id: value.id, email: value.email }
}

function sessionCookie(token, age) {
  return `${cookieName}=${token}; Max-Age=${age}; Path=/api/account; HttpOnly; SameSite=Strict`
}

function readToken(req) {
  const value = (req.headers.cookie || '').match(/(?:^|;\s*)dataforge_supabase_session=([^;]+)/)?.[1]
  return value && value.length <= 3500 && jwtPattern.test(value) ? value : undefined
}

const authErrors = {
  email_not_confirmed: [403, 'Confirm your email using the link from Supabase, then sign in.'],
  invalid_credentials: [401, 'The email or password is incorrect.'],
  over_email_send_rate_limit: [429, 'Supabase has reached its email limit. Try again later.'],
  over_request_rate_limit: [429, 'Too many requests. Wait a moment and try again.'],
  signup_disabled: [403, 'Email sign-up is disabled in this Supabase project.'],
  weak_password: [400, 'Choose a stronger password that meets the Supabase project’s password settings.'],
  email_address_invalid: [400, 'Use an email address accepted by this Supabase project.']
}

export function createSupabaseAccountService(env) {
  const url = env.SUPABASE_URL?.trim()
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url && !key) return null

  const ready = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url || '') && /^sb_publishable_[\w-]+$/.test(key || '')
  const setupMessage = 'Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env, then restart DataForge.'
  const session = { provider: 'supabase', ready }

  async function call(path, { body, token, method } = {}) {
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: {
        apikey: key,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    })
    return { status: response.status, ok: response.ok, data: await response.json().catch(() => null) }
  }

  const unavailable = send => send(502, { error: 'Supabase Auth is unavailable. Check the project URL and publishable key, then try again.' })

  return {
    async status(req, send) {
      if (!ready) return send(200, { ...session, user: null, setupMessage })
      const token = readToken(req)
      if (!token) return send(200, { ...session, user: null })

      const result = await call('/user', { token }).catch(() => null)
      if (!result) return unavailable(send)
      if (result.status === 401 || result.status === 403) {
        return send(200, { ...session, user: null }, { 'Set-Cookie': sessionCookie('', 0) })
      }
      const user = identity(result.data)
      if (!result.ok || !user) return unavailable(send)
      return send(200, { ...session, user })
    },

    async authenticate(req, send, action, email, password) {
      if (!ready) return send(503, { error: setupMessage })
      const signup = action === 'signup'
      const redirectTo = encodeURIComponent(`http://${req.headers.host}/login`)
      const path = signup ? `/signup?redirect_to=${redirectTo}` : '/token?grant_type=password'
      const result = await call(path, { body: { email, password } }).catch(() => null)
      if (!result) return unavailable(send)

      if (!result.ok) {
        const mapped = Object.hasOwn(authErrors, result.data?.code) ? authErrors[result.data.code] : null
        if (mapped) return send(mapped[0], { error: mapped[1] })
        if (result.status === 429) return send(429, { error: 'Too many requests. Wait a moment and try again.' })
        if (signup && result.status >= 500) {
          return send(502, { error: 'Supabase could not create the account. Check the Auth logs and confirm that supabase-auth.sql ran successfully.' })
        }
        if (result.status >= 500 || result.status === 401) return unavailable(send)
        return send(signup ? 400 : 401, { error: signup ? 'Supabase could not sign up this email address.' : 'The email or password is incorrect.' })
      }

      const { access_token: token, expires_in: age } = result.data || {}
      const user = identity(result.data?.user ?? result.data)
      if (signup && user && !token) return send(202, { user: null, pendingConfirmation: true })
      if (!user || typeof token !== 'string' || token.length > 3500 || !jwtPattern.test(token) || !Number.isSafeInteger(age) || age <= 0) {
        return unavailable(send)
      }
      return send(signup ? 201 : 200, { user }, { 'Set-Cookie': sessionCookie(token, age) })
    },

    async logout(req, send) {
      const token = readToken(req)
      if (ready && token) await call('/logout?scope=local', { token, method: 'POST' }).catch(() => {})
      return send(200, { ...session, user: null }, { 'Set-Cookie': sessionCookie('', 0) })
    }
  }
}
