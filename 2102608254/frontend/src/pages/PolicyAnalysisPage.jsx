import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listDocuments } from '../services/documents.js'
import { analyzePolicy, getPolicyAnalysis } from '../services/policyAnalysis.js'

function PageReferences({ pages }) {
  if (!pages?.length) return null
  return <span className="text-[11px] text-slate-400">Source pages: {pages.join(', ')}</span>
}

function DetailList({ title, items, nameField }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {items.length ? (
        <ul className="mt-3 divide-y divide-slate-100">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="py-3 first:pt-0 last:pb-0">
              <p className="text-sm font-medium text-slate-800">{item[nameField] || 'Policy detail'}</p>
              {item.duration && <p className="mt-1 text-xs font-medium text-blue-700">Duration: {item.duration}</p>}
              {item.limit && <p className="mt-1 text-xs font-medium text-blue-700">Limit: {item.limit}</p>}
              {item.details && <p className="mt-1 text-sm leading-6 text-slate-600">{item.details}</p>}
              <div className="mt-1.5"><PageReferences pages={item.source_pages} /></div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">No details were specified in the extracted policy text.</p>}
    </section>
  )
}

function HospitalisationDetail({ title, value }) {
  if (!value) return null
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-2 text-sm font-medium text-slate-700">
        {value.status === 'specified' ? (value.duration || 'Coverage specified') : 'Not specified in the extracted text'}
      </p>
      {value.details && <p className="mt-1 text-sm leading-6 text-slate-600">{value.details}</p>}
      <div className="mt-1.5"><PageReferences pages={value.source_pages} /></div>
    </section>
  )
}

function AnalysisResult({ record }) {
  const result = record?.analysis_json
  if (!result) return null
  return (
    <div className="mt-6 space-y-4">
      <section className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Policy overview</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-950">{result.policy_name || 'Policy name not stated'}</h3>
          </div>
          {record.created_at && <p className="text-xs text-slate-500">Analyzed {new Date(record.created_at).toLocaleString()}</p>}
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs font-medium text-slate-500">Policy type</dt><dd className="mt-1 text-sm text-slate-800">{result.policy_type || 'Not stated'}</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">Sum insured</dt><dd className="mt-1 text-sm text-slate-800">{result.sum_insured || 'Not stated'}</dd></div>
        </dl>
      </section>

      <DetailList title="Coverage benefits" items={result.coverage_benefits || []} nameField="name" />
      <DetailList title="Waiting periods" items={result.waiting_periods || []} nameField="type" />
      <DetailList title="Exclusions" items={result.exclusions || []} nameField="item" />
      <DetailList title="Limitations and sub-limits" items={result.limitations_and_sub_limits || []} nameField="item" />
      <DetailList title="Important conditions" items={result.important_conditions || []} nameField="condition" />

      <div className="grid gap-4 sm:grid-cols-2">
        <HospitalisationDetail title="Pre-hospitalisation coverage" value={result.pre_hospitalisation_coverage} />
        <HospitalisationDetail title="Post-hospitalisation coverage" value={result.post_hospitalisation_coverage} />
      </div>
      <p className="text-xs leading-5 text-slate-500">AI extraction can miss or misread policy terms. Confirm important decisions against the original policy wording.</p>
    </div>
  )
}

