import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState(
    isSupabaseConfigured
      ? null
      : 'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are missing.',
  )

  useEffect(() => {
    if (!supabase) return

    let active = true

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return
        if (sessionError) {
          setError(sessionError.message)
        } else {
          setSession(data.session)
          setUser(data.session?.user ?? null)
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to restore authentication session.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function signInWithGoogle() {
    if (!supabase) {
      setError('Supabase is not configured.')
      return
    }
    setError(null)
    setActionLoading(true)
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
        },
      })
      if (oauthError) {
        setError(oauthError.message)
        setActionLoading(false)
      }
    } catch (err) {
      setError(err.message || 'Failed to sign in with Google.')
      setActionLoading(false)
    }
  }

  async function signInWithEmail(email, password) {
    if (!supabase) {
      setError('Supabase is not configured.')
      return false
    }
    setError(null)
    setActionLoading(true)
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (signInError) {
        setError(signInError.message)
        return false
      }
      return true
    } catch (err) {
      setError(err.message || 'Failed to sign in.')
      return false
    } finally {
      setActionLoading(false)
    }
  }

  async function signUpWithEmail(email, password) {
    if (!supabase) {
      setError('Supabase is not configured.')
      return null
    }
    setError(null)
    setActionLoading(true)
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/dashboard` },
      })
      if (signUpError) {
        setError(signUpError.message)
        return null
      }
      return data
    } catch (err) {
      setError(err.message || 'Failed to create your account.')
      return null
    } finally {
      setActionLoading(false)
    }
  }

  async function sendPasswordReset(email) {
    if (!supabase) {
      setError('Supabase is not configured.')
      return false
    }
    setError(null)
    setActionLoading(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: `${window.location.origin}/login?mode=reset` },
      )
      if (resetError) {
        setError(resetError.message)
        return false
      }
      return true
    } catch (err) {
      setError(err.message || 'Failed to send the password reset email.')
      return false
    } finally {
      setActionLoading(false)
    }
  }

  async function updatePassword(password) {
    if (!supabase) {
      setError('Supabase is not configured.')
      return false
    }
    setError(null)
    setActionLoading(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.message)
        return false
      }
      return true
    } catch (err) {
      setError(err.message || 'Failed to update your password.')
      return false
    } finally {
      setActionLoading(false)
    }
  }

  async function signOut() {
    if (!supabase) return
    setError(null)
    setActionLoading(true)
    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        setError(signOutError.message)
      }
    } catch (err) {
      setError(err.message || 'Failed to sign out.')
    } finally {
      setActionLoading(false)
    }
  }

  function clearError() {
    setError(null)
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        actionLoading,
        error,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        updatePassword,
        signOut,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
