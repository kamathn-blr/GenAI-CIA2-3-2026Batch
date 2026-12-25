import { getCurrentAccessToken } from './authSession.js'
import { bearerAuthorization } from './sessionToken.js'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

async function requestReport(path, payload, fallbackFilename) {
  const accessToken = await getCurrentAccessToken()

  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: bearerAuthorization(accessToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new Error(`Could not reach the backend through ${API_BASE_URL}. Start the Flask server and try again.`)
  }

  if (!response.ok) {
    let message = `The request failed (${response.status}).`
    try {
      const body = await response.json()
      message = body.error?.message || message
    } catch {
      // Keep the safe status-based message when the backend did not return JSON.
    }
    throw new Error(message)
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/pdf')) {
    throw new Error('The backend did not return a PDF report.')
  }
  const blob = await response.blob()
  if (!blob.size) throw new Error('The generated report was empty. Try again.')
  const disposition = response.headers.get('content-disposition') || ''
  const filename = disposition.match(/filename=([^;]+)/i)?.[1]?.trim()
  downloadBlob(blob, filename || fallbackFilename)
}

export function downloadPolicyAnalysisReport(documentId) {
  return requestReport('/reports/policy-analysis', { document_id: documentId }, 'policy-analysis.pdf')
}

export function downloadComparisonReport(documentIds) {
  return requestReport('/reports/comparison', { document_ids: documentIds }, 'policy-comparison.pdf')
}
