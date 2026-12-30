import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  FileText,
  FileUp,
  LayoutDashboard,
  Link2,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  User,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AddDocumentModal from '../components/AddDocumentModal'
import RichText from '../components/RichText'
import DocumentDetailModal from '../components/DocumentDetailModal'
import { useAuth } from '../hooks/useAuth'
import { useChat } from '../hooks/useChat'
import { useDocuments } from '../hooks/useDocuments'
import { DOC_STATUS_META, DOC_TYPE_META, formatDocDate } from '../lib/documentMeta'

export default function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const {
    documents,
    loading: docsLoading,
    submitting,
    deletingId,
    addNote,
    addLink,
    uploadPdf,
    deleteDocument,
    getPdfUrl,
    ingestDocument,
    updateDocumentInState,
  } = useDocuments()
  const { messages, loadingHistory: chatsLoading } = useChat()

  const [quickSearch, setQuickSearch] = useState('')
  const [addModalTab, setAddModalTab] = useState(null)
  const [selectedDocId, setSelectedDocId] = useState(null)

  const displayName =
    user?.user_metadata?.full_name?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'there'

  const counts = useMemo(() => {
    const result = { note: 0, link: 0, pdf: 0 }
    for (const doc of documents) {
      if (doc.type in result) result[doc.type] += 1
    }
    return result
  }, [documents])

  const recentDocs = useMemo(() => documents.slice(0, 5), [documents])
  const recentChats = useMemo(() => [...messages].reverse().slice(0, 5), [messages])

  const selectedDoc = useMemo(
    () => documents.find((doc) => doc.id === selectedDocId) || null,
    [documents, selectedDocId],
  )

  function handleQuickSearch(e) {
    e.preventDefault()
    const q = quickSearch.trim()
    if (!q) return
    navigate(`/search?q=${encodeURIComponent(q)}`)
  }

  const statCards = [
    {
      label: 'Notes',
      count: counts.note,
      icon: FileText,
      iconClass: 'bg-indigo-500/15 text-indigo-400',
    },
    {
      label: 'Links',
      count: counts.link,
      icon: Link2,
      iconClass: 'bg-sky-500/15 text-sky-400',
    },
    {
      label: 'PDFs',
      count: counts.pdf,
      icon: FileUp,
      iconClass: 'bg-amber-500/15 text-amber-400',
    },
  ]

  return (
    <section className="space-y-8">
      {/* Header & Quick Search */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              Welcome back, {displayName}
            </h1>
            <p className="text-sm text-slate-400">
              Your personal knowledge overview and quick actions.
            </p>
          </div>
        </div>

        <form onSubmit={handleQuickSearch} className="flex gap-2 w-full lg:max-w-sm">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Quick semantic search…"
              aria-label="Quick search"
              className="w-full rounded-xl border border-slate-800 bg-slate-900/90 pl-10 pr-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!quickSearch.trim()}
            className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Go
          </button>
        </form>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setAddModalTab('note')}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 transition-colors"
        >
          <FileText className="h-4 w-4" />
          <span>Add note</span>
        </button>
        <button
          type="button"
          onClick={() => setAddModalTab('pdf')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <FileUp className="h-4 w-4 text-amber-400" />
          <span>Upload PDF</span>
        </button>
        <button
          type="button"
          onClick={() => setAddModalTab('link')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <Link2 className="h-4 w-4 text-sky-400" />
          <span>Add link</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/chat')}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <span>Ask AI</span>
        </button>
      </div>

      {/* Counts by Type */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {docsLoading
          ? [0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 animate-pulse space-y-3"
              >
                <div className="h-9 w-9 rounded-xl bg-slate-800" />
                <div className="h-7 w-14 rounded bg-slate-800" />
                <div className="h-3.5 w-20 rounded bg-slate-800" />
              </div>
            ))
          : statCards.map(({ label, count, icon: Icon, iconClass }) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex items-center justify-between"
              >
                <div>
                  <p className="text-xs font-medium text-slate-400">{label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
                    {count}
                  </p>
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            ))}
      </div>

      {/* Recent Documents & Recent Chats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Documents */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-slate-200">Recent documents</h2>
            </div>
            <Link
              to="/library"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {docsLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : recentDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 px-4 text-center space-y-2">
              <p className="text-sm text-slate-300">No documents yet</p>
              <p className="text-xs text-slate-500">
                Add a note or upload a PDF to start building your knowledge base.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentDocs.map((doc) => {
                const meta = DOC_TYPE_META[doc.type] || DOC_TYPE_META.note
                const statusMeta = DOC_STATUS_META[doc.status] || DOC_STATUS_META.pending
                const Icon = meta.icon

                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/80 px-3.5 py-3 text-left hover:border-indigo-500/40 hover:bg-slate-900 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-100 truncate">
                          {doc.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDocDate(doc.created_at)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.spin && <Loader2 className="h-3 w-3 animate-spin" />}
                      {statusMeta.label}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent Chats */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-slate-200">Recent chats</h2>
            </div>
            <Link
              to="/chat"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
            >
              <span>Open chat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {chatsLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : recentChats.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 px-4 text-center space-y-2">
              <p className="text-sm text-slate-300">No chat messages yet</p>
              <p className="text-xs text-slate-500">
                Ask KnowSphere AI a question grounded in your saved documents.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentChats.map((msg) => {
                const isUser = msg.role === 'user'
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => navigate('/chat')}
                    className="w-full flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/80 px-3.5 py-3 text-left hover:border-indigo-500/40 hover:bg-slate-900 transition-colors"
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isUser
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-indigo-500/15 text-indigo-400'
                      }`}
                    >
                      {isUser ? (
                        <User className="h-4 w-4" />
                      ) : (
                        <BrainCircuit className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-400">
                          {isUser ? 'You' : 'KnowSphere AI'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {formatDocDate(msg.created_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-200 line-clamp-1">
                        <RichText>{msg.content}</RichText>
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {addModalTab && (
        <AddDocumentModal
          initialTab={addModalTab}
          submitting={submitting}
          onClose={() => setAddModalTab(null)}
          onAddNote={addNote}
          onAddLink={addLink}
          onUploadPdf={uploadPdf}
        />
      )}

      {selectedDoc && (
        <DocumentDetailModal
          document={selectedDoc}
          deleting={deletingId === selectedDoc.id}
          onClose={() => setSelectedDocId(null)}
          onDelete={deleteDocument}
          onGetPdfUrl={getPdfUrl}
          onRetryIngest={ingestDocument}
          onDocumentUpdated={updateDocumentInState}
          onSelectDocument={(doc) => setSelectedDocId(doc.id)}
        />
      )}
    </section>
  )
}
