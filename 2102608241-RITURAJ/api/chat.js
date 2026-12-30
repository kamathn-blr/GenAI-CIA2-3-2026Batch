import {
  authenticateRequest,
  formatProviderError,
  getProviderErrorStatus,
  getServerClients,
  isValidUuid,
} from './_auth.js'

const MATCH_COUNT = 12
const PURE_SEMANTIC_THRESHOLD = 0.8
const KEYWORD_SEMANTIC_THRESHOLD = 0.68
const MAX_HISTORY_MESSAGES = 8
const MAX_QUESTION_CHARS = 4000
const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_REQUESTS = 20

const rateLimitStore = new Map()

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'what', 'with',
])

function extractQueryTerms(query) {
  return Array.from(new Set(
    query
      .toLowerCase()
      .split(/[^a-z0-9_+#.-]+/i)
      .map((word) => word.trim())
      .filter((word) => word.length >= 2 && !STOP_WORDS.has(word)),
  ))
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function termForms(term) {
  if (term.endsWith('y') && term.length > 2) {
    return [term, `${term.slice(0, -1)}ies`]
  }
  if (term.endsWith('s')) return [term]
  return [term, `${term}s`]
}

function countMatchedTerms(text, terms) {
  return terms.reduce((count, term) => {
    const pattern = termForms(term).map(escapeRegExp).join('|')
    return new RegExp(`\\b(?:${pattern})\\b`, 'i').test(text || '')
      ? count + 1
      : count
  }, 0)
}

function scoreChunk(chunk, doc, terms) {
  const searchableText = [
    chunk.content || '',
    doc.title || '',
    doc.summary || '',
    ...(Array.isArray(doc.tags) ? doc.tags : []),
  ].join(' ')
  const matchedTerms = countMatchedTerms(searchableText, terms)
  const keywordCoverage = terms.length > 0 ? matchedTerms / terms.length : 0
  // An exact keyword match is strong evidence even when the embedding rank is
  // low. This is important when the same chunk already exists in the vector
  // top-N results and therefore was not marked as `keywordMatch` during merge.
  const exactKeywordMatch = terms.length > 0 && matchedTerms === terms.length
  const semanticScore = exactKeywordMatch
    ? KEYWORD_SEMANTIC_THRESHOLD
    : Number(chunk.similarity) || 0
  const hasKeywordSupport = exactKeywordMatch || (
    terms.length === 1
      ? matchedTerms === 1 && semanticScore >= KEYWORD_SEMANTIC_THRESHOLD
      : terms.length > 1 && keywordCoverage >= 0.5 && semanticScore >= KEYWORD_SEMANTIC_THRESHOLD
  )
  const isRelevant = hasKeywordSupport || (
    matchedTerms === 0 && semanticScore >= PURE_SEMANTIC_THRESHOLD
  )

  return {
    isRelevant,
    score: Math.min(
      0.99,
      semanticScore + keywordCoverage * 0.12 + (keywordCoverage === 1 ? 0.05 : 0),
    ),
  }
}

function checkRateLimit(userId) {
  const now = Date.now()
  const windowStart = now - RATE_LIMIT_WINDOW_MS
  const timestamps = (rateLimitStore.get(userId) || []).filter(
    (ts) => ts > windowStart,
  )

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0]
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000),
    )
    rateLimitStore.set(userId, timestamps)
    return { allowed: false, retryAfterSec }
  }

  timestamps.push(now)
  rateLimitStore.set(userId, timestamps)
  return { allowed: true, retryAfterSec: 0 }
}

const SYSTEM_INSTRUCTION = [
  'You are KnowSphere AI, a personal knowledge assistant.',
  'Answer the user ONLY using the provided context from their personal knowledge base.',
  'If relevant context is provided, answer from it even when it does not give a formal definition; summarize what the notes actually say and clearly mention when a formal definition is not present.',
  'Only state that the answer is not in the saved knowledge base when the provided context is empty or genuinely unrelated to the question.',
  'Do not mention internal labels such as Source 1, Source 2, or source numbers. Refer to the document title when a source name is useful.',
  'Do not invent facts or rely on outside knowledge.',
  'Be concise, clear, and helpful. When referencing information, mention the relevant source title when helpful.',
].join(' ')

async function generateGroqAnswer(apiKey, prompt) {
  if (!apiKey) return null

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
    }),
  })

  if (!response.ok) {
    const errorBody = await response.text()
    const error = new Error(`Groq request failed (${response.status}): ${errorBody}`)
    error.statusCode = response.status
    throw error
  }

  const data = await response.json()
  return data.choices?.[0]?.message?.content?.trim() || null
}

