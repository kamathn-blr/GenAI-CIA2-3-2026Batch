import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase, supabaseConfigured } from '../services/supabase.js'

const AuthContext = createContext(null)

function isRecoveryRedirect() {
  return typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('auth') === 'recovery'
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(supabaseConfigured)
  const [authFeedback, setAuthFeedback] = useState('')
  const [recoveryStatus, setRecoveryStatus] = useState(() => (isRecoveryRedirect() ? 'pending' : 'idle'))

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    let authEventReceived = false
    const recoveryRedirect = isRecoveryRedirect()
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      authEventReceived = true
      if (!active) return
      setSession(nextSession)
      setLoading(false)

      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryStatus('ready')
        setAuthFeedback('')
      } else if (event === 'INITIAL_SESSION' && recoveryRedirect) {
        setRecoveryStatus(nextSession ? 'ready' : 'invalid')
      }
    })

    async function restoreSession() {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (active && !authEventReceived) {
          setSession(data.session)
          if (recoveryRedirect) setRecoveryStatus(data.session ? 'ready' : 'invalid')
        }
      } catch {
        if (active && !authEventReceived) {
          setSession(null)
          if (recoveryRedirect) setRecoveryStatus('invalid')
          setAuthFeedback('We could not restore your saved session. Please sign in again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    restoreSession()
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  function finishPasswordRecovery() {
    setRecoveryStatus('idle')
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      for (const parameter of ['auth', 'code', 'error', 'error_code', 'error_description', 'token_hash', 'type']) {
        url.searchParams.delete(parameter)
      }
      url.hash = ''
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}`)
    }
  }

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      configured: supabaseConfigured,
      authFeedback,
      setAuthFeedback,
      recoveryStatus,
      finishPasswordRecovery,
    }),
    [session, loading, authFeedback, recoveryStatus],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
