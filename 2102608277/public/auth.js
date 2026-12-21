(() => {
  const loginView = document.querySelector('#login-view')
  const appShell = document.querySelector('#app-shell')
  const form = document.querySelector('#login-form')
  const emailField = document.querySelector('#email-field')
  const emailInput = document.querySelector('#login-email')
  const passwordInput = document.querySelector('#login-password')
  const passwordLabel = document.querySelector('#password-label')
  const message = document.querySelector('#login-message')
  const toggle = document.querySelector('#toggle-password')
  const submit = document.querySelector('#login-submit')
  const submitText = submit.querySelector('span')
  const switchButton = document.querySelector('#auth-switch')
  const forgotButton = document.querySelector('#forgot-password')
  const resendButton = document.querySelector('#resend-verification')
  const links = document.querySelector('#auth-links')
  const logout = document.querySelector('#logout')
  const title = document.querySelector('#login-title')
  const kicker = document.querySelector('#auth-kicker')
  const description = document.querySelector('#auth-description')
  const localProjectPrefix = 'cloudpilot-projects:'
  let client = null
  let currentUser = null
  let mode = 'signin'
  let busy = false
  let migratedUser = ''

  function setMessage(text = '', kind = '') {
    message.textContent = text
    message.className = 'auth-message' + (kind ? ' ' + kind : '')
  }

  function setBusy(value) {
    busy = value
    submit.disabled = value || !client
    switchButton.disabled = value
    forgotButton.disabled = value
    resendButton.disabled = value
    if (value) submitText.textContent = mode === 'signup' ? 'Creating account…' : mode === 'recovery' ? 'Updating password…' : 'Signing in…'
    else updateSubmitText()
  }

  function updateSubmitText() {
    submitText.textContent = mode === 'signup' ? 'Create verified account' : mode === 'recovery' ? 'Set new password' : 'Sign in to CloudPilot'
  }

  function setMode(next, preserveMessage = false) {
    mode = next
    const recovery = next === 'recovery'
    const signup = next === 'signup'
    kicker.textContent = recovery ? 'ACCOUNT RECOVERY' : signup ? 'CREATE YOUR ACCOUNT' : 'SECURE WORKSPACE'
    title.textContent = recovery ? 'Choose a new password' : signup ? 'Create your CloudPilot account' : 'Sign in to your workspace'
    description.textContent = recovery ? 'Enter a new password for your verified account.' : signup ? 'Verify your email, then access your projects from any device.' : 'Continue planning your infrastructure across devices.'
    emailField.hidden = recovery
    emailInput.disabled = recovery
    passwordLabel.textContent = recovery ? 'New password' : 'Password'
    passwordInput.autocomplete = signup || recovery ? 'new-password' : 'current-password'
    passwordInput.placeholder = recovery ? 'Enter a new password' : signup ? 'Create a secure password' : 'Enter your password'
    forgotButton.hidden = signup || recovery
    links.hidden = recovery
    switchButton.textContent = signup ? 'Already have an account? Sign in' : 'Create an account'
    resendButton.hidden = true
    passwordInput.value = ''
    if (!preserveMessage) setMessage()
    updateSubmitText()
  }

  function initials(email) {
    return email.split('@')[0].split(/[._-]/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'CP'
  }

  function createProjectRepository() {
    return {
      async list() {
        if (!currentUser) throw new Error('Your session expired. Please sign in again.')
        const { data, error } = await client.from('cloudpilot_projects').select('id,data,updated_at').order('updated_at', { ascending: false }).limit(100)
        if (error) throw error
        return (data || []).map(row => ({ ...row.data, id: row.id, updatedAt: Date.parse(row.updated_at) || Date.now() }))
      },
      async upsert(project) {
        if (!currentUser) throw new Error('Your session expired. Please sign in again.')
        const { id, updatedAt, ...data } = project
        const { error } = await client.from('cloudpilot_projects').upsert({ id, user_id: currentUser.id, data, updated_at: new Date(updatedAt || Date.now()).toISOString() }, { onConflict: 'user_id,id' })
        if (error) throw error
      },
      async remove(id) {
        if (!currentUser) throw new Error('Your session expired. Please sign in again.')
        const { error } = await client.from('cloudpilot_projects').delete().eq('user_id', currentUser.id).eq('id', id)
        if (error) throw error
      }
    }
  }

  async function migrateLocalProjects(user) {
    if (migratedUser === user.id) return
    migratedUser = user.id
    const key = localProjectPrefix + user.email.toLowerCase()
    let projects = []
    try { projects = JSON.parse(localStorage.getItem(key) || '[]') } catch {}
    if (!Array.isArray(projects) || !projects.length) return
    try {
      for (const project of projects) {
        if (project?.id && project.requirements) await window.CloudPilotProjects.upsert(project)
      }
      localStorage.removeItem(key)
    } catch (error) {
      console.warn('CloudPilot local project migration will retry later:', error.message)
      migratedUser = ''
    }
  }

  function openWorkspace(user) {
    if (!user?.email) return
    currentUser = user
    window.CloudPilotAuth = { email: user.email, userId: user.id }
    window.CloudPilotProjects = createProjectRepository()
    loginView.hidden = true
    appShell.hidden = false
    document.title = 'CloudPilot | Infrastructure planner'
    document.querySelector('#user-email').textContent = user.email
    document.querySelector('#account-avatar').textContent = initials(user.email)
    requestAnimationFrame(() => document.querySelector('article')?.focus({ preventScroll: true }))
    migrateLocalProjects(user)
  }

  function openLogin(preserveMessage = false) {
    currentUser = null
    window.CloudPilotAuth = null
    window.CloudPilotProjects = null
    appShell.hidden = true
    loginView.hidden = false
    document.title = 'CloudPilot | Sign in'
    if (mode === 'recovery') return
    setMode('signin', preserveMessage)
    if (!preserveMessage) setMessage()
    emailInput.focus()
  }

  function redirectUrl() {
    return new URL('/', location.href).href
  }

  toggle.addEventListener('click', () => {
    const showing = passwordInput.type === 'text'
    passwordInput.type = showing ? 'password' : 'text'
    toggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password')
    toggle.setAttribute('aria-pressed', String(!showing))
    passwordInput.focus()
  })

  switchButton.addEventListener('click', () => setMode(mode === 'signup' ? 'signin' : 'signup'))

  forgotButton.addEventListener('click', async () => {
    if (busy || !client) return
    if (!emailInput.checkValidity()) { emailInput.reportValidity(); return }
    setBusy(true)
    const { error } = await client.auth.resetPasswordForEmail(emailInput.value.trim(), { redirectTo: redirectUrl() })
    setBusy(false)
    setMessage(error ? error.message : 'Password reset email sent. Open the link on this device to choose a new password.', error ? 'error' : 'success')
  })

  resendButton.addEventListener('click', async () => {
    if (busy || !client || !emailInput.value.trim()) return
    setBusy(true)
    const { error } = await client.auth.resend({ type: 'signup', email: emailInput.value.trim(), options: { emailRedirectTo: redirectUrl() } })
    setBusy(false)
    setMessage(error ? error.message : 'A new verification email has been sent.', error ? 'error' : 'success')
  })

  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (busy || !client) return
    if (!form.checkValidity()) { form.reportValidity(); return }
    setBusy(true)
    setMessage()

    if (mode === 'recovery') {
      const { data, error } = await client.auth.updateUser({ password: passwordInput.value })
      setBusy(false)
      if (error) return setMessage(error.message, 'error')
      setMessage('Password updated. Your workspace is ready.', 'success')
      return openWorkspace(data.user)
    }

    const email = emailInput.value.trim()
    const password = passwordInput.value
    if (mode === 'signup') {
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl() } })
      setBusy(false)
      if (error) return setMessage(error.message, 'error')
      if (data.session && data.user?.email_confirmed_at) return openWorkspace(data.user)
      resendButton.hidden = false
      passwordInput.value = ''
      return setMessage('Check your inbox and verify your email before signing in. The link will return you to CloudPilot.', 'success')
    }

    const { data, error } = await client.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) {
      if (/confirm|verified/i.test(error.message)) resendButton.hidden = false
      return setMessage(error.message, 'error')
    }
    if (!data.user?.email_confirmed_at) {
      await client.auth.signOut({ scope: 'local' })
      resendButton.hidden = false
      return setMessage('Verify your email before signing in.', 'error')
    }
    openWorkspace(data.user)
  })

  logout.addEventListener('click', async () => {
    logout.disabled = true
    if (client) await client.auth.signOut({ scope: 'local' })
    window.CloudPilotAuth = null
    window.CloudPilotProjects = null
    location.reload()
  })

  async function handleAuthChange(event, session) {
    if (event === 'PASSWORD_RECOVERY') {
      appShell.hidden = true
      loginView.hidden = false
      setMode('recovery')
      setMessage('Your reset link is verified. Choose a new password.', 'success')
      passwordInput.focus()
      return
    }
    if (session?.user?.email_confirmed_at) openWorkspace(session.user)
    else if (event === 'SIGNED_OUT') openLogin()
  }

  async function initialize() {
    appShell.hidden = true
    loginView.hidden = false
    setMessage('Connecting to secure account services…')
    try {
      const response = await fetch('/api/config', { cache: 'no-store' })
      const config = await response.json()
      if (!response.ok || !config.configured) throw new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, then restart the server.')
      if (!window.supabase?.createClient) throw new Error('The Supabase client could not load. Check your internet connection and content security policy.')
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
      client.auth.onAuthStateChange((event, session) => setTimeout(() => handleAuthChange(event, session), 0))
      const { data, error } = await client.auth.getSession()
      if (error) throw error
      setBusy(false)
      if (data.session?.user?.email_confirmed_at) openWorkspace(data.session.user)
      else { openLogin(); setMessage() }
    } catch (error) {
      client = null
      setBusy(false)
      submit.disabled = true
      setMessage(error.message, 'error')
    }
  }

  initialize()
})()