function generateConversationTitle(question) {
  const words = question
    .replace(/[.!?]+$/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
  return words.join(' ') || 'New chat'
}

export async function handleChatTurn({
  supabaseAdmin,
  ai,
  groqApiKey,
  userId,
  question,
  conversationId,
}) {
  let conversation

  if (conversationId) {
    const { data: existingConv, error: convError } = await supabaseAdmin
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .single()

    if (convError || !existingConv) {
      const err = new Error('Conversation not found.')
      err.statusCode = 404
      throw err
    }
    conversation = existingConv
  } else {
    const { data: newConv, error: createError } = await supabaseAdmin
      .from('conversations')
      .insert({
        user_id: userId,
        title: 'New chat',
      })
      .select()
      .single()

    if (createError || !newConv) {
      throw createError || new Error('Failed to create conversation.')
    }
    conversation = newConv
  }

  // Load only the last 8 messages of this conversation
  const { data: lastMessagesDesc, error: historyError } = await supabaseAdmin
    .from('chat_messages')
    .select('role, content, created_at')
    .eq('conversation_id', conversation.id)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(MAX_HISTORY_MESSAGES)

  if (historyError) throw historyError

  const recentHistory = [...(lastMessagesDesc || [])].reverse()
  const isFirstExchange = recentHistory.length === 0

  const embedResponse = await ai.models.embedContent({
    model: 'gemini-embedding-001',
    contents: [question],
    config: { outputDimensionality: 768 },
  })

  const queryEmbedding = embedResponse.embeddings?.[0]?.values
  if (!queryEmbedding) {
    throw new Error('Failed to generate embedding for the question.')
  }

  const queryTerms = extractQueryTerms(question)
  const safeTerms = queryTerms
    .map((term) => term.replace(/[,()%_\\]/g, '').trim())
    .filter((term) => term.length >= 2)
    .slice(0, 5)

  // Vector and exact-match retrieval are independent once the embedding exists.
  const [vectorResult, keywordResult] = await Promise.all([
    supabaseAdmin.rpc('match_chunks', {
      query_embedding: queryEmbedding,
      match_count: MATCH_COUNT,
      p_user_id: userId,
    }),
    safeTerms.length > 0
      ? supabaseAdmin
          .from('chunks')
          .select('document_id, content')
          .eq('user_id', userId)
          .or(safeTerms.map((term) => `content.ilike.%${term}%`).join(','))
          .limit(40)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (vectorResult.error) throw vectorResult.error
  if (keywordResult.error) throw keywordResult.error

  let chunks = vectorResult.data || []
  const existing = new Set(chunks.map((chunk) => `${chunk.document_id}:${chunk.content}`))
  chunks = [
    ...chunks,
    ...(keywordResult.data || [])
      .filter((chunk) => !existing.has(`${chunk.document_id}:${chunk.content}`))
      .map((chunk) => ({ ...chunk, similarity: 0, keywordMatch: true })),
  ]

  const docIds = Array.from(new Set(chunks.map((c) => c.document_id)))

  let docsById = new Map()
  if (docIds.length > 0) {
    const { data: docs, error: docsError } = await supabaseAdmin
      .from('documents')
      .select('id, title, type, summary, tags')
      .eq('user_id', userId)
      .in('id', docIds)

    if (docsError) throw docsError
    docsById = new Map((docs || []).map((d) => [d.id, d]))
  }

  const relevantChunks = chunks
    .map((chunk) => {
      const doc = docsById.get(chunk.document_id)
      if (!doc) return null
      const relevance = scoreChunk(chunk, doc, queryTerms)
      return relevance.isRelevant ? { ...chunk, relevanceScore: relevance.score } : null
    })
    .filter(Boolean)

  const chunksByDocument = new Map()
  for (const chunk of relevantChunks) {
    const group = chunksByDocument.get(chunk.document_id) || []
    group.push(chunk)
    chunksByDocument.set(chunk.document_id, group)
  }

  const contextBlocks = Array.from(chunksByDocument.entries()).map(([documentId, docChunks]) => {
    const doc = docsById.get(documentId)
    const summary = doc.summary ? `\nDocument summary: ${doc.summary}` : ''
    return `[Document: "${doc.title}" (${doc.type})]${summary}\n${docChunks
      .map((chunk) => chunk.content)
      .join('\n\n')}`
  })

  const sourceMap = new Map()
  for (const chunk of relevantChunks) {
    const doc = docsById.get(chunk.document_id)
    if (!doc) continue
    const existing = sourceMap.get(doc.id)
    if (!existing || chunk.relevanceScore > existing.similarity) {
      sourceMap.set(doc.id, {
        id: doc.id,
        title: doc.title,
        type: doc.type,
        similarity: Number(chunk.relevanceScore.toFixed(4)),
      })
    }
  }

  const sources = Array.from(sourceMap.values()).sort(
    (a, b) => b.similarity - a.similarity,
  )

  const historyText =
    recentHistory.length > 0
      ? recentHistory
          .map(
            (m) =>
              `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content.trim()}`,
          )
          .join('\n')
      : 'None'

  const contextText =
    contextBlocks.length > 0
      ? contextBlocks.join('\n\n---\n\n')
      : 'No matching documents were found in the user knowledge base.'

  const prompt = [
    '### Context from Knowledge Base',
    contextText,
    '',
    '### Recent Chat History',
    historyText,
    '',
    '### Current Question',
    question,
  ].join('\n')

  let answer
  if (groqApiKey) {
    try {
      answer = await generateGroqAnswer(groqApiKey, prompt)
    } catch (groqError) {
      console.warn('[chat] Groq failed; falling back to Gemini:', groqError.message)
    }
  }

  if (!answer) {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    })
    answer = response.text?.trim()
  }

  answer ||= "I couldn't find an answer to that in your saved knowledge base."

  const answerClaimsNoContext = /(?:not in your saved knowledge base|does not contain information to answer)/i.test(answer)
  const finalSources = contextBlocks.length > 0 && !answerClaimsNoContext ? sources : []

  const [userResult, assistantResult] = await Promise.all([
    supabaseAdmin
      .from('chat_messages')
      .insert({
        conversation_id: conversation.id,
        user_id: userId,
        role: 'user',
        content: question,
        sources: [],
      })
      .select()
      .single(),
    supabaseAdmin
      .from('chat_messages')
      .insert({
        conversation_id: conversation.id,
        user_id: userId,
        role: 'assistant',
        content: answer,
        sources: finalSources,
      })
      .select()
      .single(),
  ])

  if (userResult.error) throw userResult.error
  if (assistantResult.error) throw assistantResult.error

  const userMessage = userResult.data
  const assistantMessage = assistantResult.data

  let nextTitle = conversation.title
  if (isFirstExchange && conversation.title === 'New chat') {
    nextTitle = generateConversationTitle(question)
  }

  const { data: updatedConversation, error: updateConvError } = await supabaseAdmin
    .from('conversations')
    .update({
      title: nextTitle,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conversation.id)
    .eq('user_id', userId)
    .select()
    .single()

  if (updateConvError) throw updateConvError

  return {
    conversationId: conversation.id,
    conversation: updatedConversation,
    title: nextTitle,
    answer,
    sources: finalSources,
    userMessage,
    assistantMessage,
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  let supabaseAdmin
  let ai
  let groqApiKey
  try {
    ;({ supabaseAdmin, ai, groqApiKey } = getServerClients())
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }

  const { user, error: authError } = await authenticateRequest(req, supabaseAdmin)
  if (authError || !user) {
    return res.status(401).json({ error: authError || 'Unauthorized' })
  }

  const rateLimit = checkRateLimit(user.id)
  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.retryAfterSec))
    return res.status(429).json({
      error: `Rate limit exceeded. Please wait ${rateLimit.retryAfterSec}s before sending another message.`,
    })
  }

  const rawQuestion = req.body?.question ?? req.body?.message ?? ''
  const question = typeof rawQuestion === 'string' ? rawQuestion.trim() : ''
  if (!question) {
    return res.status(400).json({ error: 'Question is required.' })
  }
  if (question.length > MAX_QUESTION_CHARS) {
    return res.status(400).json({
      error: `Question must be ${MAX_QUESTION_CHARS} characters or fewer.`,
    })
  }

  const conversationId = req.body?.conversationId
  if (conversationId !== undefined && conversationId !== null && !isValidUuid(conversationId)) {
    return res.status(400).json({ error: 'A valid conversationId (UUID) is required.' })
  }

  try {
    const result = await handleChatTurn({
      supabaseAdmin,
      ai,
      groqApiKey,
      userId: user.id,
      question,
      conversationId: conversationId || null,
    })

    return res.status(200).json(result)
  } catch (err) {
    console.error('[chat] Failed:', err)
    const statusCode = getProviderErrorStatus(err) || err.statusCode || 500
    return res.status(statusCode).json({
      error: formatProviderError(err, 'Failed to generate chat response.'),
    })
  }
}
