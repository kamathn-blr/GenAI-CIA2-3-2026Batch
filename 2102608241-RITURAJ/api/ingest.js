import {
  authenticateRequest,
  formatProviderError,
  getProviderErrorStatus,
  getServerClients,
  isValidUuid,
} from './_auth.js'

const MAX_HTML_BYTES = 2 * 1024 * 1024 // 2 MB
const MAX_PDF_BYTES = 20 * 1024 * 1024 // 20 MB
const MAX_TEXT_CHARS = 120_000
const CHUNK_SIZE = 800
const CHUNK_OVERLAP = 150
const EMBED_BATCH_SIZE = 20
const UPSTREAM_ATTEMPTS = 3
const MAX_RETRY_DELAY_MS = 4_000

function retryAfterMs(value) {
  if (!value) return 0
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? 0 : Math.max(0, date - Date.now())
}

function isRateLimited(error) {
  return error?.status === 429 || error?.statusCode === 429 || /\b429\b|rate limit/i.test(error?.message || '')
}

async function withRetry(operation) {
  let lastError
  for (let attempt = 0; attempt < UPSTREAM_ATTEMPTS; attempt += 1) {
    try {
      return await operation()
    } catch (error) {
      lastError = error
      if (!isRateLimited(error) || attempt === UPSTREAM_ATTEMPTS - 1) throw error
      const delay = Math.min(
        retryAfterMs(error.retryAfter) || 500 * 2 ** attempt,
        MAX_RETRY_DELAY_MS,
      )
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  throw lastError
}

class UpstreamRateLimitError extends Error {
  constructor(message, retryAfter) {
    super(message)
    this.name = 'UpstreamRateLimitError'
    this.status = 429
    this.retryAfter = retryAfter
  }
}

function htmlToReadableText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function extractTextForDocument(doc, supabaseAdmin) {
  if (doc.type === 'note') {
    return (doc.content || '').trim()
  }

  if (doc.type === 'link') {
    if (!doc.source_url) {
      throw new Error('Link document is missing source_url.')
    }
    const response = await withRetry(async () => {
      const result = await fetch(doc.source_url, {
        signal: AbortSignal.timeout(15_000),
        headers: {
          // Some academic sites rate-limit generic server-side clients. These
          // headers also let us correctly negotiate direct PDF links.
          'User-Agent': 'Mozilla/5.0 (compatible; KnowSphereAI/1.0; +https://knowsphere.ai)',
          Accept: 'text/html, text/plain, application/xhtml+xml, application/pdf;q=0.9, */*;q=0.1',
        },
      })
      if (result.status === 429) {
        throw new UpstreamRateLimitError(
          'The linked site is temporarily rate limiting requests. Please retry in a moment.',
          result.headers.get('retry-after'),
        )
      }
      if (result.status >= 500 && result.status <= 599) {
        const error = new Error(`Failed to fetch URL (HTTP ${result.status}).`)
        error.status = result.status
        throw error
      }
      if (!result.ok) {
        throw new Error(`Failed to fetch URL (HTTP ${result.status}).`)
      }
      return result
    })

    const contentType = response.headers.get('content-type') || ''
    const isPdf = contentType.includes('application/pdf') || /.pdf(?:$|[?#])/i.test(doc.source_url)
    const maxBytes = isPdf ? MAX_PDF_BYTES : MAX_HTML_BYTES
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > maxBytes) {
      throw new Error(`Linked ${isPdf ? 'PDF' : 'page'} exceeds the ${isPdf ? '20 MB' : '2 MB'} size limit.`)
    }

    if (isPdf) {
      const { extractText } = await import('unpdf')
      const data = new Uint8Array(await response.arrayBuffer())
      const parsed = await extractText(data, { mergePages: true })
      return (Array.isArray(parsed?.text) ? parsed.text.join(' ') : parsed?.text || '')
        .replace(/\s+/g, ' ')
        .trim()
    }

    const rawHtml = (await response.text()).slice(0, MAX_HTML_BYTES)
    return htmlToReadableText(rawHtml)
  }

  if (doc.type === 'pdf') {
    if (!doc.file_path) {
      throw new Error('PDF document is missing file_path.')
    }
    const { data: blob, error: downloadError } = await supabaseAdmin.storage
      .from('documents')
      .download(doc.file_path)

    if (downloadError || !blob) {
      throw new Error(downloadError?.message || 'Failed to download PDF from storage.')
    }
    if (blob.size > MAX_PDF_BYTES) {
      throw new Error('PDF exceeds the 20 MB processing limit.')
    }

    const { extractText } = await import('unpdf')
    const data = new Uint8Array(await blob.arrayBuffer())
    const parsed = await extractText(data, { mergePages: true })
    const rawText = Array.isArray(parsed?.text)
      ? parsed.text.join(' ')
      : parsed?.text || ''
    return rawText
      .replace(/©\s*Copyright[^.\n]*\.?(?:\s*All rights reserved\.?)?/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  throw new Error(`Unsupported document type: ${doc.type}`)
}

function chunkText(text, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const normalized = text.slice(0, MAX_TEXT_CHARS).trim()
  if (!normalized) return []
  if (normalized.length <= chunkSize) return [normalized]

  const chunks = []
  let start = 0

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length)

    if (end < normalized.length) {
      const breakPoint = normalized.lastIndexOf(' ', end)
      if (breakPoint > start + Math.floor(chunkSize * 0.5)) {
        end = breakPoint
      }
    }

    const slice = normalized.slice(start, end).trim()
    if (slice) chunks.push(slice)

    if (end >= normalized.length) break
    let nextStart = Math.max(end - overlap, start + 1)
    const nextSpace = normalized.indexOf(' ', nextStart)
    if (nextSpace !== -1 && nextSpace < end) {
      nextStart = nextSpace + 1
    }
    start = nextStart
  }

  return chunks
}

async function generateEmbeddings(ai, chunks) {
  const embeddings = []

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBED_BATCH_SIZE)
    const response = await withRetry(() => ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: batch,
      config: { outputDimensionality: 768 },
    }))

    const batchVectors = (response.embeddings || []).map((item) => item.values)
    if (batchVectors.length !== batch.length) {
      throw new Error('Embedding count mismatch from Gemini API.')
    }
    embeddings.push(...batchVectors)
  }

  return embeddings
}

