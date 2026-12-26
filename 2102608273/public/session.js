export const canUseAccounts = ['127.0.0.1', 'localhost'].includes(location.hostname)

export async function requestAccount(action, fields = {}) {
  const options = action ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields })
  } : {}
  const response = await fetch('/api/account', { ...options, signal: AbortSignal.timeout(15000) })
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('To use a local account, open DataForge with npm.cmd start.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'The account service is unavailable.')
  return result
}
