import { useEffect, useState } from 'react'
import { listDocuments } from '../services/documents.js'
import { downloadComparisonReport, downloadPolicyAnalysisReport } from '../services/reports.js'

export default function ReportsPage() {
  const [documents, setDocuments] = useState([])
  const [mode, setMode] = useState('analysis')
  const [documentId, setDocumentId] = useState('')
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  const [loadingDocuments, setLoadingDocuments] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => {
        if (!active) return
        const available = result.documents || []
        setDocuments(available)
        setDocumentId(available[0]?.id || '')
        setLeftId(available[0]?.id || '')
        setRightId(available[1]?.id || '')
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoadingDocuments(false) })
    return () => { active = false }
  }, [])

  function clearFeedback() {
    setError('')
    setSuccess('')
  }

  async function handleDownload(event) {
    event.preventDefault()
    clearFeedback()
    if (mode === 'analysis' && !documentId) {
      setError('Select a policy document for the report.')
      return
    }
    if (mode === 'comparison' && (!leftId || !rightId)) {
      setError('Select two policy documents for the comparison report.')
      return
    }
    if (mode === 'comparison' && leftId === rightId) {
      setError('Choose two different policy documents.')
      return
    }

    setDownloading(true)
    try {
      if (mode === 'analysis') await downloadPolicyAnalysisReport(documentId)
      else await downloadComparisonReport([leftId, rightId])
      setSuccess('Your PDF report was generated and downloaded.')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Export</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">PDF Reports</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Download a formatted report from a saved policy analysis or comparison. Reports are generated when requested and are not stored on the server.</p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{error}</p>}
      {success && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{success}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40 sm:p-6">
        {loadingDocuments ? (
          <p role="status" className="py-4 text-sm text-slate-500">Loading your saved policies…</p>
        ) : documents.length === 0 ? (
          <div className="py-4">
            <h3 className="text-sm font-semibold text-slate-900">No uploaded policies yet</h3>
            <p className="mt-1 text-sm text-slate-500">Upload and analyze a policy before generating a report.</p>
          </div>
        ) : (
          <form onSubmit={handleDownload}>
            <fieldset className="border-0 p-0">
              <legend className="mb-3 text-sm font-semibold text-slate-900">Report type</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${mode === 'analysis' ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <input type="radio" name="report-type" value="analysis" checked={mode === 'analysis'} onChange={() => { setMode('analysis'); clearFeedback() }} className="mt-0.5 accent-blue-600" />
                  <span><span className="block text-sm font-semibold text-slate-900">Policy analysis</span><span className="mt-1 block text-xs leading-5 text-slate-500">Benefits, waiting periods, exclusions, limits, conditions, and source pages.</span></span>
                </label>
                <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${mode === 'comparison' ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <input type="radio" name="report-type" value="comparison" checked={mode === 'comparison'} onChange={() => { setMode('comparison'); clearFeedback() }} className="mt-0.5 accent-blue-600" />
                  <span><span className="block text-sm font-semibold text-slate-900">Policy comparison</span><span className="mt-1 block text-xs leading-5 text-slate-500">Side-by-side saved analysis details, differences, and source pages.</span></span>
                </label>
              </div>
            </fieldset>

            {mode === 'analysis' ? (
              <label className="mt-5 block max-w-xl">
                <span className="mb-2 block text-xs font-medium text-slate-700">Policy document</span>
                <select value={documentId} onChange={(event) => { setDocumentId(event.target.value); clearFeedback() }} disabled={downloading} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
                </select>
              </label>
            ) : (
              documents.length < 2 ? (
                <p role="status" className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">Upload a second policy and analyze both policies before creating a comparison report.</p>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-xs font-medium text-slate-700">Policy A</span>
                    <select value={leftId} onChange={(event) => { setLeftId(event.target.value); clearFeedback() }} disabled={downloading} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                      {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-xs font-medium text-slate-700">Policy B</span>
                    <select value={rightId} onChange={(event) => { setRightId(event.target.value); clearFeedback() }} disabled={downloading} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                      {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
                    </select>
                  </label>
                </div>
              )
            )}

            <button type="submit" disabled={downloading || (mode === 'comparison' && documents.length < 2)} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
              {downloading ? 'Generating PDF…' : 'Generate and download PDF'}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
