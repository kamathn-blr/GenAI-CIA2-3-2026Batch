const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

function accessToken() {
  return localStorage.getItem('insureai_access_token') || ''
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {})
  headers.set('Accept', 'application/json')
  const token = accessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try { message = (await response.json())?.error?.message || message } catch { /* non-JSON error */ }
    const error = new Error(message)
    error.status = response.status
    throw error
  }
  return response.json()
}

export const api = {
  getDashboardSummary: () => request('/api/v1/dashboard/summary'),
  getPolicies: () => request('/api/v1/policies'),
  uploadPolicy: async () => ({ status: 'not-connected' }),
  askPolicyQuestion: async () => ({ status: 'not-connected' }),
}