export default function PolicyAnalysisPage({ onUploadClick, initialDocumentId = '', onDiagnosticUpdate = () => {} }) {
  const [documents, setDocuments] = useState([])
  const [selectedId, setSelectedId] = useState(initialDocumentId)
  const [loadingDocuments, setLoadingDocuments] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisState, setAnalysisState] = useState({ documentId: '', record: null })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const diagnosticUpdateRef = useRef(onDiagnosticUpdate)

  useEffect(() => { diagnosticUpdateRef.current = onDiagnosticUpdate }, [onDiagnosticUpdate])

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => {
        if (!active) return
        const availableDocuments = Array.isArray(result.documents) ? result.documents : []
        setDocuments(availableDocuments)
        if (initialDocumentId) {
          const selectedExists = availableDocuments.some((document) => document.id === initialDocumentId)
          diagnosticUpdateRef.current({ idInLoadedDocumentList: selectedExists ? 'Yes' : 'No' })
          setSelectedId(initialDocumentId)
          if (!selectedExists) {
            const message = 'The selected History document is not present in the loaded document list.'
            setError(message)
            diagnosticUpdateRef.current({
              analysisRequestStarted: false,
              requestPath: 'Not started: selected ID was not in the loaded document list',
              apiErrorCode: 'selected_document_not_in_list',
              apiErrorMessage: message,
            })
          }
          return
        }
        setSelectedId((current) => availableDocuments.some((document) => document.id === current) ? current : availableDocuments[0]?.id || '')
      })
      .catch((reason) => {
        if (!active) return
        setError(reason.message)
        if (initialDocumentId) {
          diagnosticUpdateRef.current({
            idInLoadedDocumentList: 'Could not load',
            analysisRequestStarted: false,
            requestPath: 'Not started: document list request failed',
            apiErrorCode: reason.code || 'document_list_error',
            apiErrorMessage: reason.message,
          })
        }
      })
      .finally(() => { if (active) setLoadingDocuments(false) })
    return () => { active = false }
  }, [initialDocumentId])

  useEffect(() => {
    // History can pass an initial selection before this user's document list
    // has loaded. Only request analysis for an ID confirmed by that list.
    if (loadingDocuments || !selectedId || !documents.some((document) => document.id === selectedId)) {
      return undefined
    }
    console.info('[policy-atlas] analysis_selection_validated', { documentId: selectedId, ownedDocumentMatch: true })
    let active = true
    diagnosticUpdateRef.current({ idInLoadedDocumentList: 'Yes' })
    getPolicyAnalysis(selectedId, (diagnostic) => { if (active) diagnosticUpdateRef.current(diagnostic) })
      .then((result) => { if (active) setAnalysisState({ documentId: selectedId, record: result.analysis }) })
      .catch((reason) => { if (active) { setAnalysisState({ documentId: selectedId, record: null }); setError(reason.message) } })
    return () => { active = false }
  }, [selectedId, documents, loadingDocuments])

  const selectedDocument = useMemo(() => documents.find((document) => document.id === selectedId), [documents, selectedId])
  const canAnalyze = selectedDocument && ['extracted', 'partial'].includes(selectedDocument.extraction_status) && selectedDocument.pages_with_text > 0
  const loadingAnalysis = Boolean(selectedId && analysisState.documentId !== selectedId)
  const analysis = analysisState.documentId === selectedId ? analysisState.record : null

  function handleDocumentChange(event) {
    setError('')
    setNotice('')
    setSelectedId(event.target.value)
  }

  async function handleAnalyze() {
    if (!selectedId || analyzing || !canAnalyze) return
    setAnalyzing(true)
    setError('')
    setNotice('')
    try {
      const result = await analyzePolicy(selectedId)
      setAnalysisState({ documentId: selectedId, record: result.analysis })
      setNotice('Policy analysis completed and saved to your account.')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Policy insights</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Policy Analysis</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Extract key benefits, limits, waiting periods, exclusions, and conditions from your policy text.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40 sm:p-6">
        {loadingDocuments ? (
          <p role="status" className="py-5 text-sm text-slate-500">Loading your documents…</p>
        ) : documents.length === 0 ? (
          <div className="py-3">
            <h3 className="text-sm font-semibold text-slate-900">No policy PDFs available</h3>
            <p className="mt-1 text-sm text-slate-500">Upload a text-based policy PDF before starting an analysis.</p>
            <button type="button" onClick={onUploadClick} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              <Icon name="upload" className="h-4 w-4" />Upload a policy
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <label className="block min-w-0 flex-1">
              <span className="mb-2 block text-xs font-medium text-slate-700">Policy document</span>
              <select value={selectedId} onChange={handleDocumentChange} disabled={analyzing} className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
              </select>
              {selectedDocument && <span className="mt-1.5 block text-xs text-slate-500">{selectedDocument.pages_with_text} page(s) with extracted text · {selectedDocument.extraction_status}</span>}
            </label>
            <button type="button" onClick={handleAnalyze} disabled={!canAnalyze || analyzing || loadingAnalysis} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              {analyzing ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Analyzing…</> : <><Icon name="sparkles" className="h-4 w-4" />Analyze policy</>}
            </button>
          </div>
        )}
        {selectedDocument && !canAnalyze && <p className="mt-3 text-xs leading-5 text-amber-800">This document has no usable extracted text. Scanned PDFs need OCR, which is not enabled.</p>}
        {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-800">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{notice}</p>}
      </section>

      {loadingAnalysis && <p role="status" className="mt-5 text-sm text-slate-500">Checking for a saved analysis…</p>}
      {!loadingAnalysis && analysis && <AnalysisResult record={analysis} />}
      {!loadingAnalysis && selectedDocument && !analysis && !error && canAnalyze && <p className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-5 text-sm text-slate-500">No saved analysis for this document yet. Select Analyze policy to create one.</p>}
    </div>
  )
}
