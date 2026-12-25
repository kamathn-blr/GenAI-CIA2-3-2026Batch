import { useEffect, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { listDocuments } from '../services/documents.js'

export default function DashboardPage({ onUploadClick }) {
  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => {
        if (active) setDocuments(result.documents)
      })
      .catch((error) => {
        if (active) setLoadError(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const hasDocuments = documents.length > 0

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 flex flex-col gap-3 sm:mb-9 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Overview</p>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Your insurance workspace</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Review policy documents and their text extraction status.</p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
          <span className={`h-1.5 w-1.5 rounded-full ${hasDocuments ? 'bg-emerald-500' : 'bg-slate-300'}`} />
          {loading ? 'Loading documents' : `${documents.length} ${documents.length === 1 ? 'document' : 'documents'}`}
        </div>
      </div>

      <section aria-labelledby="policies-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
        <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-4 sm:px-6">
          <h3 id="policies-heading" className="text-sm font-semibold text-slate-900">Policies</h3>
          <p className="text-xs text-slate-500">Your uploaded insurance documents and their extraction status.</p>
        </div>
        {loadError ? (
          <div role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{loadError}</div>
        ) : hasDocuments ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center sm:py-16">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <Icon name="file" className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-semibold tracking-tight text-slate-900">Your documents are ready</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">{documents.length} document{documents.length === 1 ? ' is' : 's are'} stored in this local workspace. Open Upload Policies to review extraction details or remove a file.</p>
            <button type="button" onClick={onUploadClick} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              Manage documents
              <Icon name="upload" className="h-4 w-4" />
            </button>
          </div>
        ) : loading ? (
          <div className="flex min-h-[390px] items-center justify-center px-6 py-12 text-sm text-slate-500" role="status">Loading your document workspace…</div>
        ) : (
          <div className="flex min-h-[390px] flex-col items-center justify-center px-6 py-12 text-center sm:min-h-[430px]">
            <div className="relative mb-6 flex h-[76px] w-[76px] items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Icon name="file" className="h-9 w-9" />
              <span className="absolute -right-2 -bottom-2 flex h-8 w-8 items-center justify-center rounded-xl border-4 border-white bg-amber-50 text-amber-600">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 7v5M12 16h.01" /><circle cx="12" cy="12" r="9" /></svg>
              </span>
            </div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">No policy documents</p>
            <h3 className="text-xl font-semibold tracking-tight text-slate-900">Your policy overview starts here</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">There are no PDFs in this workspace yet. Upload a policy to begin extracting its text and page information.</p>
            <button type="button" onClick={onUploadClick} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              <Icon name="upload" className="h-4 w-4" />
              Upload a policy
            </button>
            <p className="mt-3 text-xs text-slate-400">Files remain in private local backend storage.</p>
          </div>
        )}
      </section>

      <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3.5 sm:px-5">
        <span className="mt-0.5 text-blue-600"><Icon name="sparkles" className="h-[18px] w-[18px]" /></span>
        <p className="text-xs leading-5 text-blue-900/75"><span className="font-semibold text-blue-900">Text extraction:</span> Scanned or image-only PDFs may need OCR. OCR is not enabled in this version.</p>
      </div>
    </div>
  )
}
