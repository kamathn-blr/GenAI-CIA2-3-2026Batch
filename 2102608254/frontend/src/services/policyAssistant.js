import { getCurrentAccessToken } from './authSession.js'
import { bearerAuthorization } from './sessionToken.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

export async function askPolicyQuestion(documentId, question, history = []) {
  const accessToken = await getCurrentAccessToken()

  let response
  try {
    response = await fetch(`${API_BASE_URL}/assistant/ask`, {
      method: 'POST',
      headers: {
        Authorization: bearerAuthorization(accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ document_id: documentId, question, history }),
    })
  } catch {
    throw new Error(`Could not reach the backend through ${API_BASE_URL}. Start the Flask server and try again.`)
  }

  let body
  try {
    body = await response.json()
  } catch {
    throw new Error('The backend returned an unreadable response.')
  }
  if (!response.ok || body.success !== true) {
    throw new Error(body.error?.message || `The request failed (${response.status}).`)
  }
  return body.data.response
}
