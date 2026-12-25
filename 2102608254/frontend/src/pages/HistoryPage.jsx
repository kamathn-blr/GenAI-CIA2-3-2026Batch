import { useEffect, useState } from 'react'
import { listHistory } from '../services/documents.js'

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString()
}

export default function HistoryPage({ onOpenDocument }) {
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listHistory()
      .then((result) => {
        if (!active) return
        const entries = result.history || []
        console.info('[policy-atlas] history_loaded', { count: entries.length })
        setHistory(entries)
      })
      .catch((reason) => { if (active) setError(reason.message || 'History could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Manage</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">History</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Your uploaded policy documents and their latest saved analysis.</p>
      </div>

      <section aria-labelledby="history-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <h3 id="history-heading" className="text-sm font-semibold text-slate-900">Documents and analysis</h3>
        </div>
        {loading ? (
          <p role="status" className="px-5 py-12 text-center text-sm text-slate-500">Loading your history…</p>
        ) : error ? (
          <p role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>
        ) : history.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <h3 className="text-base font-semibold text-slate-900">No history yet</h3>
            <p className="mt-2 text-sm text-slate-500">Uploaded policy documents and saved analyses will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {history.map((item) => (
              <li key={item.id} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-900">{item.filename || 'Policy document'}</h3>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs text-slate-500 sm:grid-cols-2">
                    <div><dt className="inline font-medium text-slate-600">Uploaded: </dt><dd className="inline">{formatDate(item.uploaded_at)}</dd></div>
                    <div><dt className="inline font-medium text-slate-600">Document status: </dt><dd className="inline">{item.extraction_status || 'Unavailable'}</dd></div>
                    <div><dt className="inline font-medium text-slate-600">Analysis: </dt><dd className="inline">{item.analysis_status === 'complete' ? 'Saved' : 'Not analyzed'}</dd></div>
                    {item.analysis?.created_at && <div><dt className="inline font-medium text-slate-600">Latest analysis: </dt><dd className="inline">{formatDate(item.analysis.created_at)}</dd></div>}
                  </dl>
                </div>
                <button type="button" onClick={() => { console.info('[policy-atlas] history_document_open', { documentId: item.id }); onOpenDocument(item.id) }} className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {item.analysis ? 'View saved analysis' : 'Open document'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
