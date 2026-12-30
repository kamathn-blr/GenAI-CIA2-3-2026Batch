import {
  AlertCircle,
  Calendar,
  Loader2,
  Search as SearchIcon,
  Sparkles,
  Tag,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import DocumentDetailModal from '../components/DocumentDetailModal'
import HighlightedSnippet from '../components/HighlightedSnippet'
import { useDocuments } from '../hooks/useDocuments'
import { useSearch } from '../hooks/useSearch'
import { DOC_TYPE_META, formatDocDate } from '../lib/documentMeta'

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') || ''
  const [queryInput, setQueryInput] = useState(initialQuery)
  const [selectedDoc, setSelectedDoc] = useState(null)
  const autoSearchedRef = useRef(false)

  const {
    results,
    loading,
    error,
    hasSearched,
    lastQuery,
    search,
    clearSearch,
    removeDocumentFromResults,
  } = useSearch()

  const { deleteDocument, deletingId, getPdfUrl, ingestDocument } = useDocuments({
    autoFetch: false,
  })

  useEffect(() => {
    if (initialQuery.trim() && !autoSearchedRef.current) {
      autoSearchedRef.current = true
      search(initialQuery)
    }
  }, [initialQuery, search])

  function handleSubmit(e) {
    e.preventDefault()
    if (queryInput.trim()) {
      setSearchParams({ q: queryInput.trim() }, { replace: true })
    }
    search(queryInput)
  }

  function handleClear() {
    setQueryInput('')
    setSearchParams({}, { replace: true })
    clearSearch()
  }

  async function handleDeleteFromSearch(doc) {
    await deleteDocument(doc)
    removeDocumentFromResults(doc.id)
  }

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
          <SearchIcon className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Smart Search</h1>
          <p className="text-sm text-slate-400">
            Semantic vector search across all your notes, links, and PDFs.
          </p>
        </div>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search by meaning, topic, or question…"
            aria-label="Semantic search query"
            className="w-full rounded-xl border border-slate-800 bg-slate-900/80 pl-10 pr-9 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          {queryInput && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || !queryInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>{loading ? 'Searching…' : 'Search'}</span>
        </button>
      </form>

      {/* States & Results */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 py-16 gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          <p className="text-sm text-slate-400">Searching your knowledge base…</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 py-10 px-6 text-center gap-2">
          <AlertCircle className="h-6 w-6 text-rose-400" />
          <p className="text-sm text-rose-200">{error}</p>
        </div>
      ) : !hasSearched ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 py-16 px-6 text-center gap-2">
          <Sparkles className="h-7 w-7 text-indigo-400/70" />
          <p className="text-sm font-medium text-slate-300">
            Search your personal knowledge sphere
          </p>
          <p className="text-xs text-slate-500 max-w-md">
            Enter a concept, question, or phrase above to find the most relevant
            passages across your indexed documents.
          </p>
        </div>
      ) : results.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 py-16 px-6 text-center gap-2">
          <SearchIcon className="h-7 w-7 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">
            No matching documents found for &ldquo;{lastQuery}&rdquo;
          </p>
          <p className="text-xs text-slate-500">
            Try different keywords or make sure your documents have finished processing.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-medium text-slate-400">
            Found {results.length} {results.length === 1 ? 'document' : 'documents'} for
            &ldquo;{lastQuery}&rdquo;
          </p>

          <div className="space-y-3">
            {results.map(({ document, snippet, similarity }) => {
              const meta = DOC_TYPE_META[document.type] || DOC_TYPE_META.note
              const Icon = meta.icon
              const tags = Array.isArray(document.tags) ? document.tags : []
              const matchPercent = Math.max(
                0,
                Math.min(100, Math.round((similarity || 0) * 100)),
              )

              return (
                <button
                  key={document.id}
                  type="button"
                  onClick={() => setSelectedDoc(document)}
                  className="group w-full text-left rounded-2xl border border-slate-800 bg-slate-900/70 p-5 hover:border-indigo-500/40 hover:bg-slate-900 transition-all space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-semibold text-slate-100 group-hover:text-indigo-300 transition-colors truncate">
                          {document.title}
                        </h2>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            {formatDocDate(document.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        {matchPercent}% match
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>

                  <HighlightedSnippet text={snippet} query={lastQuery} />

                  {tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Tag className="h-3 w-3 text-slate-500 shrink-0" />
                      {tags.slice(0, 5).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {selectedDoc && (
        <DocumentDetailModal
          document={selectedDoc}
          deleting={deletingId === selectedDoc.id}
          onClose={() => setSelectedDoc(null)}
          onDelete={handleDeleteFromSearch}
          onGetPdfUrl={getPdfUrl}
          onRetryIngest={async (doc) => {
            const updated = await ingestDocument(doc)
            if (updated) setSelectedDoc(updated)
          }}
          onDocumentUpdated={setSelectedDoc}
          onSelectDocument={setSelectedDoc}
        />
      )}
    </section>
  )
}
