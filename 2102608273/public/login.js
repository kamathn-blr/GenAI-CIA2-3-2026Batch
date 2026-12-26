import { canUseAccounts, requestAccount } from './session.js'

const form = document.getElementById('account-form')
const heading = document.getElementById('account-heading')
const description = document.getElementById('account-description')
const password = document.getElementById('account-password')
const toggle = document.getElementById('password-toggle')
const hint = document.getElementById('password-hint')
const feedback = document.getElementById('account-error')
const notice = document.getElementById('account-notice')
const submit = document.getElementById('account-submit')
const submitLabel = submit.firstChild
const modeGroup = document.getElementById('account-modes')
const activeSession = document.getElementById('active-session')
const signOut = document.getElementById('landing-sign-out')
const sessionError = document.getElementById('session-error')
const guestEntry = document.getElementById('guest-entry')
const modes = [...document.querySelectorAll('[data-account-mode]')]
let mode, provider, setupMessage = ''

document.body.classList.toggle('dark', localStorage.theme === 'dark')

function showError(message = '') {
  feedback.hidden = !message
  feedback.textContent = message
}

function showNotice(message = '') {
  notice.hidden = !message
  notice.textContent = message
}

function setMode(nextMode) {
  mode = nextMode
  const signup = mode === 'signup'
  document.title = `${signup ? 'Sign up' : 'Sign in'} · DataForge`
  heading.textContent = signup ? 'Create your account' : 'Welcome back'
  const accountType = provider === 'supabase' ? 'DataForge account' : 'local DataForge account'
  description.textContent = signup ? `Create your ${accountType} with an email and password.` : `Sign in to your ${accountType}.`
  submitLabel.textContent = signup ? 'Create account ' : 'Sign in '
  password.autocomplete = signup ? 'new-password' : 'current-password'
  password.placeholder = signup ? 'Choose a password' : 'Enter your password'
  if (signup) password.minLength = 12
  else password.removeAttribute('minlength')
  hint.hidden = !signup
  for (const button of modes) button.setAttribute('aria-pressed', button.dataset.accountMode === mode)
  showError(setupMessage)
  showNotice()
}

const params = new URLSearchParams(location.search)
const callback = new URLSearchParams(location.hash.slice(1))
if (callback.has('access_token') || callback.has('error')) history.replaceState(null, '', location.pathname + location.search)
setMode(params.get('mode') === 'signup' ? 'signup' : 'login')
for (const button of modes) {
  button.addEventListener('click', () => {
    setMode(button.dataset.accountMode)
    history.replaceState(null, '', location.pathname + (mode === 'signup' ? '?mode=signup' : ''))
  })
}

toggle.addEventListener('click', () => {
  const reveal = password.type === 'password'
  password.type = reveal ? 'text' : 'password'
  toggle.textContent = reveal ? 'Hide' : 'Show'
  toggle.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password')
})

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (submit.disabled) return
  const fields = Object.fromEntries(new FormData(form))
  showError()
  showNotice()
  submit.disabled = true
  modes.forEach(button => { button.disabled = true })
  submitLabel.textContent = mode === 'signup' ? 'Creating account… ' : 'Signing in… '
  try {
    const result = await requestAccount(mode, fields)
    if (result.pendingConfirmation) {
      password.value = ''
      setMode('login')
      history.replaceState(null, '', location.pathname)
      submit.disabled = false
      modes.forEach(button => { button.disabled = false })
      showNotice('Check your email for the confirmation link, then sign in here.')
      return
    }
    location.replace('/workspace')
  } catch (error) {
    submitLabel.textContent = mode === 'signup' ? 'Create account ' : 'Sign in '
    submit.disabled = false
    modes.forEach(button => { button.disabled = false })
    showError(error.message)
  }
})

signOut.addEventListener('click', async () => {
  signOut.disabled = true
  sessionError.hidden = true
  try {
    await requestAccount('logout')
    location.replace('/')
  } catch (error) {
    sessionError.textContent = error.message
    sessionError.hidden = false
    signOut.disabled = false
  }
})

if (canUseAccounts) {
  requestAccount().then(({ user, provider: accountProvider, ready, setupMessage: requiredSetup }) => {
    if (user) {
      heading.textContent = 'Welcome back'
      description.textContent = `Signed in as ${user.email}.`
      modeGroup.hidden = true
      form.hidden = true
      guestEntry.hidden = true
      activeSession.hidden = false
      return
    }
    provider = accountProvider
    setupMessage = requiredSetup || ''
    setMode(mode)
    submit.disabled = ready === false
    if (callback.has('error')) showError('The email confirmation link is invalid or expired.')
    else if (callback.has('access_token')) showNotice('Your email is confirmed. Sign in to continue.')
  }).catch(error => showError(error.message))
} else {
  modeGroup.hidden = true
  form.hidden = true
  description.textContent = 'You can use this deployment as a guest. Account sign-in is available on the local DataForge server.'
}
