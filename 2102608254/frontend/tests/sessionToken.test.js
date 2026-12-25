import test from 'node:test'
import assert from 'node:assert/strict'
import { bearerAuthorization, createAccessTokenProvider } from '../src/services/sessionToken.js'

const tokenSession = (token, expiresAt) => ({ access_token: token, expires_at: expiresAt })

test('returns the current token without refreshing a healthy session', async () => {
  let refreshCalls = 0
  const getToken = createAccessTokenProvider({
    async getSession() { return { data: { session: tokenSession('fresh-token', 2000) } } },
    async refreshSession() { refreshCalls += 1 },
  }, () => 1_000_000)
  assert.equal(await getToken(), 'fresh-token')
  assert.equal(refreshCalls, 0)
})

test('refreshes an expiring session once for simultaneous requests', async () => {
  let refreshCalls = 0
  let completeRefresh
  const selected = []
  const auth = {
    async getSession() { return { data: { session: tokenSession('old-token', 1000) } } },
    refreshSession() {
      refreshCalls += 1
      return new Promise((resolve) => { completeRefresh = resolve })
    },
    async signOut() {},
  }
  const getToken = createAccessTokenProvider(auth, () => 1_000_000, (diagnostic) => selected.push(diagnostic))
  const requests = [getToken(), getToken(), getToken()]
  await Promise.resolve()
  completeRefresh({ data: { session: tokenSession('refreshed-token', 5000) } })
  const authorizationHeaders = await Promise.all(requests.map(async (request) => bearerAuthorization(await request)))
  assert.deepEqual(authorizationHeaders, ['Bearer refreshed-token', 'Bearer refreshed-token', 'Bearer refreshed-token'])
  assert.equal(refreshCalls, 1)
  assert.deepEqual(selected, [{ source: 'refresh', expiresInSeconds: 4000 }])
})

test('clears only the local session and rejects when refresh fails', async () => {
  let signOutScope = ''
  const getToken = createAccessTokenProvider({
    async getSession() { return { data: { session: tokenSession('expired-token', 1) } } },
    async refreshSession() { return { data: { session: null }, error: new Error('refresh failed') } },
    async signOut(options) { signOutScope = options.scope },
  }, () => 1_000_000)
  await assert.rejects(getToken(), /session has expired/i)
  assert.equal(signOutScope, 'local')
})
