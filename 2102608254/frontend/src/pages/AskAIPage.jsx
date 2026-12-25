import { useEffect, useState } from 'react'
import { listDocuments } from '../services/documents.js'
import { askPolicyQuestion } from '../services/policyAssistant.js'

function PageReferences({ pages }) {
  if (!pages?.length) return null
  return <p className="mt-2 text-xs text-slate-500">Source pages: {pages.join(', ')}</p>
}

function Message({ message }) {
  const isUser = message.role === 'user'
  return (
    <li className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <article className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${isUser ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-800'}`}>
        <p className={`mb-1 text-[10px] font-semibold uppercase tracking-wide ${isUser ? 'text-blue-100' : 'text-slate-500'}`}>{isUser ? 'You' : 'Policy Atlas'}</p>
        <p className="whitespace-pre-line text-sm leading-6">{message.content}</p>
        {!isUser && <PageReferences pages={message.source_pages} />}
      </article>
    </li>
  )
}

export default function AskAIPage({ onUploadClick }) {
  const [documents, setDocuments] = useState([])
  const [documentId, setDocumentId] = useState('')
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [loadingDocuments, setLoadingDocuments] = useState(true)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listDocuments()
      .then((result) => {
        if (!active) return
        const available = result.documents || []
        setDocuments(available)
        setDocumentId(available[0]?.id || '')
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoadingDocuments(false) })
    return () => { active = false }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmed = question.trim()
    if (!documentId) {
      setError('Select an uploaded policy before asking a question.')
      return
    }
    if (!trimmed) {
      setError('Enter a question about the selected policy.')
      return
    }
    if (trimmed.length > 2000) {
      setError('Keep your question under 2,000 characters.')
      return
    }

    setError('')
    setAsking(true)
    try {
      const response = await askPolicyQuestion(documentId, trimmed, messages.slice(-8).map(({ role, content }) => ({ role, content })))
      setMessages((current) => [
        ...current,
        { role: 'user', content: trimmed },
        { role: 'assistant', content: response.answer, source_pages: response.source_pages },
      ])
      setQuestion('')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setAsking(false)
    }
  }

  function changeDocument(event) {
    setDocumentId(event.target.value)
    setMessages([])
    setError('')
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-7 sm:mb-9">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">Policy assistant</p>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Ask AI</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Ask questions about one of your uploaded policies. Answers use that document and its saved analysis, with source pages when available.</p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{error}</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
        <div className="border-b border-slate-200 bg-slate-50 p-4 sm:px-5">
          {loadingDocuments ? (
            <p role="status" className="text-sm text-slate-500">Loading your uploaded policies…</p>
          ) : documents.length === 0 ? (
            <div>
              <p className="text-sm font-semibold text-slate-900">No uploaded policies yet</p>
              <p className="mt-1 text-sm text-slate-500">Upload a policy PDF before asking questions.</p>
              <button type="button" onClick={onUploadClick} className="mt-3 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700">Upload a policy</button>
            </div>
          ) : (
            <label className="block max-w-xl">
              <span className="mb-2 block text-xs font-medium text-slate-700">Ask about policy</span>
              <select value={documentId} onChange={changeDocument} disabled={asking} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                {documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}
              </select>
            </label>
          )}
        </div>

        {documents.length > 0 && !loadingDocuments && (
          <>
            <div aria-live="polite" className="min-h-60 max-h-[55vh] overflow-y-auto bg-slate-50/70 p-4 sm:p-6">
              {messages.length === 0 ? (
                <div className="mx-auto flex min-h-48 max-w-lg flex-col items-center justify-center text-center">
                  <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700" aria-hidden="true">✦</div>
                  <h3 className="text-sm font-semibold text-slate-900">Ask a question about this policy</h3>
                  <p className="mt-1.5 text-sm leading-6 text-slate-500">The assistant will say when it can’t find the answer in the provided document. Missing details do not mean coverage is unavailable.</p>
                </div>
              ) : (
                <ol className="space-y-4">
                  {messages.map((message, index) => <Message key={`${message.role}-${index}`} message={message} />)}
                </ol>
              )}
              {asking && <p role="status" className="mt-4 text-sm text-slate-500">Reviewing the selected policy…</p>}
            </div>

            <form onSubmit={handleSubmit} className="border-t border-slate-200 p-3 sm:p-4">
              <label htmlFor="policy-question" className="sr-only">Your policy question</label>
              <div className="flex items-end gap-2">
                <textarea id="policy-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} rows={2} disabled={asking} placeholder="Ask about a waiting period, benefit, exclusion, or limit…" className="min-h-12 flex-1 resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-5 text-slate-800 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:bg-slate-50" />
                <button type="submit" disabled={asking || !documentId || !question.trim()} className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                  {asking ? 'Thinking…' : 'Ask'}
                </button>
              </div>
              <p className="mt-2 text-right text-[11px] text-slate-400">{question.length}/2,000</p>
            </form>
          </>
        )}
      </section>
      <p className="mt-3 text-xs leading-5 text-slate-500">AI responses can miss or misread policy wording. Check important answers against the original document.</p>
    </div>
  )
}
