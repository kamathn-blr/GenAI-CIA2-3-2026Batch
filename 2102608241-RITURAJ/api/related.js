import { authenticateRequest, getServerClients, isValidUuid } from './_auth.js'

const MAX_RELATED_DOCS = 5
// Related documents should be genuinely close; broad topic similarity (for
// example, two programming PDFs) is not enough to show a relationship.
const MIN_RELATED_SIMILARITY = 0.84

function parseEmbedding(raw) {
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : null
    } catch {
      return null
    }
  }
  return null
}

function averageAndNormalize(vectors) {
  if (vectors.length === 0) return null
  const dim = vectors[0].length
  const sum = new Array(dim).fill(0)

  for (const vec of vectors) {
    if (vec.length !== dim) continue
    for (let i = 0; i < dim; i += 1) {
      sum[i] += vec[i]
    }
  }

  let normSq = 0
  for (let i = 0; i < dim; i += 1) {
    sum[i] /= vectors.length
    normSq += sum[i] * sum[i]
  }

  const norm = Math.sqrt(normSq) || 1
  for (let i = 0; i < dim; i += 1) {
    sum[i] /= norm
  }
  return sum
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  let supabaseAdmin
  try {
    ;({ supabaseAdmin } = getServerClients())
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

  try {
    const { data: docChunks, error: chunksError } = await supabaseAdmin
      .from('chunks')
      .select('embedding')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .limit(10)

    if (chunksError) throw chunksError

    const vectors = (docChunks || [])
      .map((row) => parseEmbedding(row.embedding))
      .filter(Boolean)

    if (vectors.length === 0) {
      return res.status(200).json({ related: [] })
    }

    const centroid = averageAndNormalize(vectors)
    const { data: matched, error: rpcError } = await supabaseAdmin.rpc(
      'match_chunks',
      {
        query_embedding: centroid,
        match_count: 25,
        p_user_id: user.id,
      },
    )

    if (rpcError) throw rpcError

    const byDoc = new Map()
    for (const chunk of matched || []) {
      if (chunk.document_id === documentId) continue
      if (chunk.similarity < MIN_RELATED_SIMILARITY) continue
      const existing = byDoc.get(chunk.document_id)
      if (!existing || chunk.similarity > existing.similarity) {
        byDoc.set(chunk.document_id, {
          documentId: chunk.document_id,
          similarity: chunk.similarity,
        })
      }
    }

    const topRelated = Array.from(byDoc.values())
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, MAX_RELATED_DOCS)

    if (topRelated.length === 0) {
      return res.status(200).json({ related: [] })
    }

    const docIds = topRelated.map((item) => item.documentId)
    const { data: docs, error: docsError } = await supabaseAdmin
      .from('documents')
      .select('id, title, type, content, source_url, file_path, summary, tags, status, created_at')
      .eq('user_id', user.id)
      .in('id', docIds)

    if (docsError) throw docsError

    const docsById = new Map((docs || []).map((doc) => [doc.id, doc]))
    const related = topRelated
      .map((item) => {
        const document = docsById.get(item.documentId)
        if (!document) return null
        return { document, similarity: item.similarity }
      })
      .filter(Boolean)

    return res.status(200).json({ related })
  } catch (err) {
    console.error(`[related] Failed for document ${documentId}:`, err)
    return res.status(500).json({
      error: err.message || 'Failed to load related knowledge.',
    })
  }
}
