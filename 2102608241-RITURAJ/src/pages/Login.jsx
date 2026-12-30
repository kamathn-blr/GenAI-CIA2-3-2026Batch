import {
  AlertCircle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
} from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

const MODES = { SIGN_IN: 'sign-in', SIGN_UP: 'sign-up', FORGOT: 'forgot', RESET: 'reset' }

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.23 1.16-3.25 0-6-2.2-6.98-5.15H1.01v3.14C3.05 21.2 7.24 24 12 24Z" />
      <path fill="#FBBC05" d="M5.02 14c-.25-.72-.39-1.49-.39-2.28s.14-1.56.39-2.28V6.3H1.01A11.97 11.97 0 0 0 0 11.72c0 1.94.46 3.77 1.01 5.42L5.02 14Z" />
      <path fill="#EA4335" d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.8 1.01 6.86l4.01 3.14c.98-2.95 3.73-5.25 6.98-5.25Z" />
    </svg>
  )
}

export default function Login() {
  const {
    user,
    loading,
    actionLoading,
    error,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    updatePassword,
    clearError,
  } = useAuth()
  const [mode, setMode] = useState(
    new URLSearchParams(window.location.search).get('mode') === 'reset' ||
      window.location.hash.includes('type=recovery')
      ? MODES.RESET
      : MODES.SIGN_IN,
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [formError, setFormError] = useState('')

  function changeMode(nextMode) {
    setMode(nextMode)
    setPassword('')
    setConfirmPassword('')
    setSuccessMessage('')
    setFormError('')
    clearError()
  }

  function validate({ needsPassword = true, needsConfirmation = false } = {}) {
    if (!isValidEmail(email.trim())) return 'Enter a valid email address.'
    if (needsPassword && password.length < 6) return 'Password must be at least 6 characters.'
    if (needsConfirmation && password !== confirmPassword) return 'Passwords do not match.'
    return ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSuccessMessage('')

    if (mode === MODES.FORGOT) {
      const validationError = validate({ needsPassword: false })
      if (validationError) return setFormError(validationError)
      if (await sendPasswordReset(email)) setSuccessMessage('Check your email for a password reset link.')
      return
    }

    const validationError = validate({
      needsConfirmation: mode === MODES.SIGN_UP || mode === MODES.RESET,
    })
    if (validationError) return setFormError(validationError)

    if (mode === MODES.SIGN_IN) {
      await signInWithEmail(email, password)
    } else if (mode === MODES.SIGN_UP) {
      const data = await signUpWithEmail(email, password)
      if (data) {
        if (data.session) {
          setSuccessMessage('Account created. Signing you in…')
        } else {
          // When Supabase email confirmation is disabled, signUp normally
          // returns a session. This fallback keeps the experience direct if
          // the project returns the account without one.
          await signInWithEmail(email, password)
        }
      }
    } else if (await updatePassword(password)) {
      setSuccessMessage('Password updated successfully. You can now sign in.')
      setPassword('')
      setConfirmPassword('')
      setMode(MODES.SIGN_IN)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-indigo-400" /></div>
  }
  if (user && mode !== MODES.RESET) return <Navigate to="/dashboard" replace />

  const isForgot = mode === MODES.FORGOT
  const isReset = mode === MODES.RESET
  const isSignUp = mode === MODES.SIGN_UP
  const title = isReset ? 'Create a new password' : isForgot ? 'Reset your password' : isSignUp ? 'Create your account' : 'Welcome back'
  const subtitle = isReset
    ? 'Choose a strong password for your KnowSphere AI account.'
    : isForgot
      ? 'Enter your email and we’ll send you a secure reset link.'
      : isSignUp
        ? 'Save your notes and conversations in your personal knowledge base.'
        : 'Sign in to access your personal knowledge base and smart search assistant.'
  const displayedError = formError || error

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400"><BrainCircuit className="h-6 w-6" /></div>
        <h1 className="text-center text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-center text-sm text-slate-400">{subtitle}</p>

        {displayedError && <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"><AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" /><span>{displayedError}</span></div>}
        {successMessage && <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"><CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" /><span>{successMessage}</span></div>}

        {!isForgot && !isReset && <>
          <button type="button" onClick={signInWithGoogle} disabled={actionLoading} className="mt-6 w-full flex items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow hover:bg-slate-100 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
            {actionLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-700" /> : <GoogleIcon />}<span>Continue with Google</span>
          </button>
          <div className="my-6 flex items-center gap-3 text-xs text-slate-500"><div className="h-px flex-1 bg-slate-800" /><span>OR CONTINUE WITH EMAIL</span><div className="h-px flex-1 bg-slate-800" /></div>
        </>}

        <form onSubmit={handleSubmit} className={isForgot || isReset ? 'mt-6' : ''}>
          <label className="block text-sm font-medium text-slate-300" htmlFor="email">Email address</label>
          <div className="relative mt-2"><Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" disabled={isReset} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-10 py-3 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-indigo-500 disabled:opacity-60" /></div>

          {!isForgot && <>
            <label className="mt-4 block text-sm font-medium text-slate-300" htmlFor="password">{isReset ? 'New password' : 'Password'}</label>
            <div className="relative mt-2"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" autoComplete={isReset || isSignUp ? 'new-password' : 'current-password'} className="w-full rounded-xl border border-slate-800 bg-slate-950 px-10 py-3 pr-11 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-indigo-500" /><button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
          </>}

          {(isSignUp || isReset) && <><label className="mt-4 block text-sm font-medium text-slate-300" htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" autoComplete="new-password" className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-indigo-500" /></>}

          {mode === MODES.SIGN_IN && <div className="mt-3 text-right"><button type="button" onClick={() => changeMode(MODES.FORGOT)} className="text-xs font-medium text-indigo-400 hover:text-indigo-300">Forgot password?</button></div>}
          <button type="submit" disabled={actionLoading} className="mt-5 w-full rounded-xl bg-indigo-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60">{actionLoading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : isReset ? 'Update password' : isForgot ? 'Send reset link' : isSignUp ? 'Create account' : 'Sign in'}</button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-400">
          {(isForgot || isReset) ? <button type="button" onClick={() => changeMode(MODES.SIGN_IN)} className="inline-flex items-center gap-1.5 font-medium text-indigo-400 hover:text-indigo-300"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</button> : isSignUp ? <>Already have an account? <button type="button" onClick={() => changeMode(MODES.SIGN_IN)} className="font-medium text-indigo-400 hover:text-indigo-300">Sign in</button></> : <>Don’t have an account? <button type="button" onClick={() => changeMode(MODES.SIGN_UP)} className="font-medium text-indigo-400 hover:text-indigo-300">Create one</button></>}
        </div>
      </div>
    </main>
  )
}
