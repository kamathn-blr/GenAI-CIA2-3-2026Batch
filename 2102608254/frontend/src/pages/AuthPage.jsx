import { useRef, useState } from 'react'
import { useAuth } from '../components/AuthProvider.jsx'
import { supabase } from '../services/supabase.js'

async function upsertProfile(user, requestedName = '') {
  if (!user?.id) {
    throw new Error('Your account was signed in, but the profile could not be identified.')
  }

  let displayName = typeof requestedName === 'string' ? requestedName.trim() : ''
  if (!displayName && typeof user.user_metadata?.display_name === 'string') {
    displayName = user.user_metadata.display_name.trim()
  }

  if (!displayName) {
    const { data: profile, error: profileReadError } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', user.id)
      .maybeSingle()

    if (profileReadError) {
      throw new Error('Your account was signed in, but we could not check its profile. Please try again.')
    }
    displayName = profile?.display_name?.trim() || ''
  }

  if (!displayName) {
    displayName = user.email?.split('@')[0]?.trim() || 'Policyholder'
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .upsert({ id: user.id, display_name: displayName }, { onConflict: 'id' })

  if (profileError) {
    throw new Error('Your account was authenticated, but its profile could not be saved. Please try again.')
  }
}

export default function AuthPage() {
  const { authFeedback, setAuthFeedback } = useAuth()
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [message, setMessage] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (!supabase || submitting.current) return

    const normalizedName = displayName.trim()
    if (mode === 'register' && !normalizedName) {
      setAuthFeedback('Enter your name to create an account.')
      return
    }

    submitting.current = true
    setBusy(true)
    setAuthFeedback('')
    setMessage('')
    try {
      if (mode === 'forgot') {
        const redirectUrl = new URL(window.location.origin)
        redirectUrl.searchParams.set('auth', 'recovery')
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectUrl.toString(),
        })
        if (resetError) throw resetError
        setMessage('If an account exists for this email, a recovery link will be sent. Check your inbox and spam folder.')
      } else if (mode === 'register') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: normalizedName } },
        })
        if (authError) throw authError

        if (data.user && data.session) {
          await upsertProfile(data.user, normalizedName)
        }
        if (!data.session) {
          setMessage('Account created. Check your email to confirm it, then sign in.')
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (authError) throw authError
        await upsertProfile(data.user)
      }
    } catch (submitError) {
      setAuthFeedback(submitError.message || 'Authentication failed. Please try again.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  if (!supabase) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
        <section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Supabase setup required</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-950">Authentication is not configured</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>frontend/.env.local</code>, and configure the matching values in <code>backend/.env</code>. Restart both development servers afterward.
          </p>
        </section>
      </main>
    )
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Insurance workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
          {mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create your account' : 'Reset your password'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {mode === 'forgot' ? 'Enter the email address for your account and we’ll send a recovery link if it exists.' : 'Your policy documents are private to your account.'}
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <label className="block text-sm font-medium text-slate-700">
              Name
              <input
                autoComplete="name"
                required
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-blue-600"
              />
            </label>
          )}
          <label className="block text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-blue-600"
            />
          </label>
          {mode !== 'forgot' && (
            <label className="block text-sm font-medium text-slate-700">
              Password
              <input
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-blue-600"
              />
            </label>
          )}
          {authFeedback && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {authFeedback}
            </p>
          )}
          {message && (
            <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {message}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send recovery email'}
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {mode === 'login' && (
            <button type="button" onClick={() => { setMode('forgot'); setAuthFeedback(''); setMessage('') }} className="text-sm font-medium text-blue-700 hover:text-blue-800">
              Forgot password?
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setAuthFeedback('')
              setMessage('')
            }}
            className="text-sm font-medium text-blue-700 hover:text-blue-800"
          >
            {mode === 'register' ? 'Already registered? Sign in' : mode === 'forgot' ? 'Back to sign in' : 'Need an account? Register'}
          </button>
        </div>
      </section>
    </main>
  )
}

