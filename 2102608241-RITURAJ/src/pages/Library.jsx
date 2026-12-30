import {
  AlertCircle,
  BookOpen,
  FileText,
  FileUp,
  Link2,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import AddDocumentModal from '../components/AddDocumentModal'
import DocumentCard from '../components/DocumentCard'
import DocumentDetailModal from '../components/DocumentDetailModal'
import { useDocuments } from '../hooks/useDocuments'

export default function Library() {
  const {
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
  } = useDocuments()

  const [searchQuery, setSearchQuery] = useState('')
  const [addModalTab, setAddModalTab] = useState(null)
  const [selectedDocId, setSelectedDocId] = useState(null)

  const selectedDoc = useMemo(
    () => documents.find((doc) => doc.id === selectedDocId) || null,
    [documents, selectedDocId],
  )

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return documents
    return documents.filter((doc) => doc.title?.toLowerCase().includes(q))
  }, [documents, searchQuery])

  return (
    <section className="space-y-6">
      {/* Header & Quick Add Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Library</h1>
            <p className="text-sm text-slate-400">
              {documents.length} {documents.length === 1 ? 'item' : 'items'} in your
              knowledge base
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddModalTab('note')}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-400 transition-colors"
          >
            <FileText className="h-4 w-4" />
            <span>Add Note</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalTab('link')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <Link2 className="h-4 w-4 text-sky-400" />
            <span>Add Link</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalTab('pdf')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <FileUp className="h-4 w-4 text-amber-400" />
            <span>Upload PDF</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search documents by title…"
          aria-label="Search documents by title"
          className="w-full rounded-xl border border-slate-800 bg-slate-900/80 pl-10 pr-9 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Content States */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 py-16 gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          <p className="text-sm text-slate-400">Loading your library…</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 py-12 px-6 text-center gap-3">
          <AlertCircle className="h-6 w-6 text-rose-400" />
          <p className="text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={fetchDocuments}
            className="rounded-xl border border-rose-500/30 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            Try again
          </button>
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 py-16 px-6 text-center gap-3">
          <BookOpen className="h-8 w-8 text-slate-600" />
          {searchQuery.trim() ? (
            <>
              <p className="text-sm font-medium text-slate-300">
                No documents match &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Clear search
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-slate-300">
                Your library is empty
              </p>
              <p className="text-xs text-slate-500 max-w-sm">
                Start building your personal knowledge base by adding a note, saving a
                link, or uploading a PDF.
              </p>
              <button
                type="button"
                onClick={() => setAddModalTab('note')}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400"
              >
                <Plus className="h-4 w-4" />
                <span>Add your first item</span>
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onSelect={(item) => setSelectedDocId(item.id)}
            />
          ))}
        </div>
      )}

      {/* Modals */}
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
