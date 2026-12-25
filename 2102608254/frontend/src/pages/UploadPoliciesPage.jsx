import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon.jsx'
import { deleteDocument, listDocuments, uploadDocument } from '../services/documents.js'

const statusLabels = {
  extracted: 'Text extracted',
  needs_ocr: 'OCR may be needed',
  encrypted: 'Password protected',
  empty: 'No pages',
  unreadable: 'Text unreadable',
  partial: 'Partially extracted',
}

const statusStyles = {
  extracted: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  needs_ocr: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  encrypted: 'bg-slate-100 text-slate-700 ring-slate-500/15',
  empty: 'bg-slate-100 text-slate-700 ring-slate-500/15',
  unreadable: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  partial: 'bg-orange-50 text-orange-800 ring-orange-600/20',
}

function formatBytes(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function DocumentStatus({ document }) {
  const label = statusLabels[document.extraction_status] || 'Status unavailable'
  const style = statusStyles[document.extraction_status] || 'bg-slate-100 text-slate-700 ring-slate-500/15'
  return (
    <div className="min-w-0">
      <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${style}`}>{label}</span>
      {document.extraction_message && <p className="mt-1.5 max-w-sm text-xs leading-5 text-slate-500">{document.extraction_message}</p>}
    </div>
  )
}

export default function UploadPoliciesPage() {
  const [documents, setDocuments] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [loadingList, setLoadingList] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [pageError, setPageError] = useState('')
  const [uploadMessage, setUploadMessage] = useState('')
  const [fileError, setFileError] = useState('')
  const inputRef = useRef(null)

  async function refreshDocuments() {
    const result = await listDocuments()
    setDocuments(result.documents)
  }

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => { if (active) setDocuments(result.documents) })
      .catch((error) => { if (active) setPageError(error.message) })
      .finally(() => { if (active) setLoadingList(false) })
    return () => { active = false }
  }, [])

  function chooseFile(file) {
    setFileError('')
    setUploadMessage('')
    if (!file) {
      setSelectedFile(null)
      return
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setSelectedFile(null)
      setFileError('Choose a file with a .pdf extension.')
      return
    }
    if (file.type && file.type !== 'application/pdf') {
      setSelectedFile(null)
      setFileError('The selected file is not identified as a PDF.')
      return
    }
    setSelectedFile(file)
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (!selectedFile || uploading) return
    setUploading(true)
    setFileError('')
    setUploadMessage('')
    setPageError('')
    try {
      const result = await uploadDocument(selectedFile)
      setUploadMessage(`${result.document.filename} uploaded. ${statusLabels[result.document.extraction_status] || result.document.extraction_status}.`)
      setSelectedFile(null)
      if (inputRef.current) inputRef.current.value = ''
      try {
        await refreshDocuments()
      } catch (error) {
        setPageError(`Upload completed, but the list could not refresh: ${error.message}`)
      }
    } catch (error) {
      setFileError(error.message)
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(document) {
    if (deletingId) return
    const shouldDelete = window.confirm(`Delete “${document.filename}” and its extracted text from your private account?`)
    if (!shouldDelete) return

    setDeletingId(document.id)
    setPageError('')
    setUploadMessage('')
    try {
      await deleteDocument(document.id)
      setDocuments((current) => current.filter((item) => item.id !== document.id))
    } catch (error) {
      setPageError(error.message)
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Documents</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Upload Policies</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Add a PDF to extract selectable text and keep page-level details in your private account.</p>
      </div>

      <section aria-labelledby="upload-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/40 sm:p-6">
        <div className="mb-4">
          <h3 id="upload-heading" className="text-sm font-semibold text-slate-900">Add a policy PDF</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">Files are sent to your authenticated Flask API. Maximum file size is enforced by the backend.</p>
        </div>
        <form onSubmit={handleUpload} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <label className="block min-w-0 flex-1">
            <span className="mb-2 block text-xs font-medium text-slate-700">PDF file</span>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(event) => chooseFile(event.target.files?.[0] || null)}
              disabled={uploading}
              className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm text-slate-600 file:mr-4 file:cursor-pointer file:border-0 file:border-r file:border-slate-200 file:bg-slate-50 file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
            <span className="mt-1.5 block text-[11px] text-slate-400">PDF only. The backend validates content, type, and size.</span>
          </label>
          <button type="submit" disabled={!selectedFile || uploading} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {uploading ? (
              <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Uploading…</>
            ) : (
              <><Icon name="upload" className="h-4 w-4" />Upload PDF</>
            )}
          </button>
        </form>
        {selectedFile && <p className="mt-3 text-xs text-slate-600">Selected: <span className="font-medium">{selectedFile.name}</span> · {formatBytes(selectedFile.size)}</p>}
        {fileError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-800">{fileError}</p>}
        {uploadMessage && <p role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-800">{uploadMessage}</p>}
      </section>

      <section aria-labelledby="documents-heading" className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h3 id="documents-heading" className="text-sm font-semibold text-slate-900">Uploaded documents</h3>
            <p className="mt-1 text-xs text-slate-500">{documents.length} {documents.length === 1 ? 'document' : 'documents'} in your private workspace</p>
          </div>
          <button type="button" onClick={() => { setLoadingList(true); setPageError(''); refreshDocuments().catch((error) => setPageError(error.message)).finally(() => setLoadingList(false)) }} disabled={loadingList} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14.8-4L4 9" /><path d="M4 4v5h5M4 13a8 8 0 0 0 14.8 4L20 15" /><path d="M20 20v-5h-5" /></svg>
            Refresh
          </button>
        </div>

        {pageError && <p role="alert" className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-800 sm:mx-6">{pageError}</p>}
        {loadingList ? (
          <div className="flex min-h-40 items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500" role="status"><span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />Loading documents…</div>
        ) : documents.length === 0 ? (
          <div className="flex min-h-44 flex-col items-center justify-center px-5 py-10 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500"><Icon name="file" className="h-5 w-5" /></div>
            <p className="text-sm font-medium text-slate-800">No uploaded documents</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">Select a PDF above to add the first document to your private workspace.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {documents.map((document) => (
              <li key={document.id} className="flex flex-col gap-4 px-5 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Icon name="file" className="h-5 w-5" /></div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900" title={document.filename}>{document.filename}</p>
                    <p className="mt-1 text-xs text-slate-500">{document.page_count === null ? 'Page count unavailable' : `${document.page_count} ${document.page_count === 1 ? 'page' : 'pages'}`} · {formatBytes(document.size_bytes)} · {new Date(document.uploaded_at).toLocaleString()}</p>
                    <div className="mt-2"><DocumentStatus document={document} /></div>
                  </div>
                </div>
                <button type="button" onClick={() => handleDelete(document)} disabled={Boolean(deletingId)} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 md:self-center">
                  {deletingId === document.id ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-300 border-t-rose-700" /> : <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" /></svg>}
                  {deletingId === document.id ? 'Deleting…' : 'Delete'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-4 text-xs leading-5 text-slate-500">Account access is verified by the Flask backend and enforced again by Supabase row-level security.</p>
    </div>
  )
}

