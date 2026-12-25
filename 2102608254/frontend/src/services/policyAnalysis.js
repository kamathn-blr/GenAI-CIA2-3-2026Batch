import { getCurrentAccessToken } from './authSession.js'
import { bearerAuthorization } from './sessionToken.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

function safeRequestPath(requestUrl) {
  try {
    return new URL(requestUrl, window.location.origin).pathname
  } catch {
    return requestUrl.split('?')[0]
  }
}

function reportDiagnostic(onDiagnostic, update) {
  if (typeof onDiagnostic === 'function') onDiagnostic(update)
}

function createAnalysisError(message, code, status = null) {
  const error = new Error(message)
  error.code = code
  error.status = status
  return error
}

async function requestAnalysis(documentId, method, onDiagnostic) {
  const path = `/documents/${encodeURIComponent(documentId)}/analysis`
  const requestUrl = `${API_BASE_URL}${path}`
  const requestPath = safeRequestPath(requestUrl)
  let accessToken
  try {
    accessToken = await getCurrentAccessToken()
  } catch {
    const message = 'Your session has expired. Sign in again to continue.'
    reportDiagnostic(onDiagnostic, {
      analysisRequestStarted: false,
      requestPath,
      httpResponseStatus: 'Not sent',
      apiErrorCode: 'session_unavailable',
      apiErrorMessage: message,
    })
    console.warn('[policy-atlas] analysis_request_blocked', { method, requestPath, reason: 'session_unavailable' })
    throw createAnalysisError(message, 'session_unavailable')
  }

  reportDiagnostic(onDiagnostic, {
    analysisRequestStarted: true,
    requestPath,
    httpResponseStatus: 'Pending',
    apiErrorCode: 'None',
    apiErrorMessage: 'None',
  })
  console.info('[policy-atlas] analysis_request_started', { method, requestPath, documentId, authenticated: true })
  let response
  try {
    response = await fetch(requestUrl, {
      method,
      headers: { Authorization: bearerAuthorization(accessToken) },
    })
  } catch {
    const message = `Could not reach the backend through ${API_BASE_URL}. Start the Flask server and try again.`
    reportDiagnostic(onDiagnostic, { httpResponseStatus: 'No response', apiErrorCode: 'network_error', apiErrorMessage: message })
    console.warn('[policy-atlas] analysis_request_network_error', { method, requestPath, documentId })
    throw createAnalysisError(message, 'network_error')
  }

  reportDiagnostic(onDiagnostic, { httpResponseStatus: String(response.status) })
  console.info('[policy-atlas] analysis_request_response', { method, requestPath, documentId, status: response.status })

  let body
  try {
    body = await response.json()
  } catch {
    const message = 'The backend returned an unreadable response.'
    reportDiagnostic(onDiagnostic, { apiErrorCode: 'invalid_response', apiErrorMessage: message })
    throw createAnalysisError(message, 'invalid_response', response.status)
  }
  if (!response.ok || body.success !== true) {
    const code = typeof body.error?.code === 'string' ? body.error.code : 'request_failed'
    const message = typeof body.error?.message === 'string' ? body.error.message.slice(0, 240) : `The request failed (${response.status}).`
    reportDiagnostic(onDiagnostic, { apiErrorCode: code, apiErrorMessage: message })
    throw createAnalysisError(message, code, response.status)
  }
  reportDiagnostic(onDiagnostic, { apiErrorCode: 'None', apiErrorMessage: 'None' })
  return body.data
}

export function getPolicyAnalysis(documentId, onDiagnostic) {
  return requestAnalysis(documentId, 'GET', onDiagnostic)
}

export function analyzePolicy(documentId) {
  return requestAnalysis(documentId, 'POST')
}
