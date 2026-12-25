export function createAccessTokenProvider(auth, now = () => Date.now(), onTokenSelected = () => {}) {
  let refreshInFlight = null
  function reportTokenSelected(source, expiresAt) {
    const expiresInSeconds = Number.isFinite(expiresAt)
      ? Math.max(0, Math.floor(expiresAt - now() / 1000))
      : null
    onTokenSelected({ source, expiresInSeconds })
  }

  return async function getAccessToken() {
    const { data, error } = await auth.getSession()
    if (error) throw new Error('Your session could not be restored. Sign in again to continue.')
    const session = data?.session
    if (!session?.access_token) throw new Error('Your session has expired. Sign in again to continue.')
    const expiresSoon = !Number.isFinite(session.expires_at)
      || session.expires_at <= Math.floor(now() / 1000) + 60
    if (!expiresSoon) {
      reportTokenSelected('session', session.expires_at)
      return session.access_token
    }
    if (!refreshInFlight) {
      refreshInFlight = auth.refreshSession()
        .then(async ({ data: refreshed, error: refreshError }) => {
          if (!refreshError && refreshed?.session?.access_token) {
            reportTokenSelected('refresh', refreshed.session.expires_at)
            return refreshed.session.access_token
          }
          await auth.signOut({ scope: 'local' }).catch(() => {})
          throw new Error('Your session has expired. Sign in again to continue.')
        })
        .finally(() => { refreshInFlight = null })
    }
    return refreshInFlight
  }
}

export function bearerAuthorization(accessToken) {
  return `Bearer ${accessToken}`
}
