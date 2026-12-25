import { getCurrentAccessToken } from './authSession.js'
import { bearerAuthorization } from './sessionToken.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

async function requestJson(path, options = {}) {
  const accessToken = await getCurrentAccessToken()
  const headers = new Headers(options.headers || {})
  headers.set('Authorization', bearerAuthorization(accessToken))
  let response
  try { response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers }) }
  catch { throw new Error(`Could not reach the backend through ${API_BASE_URL}. Start the Flask server and try again.`) }
  let body
  try { body = await response.json() } catch { throw new Error('The backend returned an unreadable response.') }
  if (!response.ok || body.success !== true) throw new Error(body.error?.message || `The request failed (${response.status}).`)
  return body.data
}

export function listDocuments() { return requestJson('/documents') }
export function listHistory() { return requestJson('/documents/history') }
export function uploadDocument(file) {
  const formData = new FormData(); formData.append('file', file)
  return requestJson('/documents', { method: 'POST', body: formData })
}
export function deleteDocument(documentId) { return requestJson(`/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' }) }
