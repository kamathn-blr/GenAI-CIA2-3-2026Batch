import {
  AlertCircle,
  BrainCircuit,
  Check,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import DocumentDetailModal from '../components/DocumentDetailModal'
import RichText from '../components/RichText'
import { useConversations } from '../hooks/useConversations'
import { useDocuments } from '../hooks/useDocuments'
import { useToast } from '../hooks/useToast'
import { DOC_TYPE_META } from '../lib/documentMeta'
import { supabase } from '../lib/supabase'

export default function Chat() {
  const {
    conversations,
    activeConversationId,
    messages,
    existingDocIds,
    loadingConversations,
    loadingMessages,
    sending,
    mutatingId,
    error,
    selectConversation,
    startNewChat,
    renameConversation,
    deleteConversation,
    sendMessage,
    markDocumentDeleted,
  } = useConversations()

  const { deleteDocument, deletingId, getPdfUrl, ingestDocument } = useDocuments({
    autoFetch: false,
  })
  const toast = useToast()

  const [input, setInput] = useState('')
  const [selectedDoc, setSelectedDoc] = useState(null)
  const [loadingSourceId, setLoadingSourceId] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const refocusInputRef = useRef(false)

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId],
  )

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  useEffect(() => {
    if (sending || !refocusInputRef.current) return
    refocusInputRef.current = false
    // The textarea is disabled while the request is in flight. Focus it only
    // after React re-enables it so the caret is restored reliably.
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [sending])

  async function handleSend(e) {
    e?.preventDefault()
    if (!input.trim() || sending) return
    const text = input
    setInput('')
    refocusInputRef.current = true
    const ok = await sendMessage(text)
    if (!ok) {
      setInput(text)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  async function handleOpenSource(source) {
    if (!supabase || !source?.id) return
    setLoadingSourceId(source.id)
    try {
      const { data, error: fetchError } = await supabase
        .from('documents')
        .select('*')
        .eq('id', source.id)
        .maybeSingle()

      if (fetchError) throw fetchError
      if (!data) {
        markDocumentDeleted(source.id)
        toast.info('This document has been deleted from your library.')
        return
      }
      setSelectedDoc(data)
    } catch (err) {
      toast.error(err.message || 'Failed to open source document.')
    } finally {
      setLoadingSourceId(null)
    }
  }

  function beginRename(conv, e) {
    e.stopPropagation()
    setConfirmDeleteId(null)
    setEditingId(conv.id)
    setEditingTitle(conv.title)
  }

  async function submitRename(convId, e) {
    e?.preventDefault()
    e?.stopPropagation()
    const ok = await renameConversation(convId, editingTitle)
    if (ok) {
      setEditingId(null)
      setEditingTitle('')
    }
  }

  async function confirmDelete(convId, e) {
    e.stopPropagation()
    const ok = await deleteConversation(convId)
    if (ok) {
      setConfirmDeleteId(null)
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            startNewChat()
            setDrawerOpen(false)
          }}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>New chat</span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          aria-label="Close chat history"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {loadingConversations ? (
          <div className="space-y-2 p-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 rounded-xl bg-slate-800/60 animate-pulse"
              />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-1">
            <MessageSquare className="h-6 w-6 text-slate-600 mx-auto" />
            <p className="text-xs font-medium text-slate-400">No saved chats yet</p>
            <p className="text-[11px] text-slate-500">
              Send a message to start your first conversation.
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId
            const isEditing = editingId === conv.id
            const isConfirmingDelete = confirmDeleteId === conv.id
            const isMutating = mutatingId === conv.id

            return (
              <div
                key={conv.id}
                className={`group rounded-xl border transition-colors ${
                  isActive
                    ? 'border-indigo-500/30 bg-indigo-500/15 text-indigo-100'
                    : 'border-transparent text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => submitRename(conv.id, e)}
                    className="flex items-center gap-1 p-1.5"
                  >
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      autoFocus
                      maxLength={80}
                      className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isMutating || !editingTitle.trim()}
                      className="rounded-lg p-1 text-emerald-400 hover:bg-slate-800 disabled:opacity-50"
                      aria-label="Save title"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
                      aria-label="Cancel rename"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : isConfirmingDelete ? (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs">
                    <span className="text-rose-300 truncate">Delete chat?</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => confirmDelete(conv.id, e)}
                        disabled={isMutating}
                        className="rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                      >
                        {isMutating ? '…' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setConfirmDeleteId(null)
                        }}
                        className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => {
                        selectConversation(conv.id)
                        setDrawerOpen(false)
                      }}
                      className="flex-1 min-w-0 text-left text-xs font-medium truncate"
                      title={conv.title}
                    >
                      {conv.title}
                    </button>

                    <div className="flex items-center gap-0.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={(e) => beginRename(conv, e)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                        aria-label={`Rename ${conv.title}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditingId(null)
                          setConfirmDeleteId(conv.id)
                        }}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        aria-label={`Delete ${conv.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )

  return (
    <section className="flex h-[calc(100vh-8rem)] md:h-[calc(100vh-4rem)] gap-4 relative">
      {/* Mobile Drawer Backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Conversations Sidebar (Desktop + Collapsible Mobile Drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 rounded-none border-r border-slate-800 bg-slate-900 lg:static lg:z-0 lg:w-64 lg:shrink-0 lg:rounded-2xl lg:border lg:bg-slate-900/60 transition-transform duration-200 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
              aria-label="Open chat history"
            >
              <History className="h-4 w-4" />
            </button>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight truncate">
                {activeConversation ? activeConversation.title : 'AI Chat'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 truncate">
                Grounded strictly in your saved knowledge base.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={startNewChat}
            className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
          {loadingMessages ? (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <p className="text-sm text-slate-400">Loading conversation…</p>
            </div>
          ) : messages.length === 0 && !sending ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4 gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                <BrainCircuit className="h-6 w-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-200">
                Ask your knowledge base anything
              </h2>
              <p className="text-sm text-slate-400 max-w-md">
                KnowSphere AI retrieves relevant passages from your notes, links, and
                PDFs and saves your conversations automatically.
              </p>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const isUser = msg.role === 'user'
                const sources = Array.isArray(msg.sources) ? msg.sources : []

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-3 ${
                      isUser ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 mt-0.5">
                        <BrainCircuit className="h-4 w-4" />
                      </div>
                    )}

                    <div className="max-w-[85%] sm:max-w-[75%] space-y-2.5">
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-indigo-500 text-white rounded-tr-sm'
                            : 'bg-slate-900 border border-slate-800 text-slate-100 rounded-tl-sm'
                        }`}
                      >
                        <RichText>{msg.content}</RichText>
                      </div>

                      {!isUser && sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-slate-500 mr-1">
                            Sources:
                          </span>
                          {sources.map((src) => {
                            const isDeleted = !existingDocIds.has(src.id)
                            const meta = DOC_TYPE_META[src.type] || DOC_TYPE_META.note
                            const Icon = meta.icon
                            const isLoadingSrc = loadingSourceId === src.id

                            if (isDeleted) {
                              return (
                                <span
                                  key={src.id}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-800/80 bg-slate-900/40 px-2.5 py-1 text-xs text-slate-500"
                                >
                                  <Icon className="h-3 w-3 text-slate-600" />
                                  <span className="max-w-[160px] truncate line-through">
                                    {src.title}
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    (deleted)
                                  </span>
                                </span>
                              )
                            }

                            return (
                              <button
                                key={src.id}
                                type="button"
                                onClick={() => handleOpenSource(src)}
                                disabled={isLoadingSrc}
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-500/40 hover:text-indigo-300 disabled:opacity-60 transition-colors"
                              >
                                {isLoadingSrc ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Icon className="h-3 w-3 text-indigo-400" />
                                )}
                                <span className="max-w-[180px] truncate">
                                  {src.title}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-300 mt-0.5">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                )
              })}

              {sending && (
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 mt-0.5">
                    <BrainCircuit className="h-4 w-4" />
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                    <span>Searching your knowledge &amp; thinking…</span>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Input Bar */}
        <form
          onSubmit={handleSend}
          className="pt-3 border-t border-slate-800/80 flex items-end gap-3 shrink-0"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about your saved notes, links, or PDFs…"
            aria-label="Chat message"
            disabled={sending}
            className="flex-1 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none resize-none max-h-36 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-[46px] items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      {selectedDoc && (
        <DocumentDetailModal
          document={selectedDoc}
          deleting={deletingId === selectedDoc.id}
          onClose={() => setSelectedDoc(null)}
          onDelete={async (doc) => {
            await deleteDocument(doc)
            markDocumentDeleted(doc.id)
          }}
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
