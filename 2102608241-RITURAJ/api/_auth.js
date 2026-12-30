import { GoogleGenAI } from '@google/genai'
import { createClient } from '@supabase/supabase-js'

export function getServerClients() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const geminiApiKey = process.env.GEMINI_API_KEY
  const groqApiKey = process.env.GROQ_API_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase server environment variables.')
  }
  if (!geminiApiKey) {
    throw new Error('Missing GEMINI_API_KEY environment variable.')
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const ai = new GoogleGenAI({ apiKey: geminiApiKey })

  return { supabaseAdmin, ai, groqApiKey }
}

export async function authenticateRequest(req, supabaseAdmin) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return { user: null, error: 'Missing Authorization bearer token.' }
  }

  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token)

  if (error || !user) {
    return { user: null, error: 'Invalid or expired Supabase token.' }
  }

  return { user, error: null }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim())
}

function parseProviderError(error) {
  if (!error?.message || typeof error.message !== 'string') return null
  try {
    const parsed = JSON.parse(error.message)
    return parsed?.error || parsed
  } catch {
    return null
  }
}

export function getProviderErrorStatus(error) {
  const providerError = parseProviderError(error)
  const status = error?.status || error?.statusCode || providerError?.code
  const numericStatus = Number(status)
  return Number.isInteger(numericStatus) ? numericStatus : 0
}

export function formatProviderError(error, fallback = 'The AI service could not complete the request.') {
  const providerError = parseProviderError(error)
  const message = providerError?.message || error?.message
  const status = getProviderErrorStatus(error)

  if (status === 429 || /\b429\b|quota|rate limit|resource exhausted/i.test(message || '')) {
    return 'The AI service is temporarily rate-limited or out of quota. Check your provider API quota and key in Vercel, then try again.'
  }

  return message && !message.trim().startsWith('{') ? message : fallback
}
