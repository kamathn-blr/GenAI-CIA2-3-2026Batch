import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useToast } from './useToast'

function parseTags(rawTags) {
  if (Array.isArray(rawTags)) return rawTags
  if (!rawTags || typeof rawTags !== 'string') return []
  return rawTags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function useDocuments({ autoFetch = true } = {}) {
  const { user, session } = useAuth()
  const toast = useToast()
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(autoFetch)
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState(null)

  const fetchDocuments = useCallback(async () => {
    if (!supabase || !user) {
      setDocuments([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchError } = await supabase
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError
      setDocuments(data || [])
    } catch (err) {
      setError(err.message || 'Failed to load documents.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!autoFetch || !supabase || !user) return

    let active = true
    supabase
      .from('documents')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) {
          setError(fetchError.message || 'Failed to load documents.')
        } else {
          setError(null)
          setDocuments(data || [])
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load documents.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [autoFetch, user])

  const ingestDocument = useCallback(
    async (doc) => {
      const accessToken = session?.access_token
      if (!accessToken || !doc?.id) return

      setDocuments((prev) =>
        prev.map((item) =>
          item.id === doc.id ? { ...item, status: 'pending' } : item,
        ),
      )

      try {
        const res = await fetch('/api/ingest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ documentId: doc.id }),
        })

        const payload = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to process document.')
        }

        if (payload.document) {
          setDocuments((prev) =>
            prev.map((item) => (item.id === doc.id ? payload.document : item)),
          )
        }
        toast.success(`"${doc.title}" is ready.`)
        return payload.document || null
      } catch (err) {
        setDocuments((prev) =>
          prev.map((item) =>
            item.id === doc.id ? { ...item, status: 'failed' } : item,
          ),
        )
        toast.error(err.message || `Failed to process "${doc.title}".`)
        return null
      }
    },
    [session?.access_token, toast],
  )

  async function insertDocument(payload) {
    if (!supabase || !user) {
      throw new Error('You must be signed in to add documents.')
    }

    setSubmitting(true)
    try {
      const { data, error: insertError } = await supabase
        .from('documents')
        .insert({
          user_id: user.id,
          status: 'pending',
          ...payload,
          tags: parseTags(payload.tags),
        })
        .select()
        .single()

      if (insertError) throw insertError
      setDocuments((prev) => [data, ...prev])
      void ingestDocument(data)
      return data
    } finally {
      setSubmitting(false)
    }
  }

  async function addNote({ title, content, tags }) {
    return insertDocument({
      title: title.trim(),
      type: 'note',
      content: content.trim(),
      tags,
    })
  }

  async function addLink({ title, sourceUrl, tags }) {
    return insertDocument({
      title: title.trim(),
      type: 'link',
      source_url: sourceUrl.trim(),
      tags,
    })
  }

  async function uploadPdf({ title, file, tags }) {
    if (!supabase || !user) {
      throw new Error('You must be signed in to upload PDFs.')
    }
    if (!file) {
      throw new Error('Please select a PDF file.')
    }

    setSubmitting(true)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const filePath = `${user.id}/${Date.now()}-${safeName}`

    try {
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file, {
          contentType: 'application/pdf',
          upsert: false,
        })

      if (uploadError) throw uploadError

      const { data, error: insertError } = await supabase
        .from('documents')
        .insert({
          user_id: user.id,
          title: title.trim() || file.name.replace(/\.pdf$/i, ''),
          type: 'pdf',
          file_path: filePath,
          tags: parseTags(tags),
          status: 'pending',
        })
        .select()
        .single()

      if (insertError) {
        await supabase.storage.from('documents').remove([filePath])
        throw insertError
      }

      setDocuments((prev) => [data, ...prev])
      void ingestDocument(data)
      return data
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteDocument(doc) {
    if (!supabase || !user) {
      throw new Error('You must be signed in to delete documents.')
    }

    setDeletingId(doc.id)
    try {
      const { error: deleteError } = await supabase
        .from('documents')
        .delete()
        .eq('id', doc.id)

      if (deleteError) throw deleteError

      if (doc.type === 'pdf' && doc.file_path) {
        await supabase.storage.from('documents').remove([doc.file_path])
      }

      setDocuments((prev) => prev.filter((item) => item.id !== doc.id))
    } finally {
      setDeletingId(null)
    }
  }

  const getPdfUrl = useCallback(async (filePath) => {
    if (!supabase || !filePath) {
      throw new Error('PDF file path is missing.')
    }

    const { data, error: urlError } = await supabase.storage
      .from('documents')
      .createSignedUrl(filePath, 300)

    if (urlError) throw urlError
    return data.signedUrl
  }, [])

  const updateDocumentInState = useCallback((updatedDoc) => {
    if (!updatedDoc?.id) return
    setDocuments((prev) =>
      prev.map((item) => (item.id === updatedDoc.id ? updatedDoc : item)),
    )
  }, [])

  return {
    documents,
    loading,
    submitting,
    deletingId,
    error,
    fetchDocuments,
    addNote,
    addLink,
    uploadPdf,
    deleteDocument,
    getPdfUrl,
    ingestDocument,
    updateDocumentInState,
  }
}
