import {
  Calendar,
  ExternalLink,
  FileDown,
  Loader2,
  Network,
  RefreshCw,
  Sparkles,
  Tag,
  Tags,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import RichText from './RichText'
import { DOC_STATUS_META, DOC_TYPE_META, formatDocDate } from '../lib/documentMeta'

export default function DocumentDetailModal({
  document,
  deleting,
  onClose,
  onDelete,
  onGetPdfUrl,
  onRetryIngest,
  onDocumentUpdated,
  onSelectDocument,
}) {
  const { session } = useAuth()
  const toast = useToast()

  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState(null)
  const [openingPdf, setOpeningPdf] = useState(false)
  const [pdfUrl, setPdfUrl] = useState('')
  const [summaryLength, setSummaryLength] = useState('short')
  const [summarizing, setSummarizing] = useState(false)
  const [generatingTags, setGeneratingTags] = useState(false)
  const [relatedState, setRelatedState] = useState({ docId: null, items: [] })
  const [loadingRelated, setLoadingRelated] = useState(false)

  const confirmDelete = confirmDeleteDocId === document?.id
  const relatedDocs =
    document?.status === 'ready' && relatedState.docId === document?.id
      ? relatedState.items
      : []

  useEffect(() => {
    const accessToken = session?.access_token
    if (!document?.id || !accessToken || document.status !== 'ready') {
      return
    }

    let active = true
    Promise.resolve().then(() => {
      if (active) setLoadingRelated(true)
    })

    fetch('/api/related', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ documentId: document.id }),
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return
        setRelatedState({
          docId: document.id,
          items: ok && Array.isArray(data.related) ? data.related : [],
        })
      })
      .catch(() => {
        if (active) setRelatedState({ docId: document.id, items: [] })
      })
      .finally(() => {
        if (active) setLoadingRelated(false)
      })

    return () => {
      active = false
    }
  }, [document?.id, document?.status, session?.access_token])

  useEffect(() => {
    if (document?.type !== 'pdf' || !document.file_path) return

    let active = true
    onGetPdfUrl(document.file_path)
      .then((url) => {
        if (active) setPdfUrl(url)
      })
      .catch(() => {
        // The button will retry and show the actionable error message.
      })

    return () => {
      active = false
    }
  }, [document?.id, document?.file_path, document?.type, onGetPdfUrl])

  if (!document) return null

  const meta = DOC_TYPE_META[document.type] || DOC_TYPE_META.note
  const statusMeta = DOC_STATUS_META[document.status] || DOC_STATUS_META.pending
  const Icon = meta.icon
  const tags = Array.isArray(document.tags) ? document.tags : []

  async function handleOpenPdf() {
    setOpeningPdf(true)
    try {
      const url = pdfUrl || (await onGetPdfUrl(document.file_path))
      setPdfUrl(url)
      window.location.assign(url)
    } catch (err) {
      toast.error(err.message || 'Failed to open PDF.')
    } finally {
      setOpeningPdf(false)
    }
  }

  async function handleDelete() {
    try {
      await onDelete(document)
      toast.success('Document deleted.')
      onClose()
    } catch (err) {
      toast.error(err.message || 'Failed to delete document.')
    }
  }

  async function handleSummarize() {
    const accessToken = session?.access_token
    if (!accessToken) {
      toast.error('You must be signed in.')
      return
    }

    setSummarizing(true)
    try {
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          documentId: document.id,
          action: 'summarize',
          length: summaryLength,
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to summarize document.')
      }
      if (payload.document) {
        onDocumentUpdated?.(payload.document)
      }
      toast.success(`Generated ${summaryLength} summary.`)
    } catch (err) {
      toast.error(err.message || 'Failed to summarize document.')
    } finally {
      setSummarizing(false)
    }
  }

  async function handleGenerateTags() {
    const accessToken = session?.access_token
    if (!accessToken) {
      toast.error('You must be signed in.')
      return
    }

    setGeneratingTags(true)
    try {
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          documentId: document.id,
          action: 'tags',
        }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to generate tags.')
      }
      if (payload.document) {
        onDocumentUpdated?.(payload.document)
      }
      toast.success('Tags updated.')
    } catch (err) {
      toast.error(err.message || 'Failed to generate tags.')
    } finally {
      setGeneratingTags(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-doc-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-6 py-5">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                >
                  {statusMeta.spin && <Loader2 className="h-3 w-3 animate-spin" />}
                  {statusMeta.label}
                </span>
                <span className="flex items-center gap-1 text-xs text-slate-400">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDocDate(document.created_at)}
                </span>
              </div>
              <h2
                id="detail-doc-title"
                className="mt-1.5 text-lg font-semibold text-slate-100 break-words"
              >
                {document.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-label="Close detail view"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* AI Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSummaryLength('short')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    summaryLength === 'short'
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Short
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryLength('detailed')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    summaryLength === 'detailed'
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Detailed
                </button>
              </div>

              <button
                type="button"
                onClick={handleSummarize}
                disabled={summarizing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-60 transition-colors"
              >
                {summarizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{summarizing ? 'Summarizing…' : 'Summarize'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerateTags}
              disabled={generatingTags}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              {generatingTags ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Tags className="h-3.5 w-3.5 text-indigo-400" />
              )}
              <span>{generatingTags ? 'Generating…' : 'Generate tags'}</span>
            </button>
          </div>

          {document.summary && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Summary</span>
              </div>
              <RichText
                as="p"
                className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap"
              >
                {document.summary}
              </RichText>
            </div>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-slate-500 mr-1" />
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {document.type === 'note' && (
            <RichText
              as="div"
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-sm text-slate-200 whitespace-pre-wrap leading-relaxed"
            >
              {document.content || 'No content.'}
            </RichText>
          )}

          {document.type === 'link' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
              <p className="text-xs font-medium text-slate-400">Saved URL</p>
              <a
                href={document.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-sky-400 hover:text-sky-300 break-all"
              >
                <span>{document.source_url}</span>
                <ExternalLink className="h-4 w-4 shrink-0" />
              </a>
            </div>
          )}

          {document.type === 'pdf' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-400">Stored PDF</p>
                <p className="mt-1 text-sm text-slate-200 truncate">
                  {document.file_path?.split('/').pop() || document.title}
                </p>
              </div>
              {pdfUrl ? (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 shrink-0 transition-colors"
                >
                  <FileDown className="h-4 w-4" />
                  <span>Open PDF</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenPdf}
                  disabled={openingPdf}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60 shrink-0 transition-colors"
                >
                  {openingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                  <span>{openingPdf ? 'Opening…' : 'Open PDF'}</span>
                </button>
              )}
            </div>
          )}

          {/* Related Knowledge Panel */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Network className="h-4 w-4 text-indigo-400" />
              <span>Related knowledge</span>
            </div>

            {document.status !== 'ready' ? (
              <p className="text-xs text-slate-500">
                Related documents will appear once this item finishes processing.
              </p>
            ) : loadingRelated ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                <span>Finding related documents…</span>
              </div>
            ) : relatedDocs.length === 0 ? (
              <p className="text-xs text-slate-500">
                No closely related documents found yet.
              </p>
            ) : (
              <div className="space-y-2">
                {relatedDocs.map(({ document: relDoc, similarity }) => {
                  const relMeta = DOC_TYPE_META[relDoc.type] || DOC_TYPE_META.note
                  const RelIcon = relMeta.icon
                  const matchPercent = Math.max(
                    0,
                    Math.min(100, Math.round((similarity || 0) * 100)),
                  )

                  return (
                    <button
                      key={relDoc.id}
                      type="button"
                      onClick={() => onSelectDocument?.(relDoc)}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5 text-left hover:border-indigo-500/40 hover:bg-slate-900 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${relMeta.iconClass}`}
                        >
                          <RelIcon className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-xs font-medium text-slate-200 truncate">
                          {relDoc.title}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                        {matchPercent}% match
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900/90">
          <div className="flex items-center gap-2">
            {confirmDelete ? (
              <>
                <span className="text-xs text-rose-300">Delete permanently?</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{deleting ? 'Deleting…' : 'Yes, delete'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDocId(null)}
                  disabled={deleting}
                  className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteDocId(document.id)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
            )}

            {(document.status === 'failed' || document.status === 'pending') &&
              onRetryIngest && (
                <button
                  type="button"
                  onClick={() => onRetryIngest(document)}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-sm font-medium text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>
                    {document.status === 'pending' ? 'Reprocess' : 'Retry'}
                  </span>
                </button>
              )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