async function generateSummaryAndTags(ai, title, text) {
  const excerpt = text.slice(0, 12_000)
  const prompt = [
    'Analyze the following document and return valid JSON with two keys:',
    '- "summary": a concise 2-3 sentence summary of the key points.',
    '- "tags": an array of 3 to 5 short, lowercase topic tags (1-2 words each).',
    '',
    `Title: ${title}`,
    'Content:',
    excerpt,
  ].join('\n')

  const response = await withRetry(() => ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  }))

  try {
    const parsed = JSON.parse(response.text || '{}')
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : ''
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .map((t) => String(t).trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 5)
      : []
    return { summary, tags }
  } catch {
    return { summary: '', tags: [] }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  let supabaseAdmin
  let ai
  try {
    ;({ supabaseAdmin, ai } = getServerClients())
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }

  const { user, error: authError } = await authenticateRequest(req, supabaseAdmin)
  if (authError || !user) {
    return res.status(401).json({ error: authError || 'Unauthorized' })
  }

  const documentId = req.body?.documentId
  if (!isValidUuid(documentId)) {
    return res.status(400).json({ error: 'A valid documentId (UUID) is required.' })
  }

  const { data: doc, error: docError } = await supabaseAdmin
    .from('documents')
    .select('*')
    .eq('id', documentId)
    .eq('user_id', user.id)
    .single()

  if (docError || !doc) {
    return res.status(404).json({ error: 'Document not found.' })
  }

  try {
    const rawText = await extractTextForDocument(doc, supabaseAdmin)
    if (!rawText) {
      throw new Error('No readable text could be extracted from this document.')
    }

    const chunks = chunkText(rawText)
    if (chunks.length === 0) {
      throw new Error('Document produced no indexable text chunks.')
    }

    const [embeddings, { summary, tags: generatedTags }] = await Promise.all([
      generateEmbeddings(ai, chunks),
      generateSummaryAndTags(ai, doc.title, rawText),
    ])

    const { error: deleteChunksError } = await supabaseAdmin
      .from('chunks')
      .delete()
      .eq('document_id', doc.id)
      .eq('user_id', user.id)

    if (deleteChunksError) throw deleteChunksError

    const chunkRows = chunks.map((content, idx) => ({
      document_id: doc.id,
      user_id: user.id,
      content,
      embedding: embeddings[idx],
    }))

    for (let i = 0; i < chunkRows.length; i += 50) {
      const { error: insertChunksError } = await supabaseAdmin
        .from('chunks')
        .insert(chunkRows.slice(i, i + 50))
      if (insertChunksError) throw insertChunksError
    }

    const existingTags = Array.isArray(doc.tags) ? doc.tags : []
    const mergedTags = Array.from(new Set([...existingTags, ...generatedTags])).slice(0, 8)

    const { data: updatedDoc, error: updateError } = await supabaseAdmin
      .from('documents')
      .update({
        summary: summary || doc.summary,
        tags: mergedTags,
        status: 'ready',
      })
      .eq('id', doc.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (updateError) throw updateError

    return res.status(200).json({
      document: updatedDoc,
      chunksCount: chunkRows.length,
    })
  } catch (err) {
    console.error(`[ingest] Failed for document ${doc.id}:`, err)
    await supabaseAdmin
      .from('documents')
      .update({ status: 'failed' })
      .eq('id', doc.id)
      .eq('user_id', user.id)

    const statusCode = getProviderErrorStatus(err) || (Number(err.status) >= 400 && Number(err.status) < 600 ? Number(err.status) : 500)
    if (statusCode === 429 && err.retryAfter) {
      res.setHeader('Retry-After', String(err.retryAfter))
    }
    return res.status(statusCode).json({
      error: formatProviderError(err, 'Failed to ingest document.'),
    })
  }
}
