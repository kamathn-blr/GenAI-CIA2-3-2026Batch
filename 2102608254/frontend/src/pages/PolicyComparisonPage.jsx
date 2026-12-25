import { useEffect, useState } from 'react'
import { listDocuments } from '../services/documents.js'
import { comparePolicies } from '../services/policyComparison.js'
import { downloadComparisonReport } from '../services/reports.js'

const statusLabels = {
  same: 'Same in saved analyses',
  different: 'Different',
  missing_left: 'Not found in Policy A analysis',
  missing_right: 'Not found in Policy B analysis',
  missing_both: 'Not specified in either analysis',
}

function SourcePages({ pages }) {
  if (!pages?.length) return null
  return <p className="mt-2 text-xs text-slate-500">Source pages: {pages.join(', ')}</p>
}

function ComparisonCell({ cell, side }) {
  if (!cell) {
    return (
      <p className="text-sm leading-6 text-slate-500">
        No matching entry was found in this policy&apos;s saved analysis. This does not establish that the policy lacks the coverage or condition.
      </p>
    )
  }
  return (
    <div>
      <p className="whitespace-pre-line text-sm leading-6 text-slate-800">{cell.value || 'Not specified in saved analysis'}</p>
      <SourcePages pages={cell.source_pages} />
      <span className="sr-only"> for {side}</span>
    </div>
  )
}

function ComparisonResults({ comparison, onDownload, downloading }) {
  const { documents, sections } = comparison
  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p role="status" className="text-sm text-emerald-800">
          Comparison ready. Differences and missing analysis entries are highlighted below.
        </p>
        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {downloading ? 'Generating comparison PDF…' : 'Download Comparison PDF'}
        </button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="w-[22%] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Policy detail</th>
              <th scope="col" className="w-[39%] border-l border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">{documents.left.filename}</th>
              <th scope="col" className="w-[39%] border-l border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">{documents.right.filename}</th>
            </tr>
          </thead>
          {sections.map((section) => (
            <tbody key={section.title}>
              <tr className="border-t border-slate-200 bg-blue-50/70">
                <th colSpan="3" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-blue-800">{section.title}</th>
              </tr>
              {section.rows.map((row, index) => (
                <tr key={`${section.title}-${row.label}-${index}`} className={`border-t border-slate-100 align-top ${row.status === 'different' ? 'bg-amber-50/60' : row.status.startsWith('missing') ? 'bg-slate-50/70' : ''}`}>
                  <th scope="row" className="px-4 py-4 text-sm font-medium text-slate-800">
                    <span>{row.label}</span>
                    <span className={`mt-1.5 block w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold ${row.status === 'different' ? 'bg-amber-100 text-amber-800' : row.status.startsWith('missing') ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>
                      {statusLabels[row.status] || 'Compared'}
                    </span>
                  </th>
                  <td className="border-l border-slate-100 px-4 py-4"><ComparisonCell cell={row.left} side="Policy A" /></td>
                  <td className="border-l border-slate-100 px-4 py-4"><ComparisonCell cell={row.right} side="Policy B" /></td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <p className="text-xs leading-5 text-slate-500">
        “Not found” means no matching item was present in that saved analysis; it does not mean the policy excludes or does not provide coverage. Verify important differences against the original policy wording.
      </p>
    </div>
  )
}

export default function PolicyComparisonPage({ onUploadClick }) {
  const [documents, setDocuments] = useState([])
  const [leftId, setLeftId] = useState('')
  const [rightId, setRightId] = useState('')
  const [comparison, setComparison] = useState(null)
  const [loadingDocuments, setLoadingDocuments] = useState(true)
  const [comparing, setComparing] = useState(false)
  const [downloadingReport, setDownloadingReport] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => {
        if (!active) return
        const available = result.documents || []
        setDocuments(available)
        setLeftId(available[0]?.id || '')
        setRightId(available[1]?.id || '')
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoadingDocuments(false) })
    return () => { active = false }
  }, [])

  function changeSelection(setter) {
    return (event) => {
      setter(event.target.value)
      setComparison(null)
      setError('')
    }
  }

  async function handleCompare(event) {
    event.preventDefault()
    setError('')
    setComparison(null)
    if (!leftId || !rightId) {
      setError('Select two uploaded policies to compare.')
      return
    }
    if (leftId === rightId) {
      setError('Choose two different policy documents.')
      return
    }
    setComparing(true)
    try {
      setComparison(await comparePolicies([leftId, rightId]))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setComparing(false)
    }
  }

  async function handleDownloadComparison() {
    if (!comparison || downloadingReport) return
    setError('')
    setDownloadingReport(true)
    try {
      await downloadComparisonReport([leftId, rightId])
    } catch (reason) {
      setError(reason.message || 'The comparison PDF could not be downloaded. Try again.')
    } finally {
      setDownloadingReport(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Policy insights</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Coverage Comparison</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Compare saved analyses side by side, including benefits, waiting periods, exclusions, limits, and source pages.</p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40 sm:p-6">
        {loadingDocuments ? (
          <p role="status" className="py-5 text-sm text-slate-500">Loading your uploaded policies…</p>
        ) : documents.length < 2 ? (
          <div className="py-4">
            <h3 className="text-sm font-semibold text-slate-900">Two uploaded policies are required</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">Upload two policy PDFs, then analyze each one before comparing them.</p>
            <button type="button" onClick={onUploadClick} className="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Upload a policy</button>
          </div>
        ) : (
          <form onSubmit={handleCompare}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-xs font-medium text-slate-700">Policy A</span>
                <select value={leftId} onChange={changeSelection(setLeftId)} disabled={comparing} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-xs font-medium text-slate-700">Policy B</span>
                <select value={rightId} onChange={changeSelection(setRightId)} disabled={comparing} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
                </select>
              </label>
            </div>
            <button type="submit" disabled={comparing || documents.length < 2} className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
              {comparing ? 'Comparing saved analyses…' : 'Compare policies'}
            </button>
          </form>
        )}
      </section>

      {comparison && (
        <ComparisonResults
          comparison={comparison}
          onDownload={handleDownloadComparison}
          downloading={downloadingReport}
        />
      )}
    </div>
  )
}
