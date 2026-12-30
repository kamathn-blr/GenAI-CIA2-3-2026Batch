import { FileText, FileUp, Link2, Loader2, Upload, X } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../hooks/useToast'

const TABS = [
  { id: 'note', label: 'Note', icon: FileText },
  { id: 'link', label: 'Link', icon: Link2 },
  { id: 'pdf', label: 'PDF', icon: FileUp },
]

export default function AddDocumentModal({
  initialTab = 'note',
  submitting,
  onClose,
  onAddNote,
  onAddLink,
  onUploadPdf,
}) {
  const toast = useToast()
  const [activeTab, setActiveTab] = useState(initialTab)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [file, setFile] = useState(null)
  const [tags, setTags] = useState('')

  function resetFields() {
    setTitle('')
    setContent('')
    setSourceUrl('')
    setFile(null)
    setTags('')
  }

  async function handleSubmit(e) {
    e.preventDefault()

    try {
      if (activeTab === 'note') {
        if (!title.trim() || !content.trim()) {
          toast.error('Please enter both a title and note content.')
          return
        }
        await onAddNote({ title, content, tags })
        toast.success('Note added to your library.')
      } else if (activeTab === 'link') {
        if (!title.trim() || !sourceUrl.trim()) {
          toast.error('Please enter both a title and URL.')
          return
        }
        try {
          const parsed = new URL(sourceUrl.trim())
          if (!['http:', 'https:'].includes(parsed.protocol)) {
            throw new Error('Invalid protocol')
          }
        } catch {
          toast.error('Please enter a valid http:// or https:// URL.')
          return
        }
        await onAddLink({ title, sourceUrl, tags })
        toast.success('Link saved to your library.')
      } else if (activeTab === 'pdf') {
        if (!file) {
          toast.error('Please select a PDF file to upload.')
          return
        }
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
          toast.error('Only PDF files are supported.')
          return
        }
        await onUploadPdf({ title, file, tags })
        toast.success('PDF uploaded to your library.')
      }

      resetFields()
      onClose()
    } catch (err) {
      toast.error(err.message || 'Failed to save document.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-doc-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 id="add-doc-title" className="text-lg font-semibold text-slate-100">
            Add to Library
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950 p-1 border border-slate-800">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
                  activeTab === id
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="doc-title"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Title {activeTab === 'pdf' && <span className="text-slate-500">(optional)</span>}
            </label>
            <input
              id="doc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                activeTab === 'pdf'
                  ? 'Defaults to PDF filename'
                  : 'Give this item a clear title'
              }
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {activeTab === 'note' && (
            <div>
              <label
                htmlFor="doc-content"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Note Content
              </label>
              <textarea
                id="doc-content"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write or paste your note here..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none resize-y"
              />
            </div>
          )}

          {activeTab === 'link' && (
            <div>
              <label
                htmlFor="doc-url"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                URL
              </label>
              <input
                id="doc-url"
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://example.com/article"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {activeTab === 'pdf' && (
            <div>
              <label
                htmlFor="doc-pdf"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                PDF File
              </label>
              <label
                htmlFor="doc-pdf"
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/70 px-4 py-6 text-center cursor-pointer hover:border-indigo-500/50 transition-colors"
              >
                <Upload className="h-6 w-6 text-indigo-400" />
                <span className="text-sm text-slate-200">
                  {file ? file.name : 'Click to choose a PDF file'}
                </span>
                <span className="text-xs text-slate-500">
                  {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Max size depends on bucket limits'}
                </span>
                <input
                  id="doc-pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          <div>
            <label
              htmlFor="doc-tags"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Tags <span className="text-slate-500">(comma-separated, optional)</span>
            </label>
            <input
              id="doc-tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="ai, research, productivity"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? 'Saving…' : 'Save'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
