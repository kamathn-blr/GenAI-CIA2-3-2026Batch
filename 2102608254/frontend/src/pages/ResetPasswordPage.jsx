import { useRef, useState } from 'react'
import { useAuth } from '../components/AuthProvider.jsx'
import { supabase } from '../services/supabase.js'

export default function ResetPasswordPage() {
  const { recoveryStatus, finishPasswordRecovery, authFeedback, setAuthFeedback } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (!supabase || submitting.current || recoveryStatus !== 'ready') return
    setError('')
    setAuthFeedback('')
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    if (password !== confirmation) {
      setError('The passwords do not match.')
      return
    }

    submitting.current = true
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setPassword('')
      setConfirmation('')
      setSuccess(true)
    } catch (updateError) {
      setError(updateError.message || 'Your password could not be updated. Please try again.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Account security</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Choose a new password</h1>
        {recoveryStatus === 'pending' && (
          <p role="status" className="mt-4 text-sm text-slate-600">Verifying your recovery link…</p>
        )}
        {recoveryStatus === 'invalid' && (
          <>
            <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
              This recovery link is invalid or expired. Request a new link and try again.
            </p>
            <button type="button" onClick={finishPasswordRecovery} className="mt-5 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Back to sign in
            </button>
          </>
        )}
        {recoveryStatus === 'ready' && !success && (
          <>
            <p className="mt-2 text-sm text-slate-500">Enter and confirm your new password.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                New password
                <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-blue-600" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Confirm new password
                <input type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-blue-600" />
              </label>
              {(error || authFeedback) && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error || authFeedback}</p>}
              <button disabled={busy} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
                {busy ? 'Updating password…' : 'Update password'}
              </button>
            </form>
          </>
        )}
        {recoveryStatus === 'ready' && success && (
          <>
            <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">Your password has been updated.</p>
            <button type="button" onClick={finishPasswordRecovery} className="mt-5 w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
              Continue to workspace
            </button>
          </>
        )}
      </section>
    </main>
  )
}

