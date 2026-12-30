import {
  authenticateRequest,
  formatProviderError,
  getProviderErrorStatus,
  getServerClients,
  isValidUuid,
} from './_auth.js'

async function getDocumentText(supabaseAdmin, doc, userId) {
  if (doc.type === 'note' && doc.content?.trim()) {
    return doc.content.trim()
  }

  const { data: chunks, error } = await supabaseAdmin
    .from('chunks')
    .select('content')
    .eq('document_id', doc.id)
    .eq('user_id', userId)
    .limit(30)

  if (error) throw error
  const joined = (chunks || []).map((c) => c.content).join('\n\n').trim()
  return joined || doc.summary || doc.title || ''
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

  const rawAction = req.body?.action
  if (rawAction !== undefined && rawAction !== 'summarize' && rawAction !== 'tags') {
    return res.status(400).json({ error: 'action must be "summarize" or "tags".' })
  }
  const action = rawAction === 'tags' ? 'tags' : 'summarize'

  const rawLength = req.body?.length
  if (rawLength !== undefined && rawLength !== 'short' && rawLength !== 'detailed') {
    return res.status(400).json({ error: 'length must be "short" or "detailed".' })
  }
  const length = rawLength === 'detailed' ? 'detailed' : 'short'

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
    const text = await getDocumentText(supabaseAdmin, doc, user.id)
    if (!text) {
      return res.status(422).json({
        error: 'No readable content available for this document yet.',
      })
    }

    const excerpt = text.slice(0, 16_000)

    if (action === 'tags') {
      const prompt = [
        'Generate 3 to 5 concise, lowercase topic tags (1-2 words each) for the following document.',
        'Return valid JSON with a single key "tags" containing an array of strings.',
        '',
        `Title: ${doc.title}`,
        'Content:',
        excerpt,
      ].join('\n')

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      })

      const parsed = JSON.parse(response.text || '{}')
      const generatedTags = Array.isArray(parsed.tags)
        ? parsed.tags
            .map((t) => String(t).trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 5)
        : []

      const existingTags = Array.isArray(doc.tags) ? doc.tags : []
      const mergedTags = Array.from(
        new Set([...existingTags, ...generatedTags]),
      ).slice(0, 8)

      const { data: updatedDoc, error: updateError } = await supabaseAdmin
        .from('documents')
        .update({ tags: mergedTags })
        .eq('id', doc.id)
        .eq('user_id', user.id)
        .select()
        .single()

      if (updateError) throw updateError

      return res.status(200).json({
        document: updatedDoc,
        tags: mergedTags,
      })
    }

    const lengthInstruction =
      length === 'detailed'
        ? 'Write a detailed, well-structured summary (1 short overview paragraph followed by 3-5 concise bullet points covering the key takeaways).'
        : 'Write a crisp, 2-3 sentence summary capturing the core idea and key takeaways.'

    const prompt = [
      lengthInstruction,
      'Base the summary strictly on the provided document.',
      '',
      `Title: ${doc.title}`,
      'Content:',
      excerpt,
    ].join('\n')

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    })

    const summary = response.text?.trim()
    if (!summary) {
      throw new Error('Gemini returned an empty summary.')
    }

    const { data: updatedDoc, error: updateError } = await supabaseAdmin
      .from('documents')
      .update({ summary })
      .eq('id', doc.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (updateError) throw updateError

    return res.status(200).json({
      document: updatedDoc,
      summary,
    })
  } catch (err) {
    console.error(`[summarize] Failed for document ${doc.id}:`, err)
    const statusCode = getProviderErrorStatus(err) || 500
    return res.status(statusCode).json({
      error: formatProviderError(err, 'Failed to process request.'),
    })
  }
}
