import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useToast } from './useToast'

export function useConversations() {
  const { user, session } = useAuth()
  const toast = useToast()

  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [existingDocIds, setExistingDocIds] = useState(() => new Set())
  const [loadingConversations, setLoadingConversations] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [mutatingId, setMutatingId] = useState(null)
  const [error, setError] = useState(null)

  const loadMessagesForConversation = useCallback(async (conversationId) => {
    if (!supabase || !conversationId) {
      setMessages([])
      return
    }

    setLoadingMessages(true)
    setError(null)
    try {
      const { data, error: msgError } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })

      if (msgError) throw msgError
      const loadedMessages = data || []
      setMessages(loadedMessages)

      // Check which referenced source documents still exist
      const sourceIds = Array.from(
        new Set(
          loadedMessages.flatMap((m) =>
            Array.isArray(m.sources) ? m.sources.map((s) => s.id).filter(Boolean) : [],
          ),
        ),
      )

      if (sourceIds.length > 0) {
        const { data: existingDocs } = await supabase
          .from('documents')
          .select('id')
          .in('id', sourceIds)

        setExistingDocIds(new Set((existingDocs || []).map((d) => d.id)))
      } else {
        setExistingDocIds(new Set())
      }
    } catch (err) {
      const msg = err.message || 'Failed to load messages.'
      setError(msg)
      toast.error(msg)
    } finally {
      setLoadingMessages(false)
    }
  }, [toast])

  useEffect(() => {
    if (!supabase || !user) return

    let active = true
    supabase
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .then(async ({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) {
          setError(fetchError.message || 'Failed to load conversations.')
          return
        }
        const list = data || []
        setConversations(list)
        if (list.length > 0) {
          setActiveConversationId(list[0].id)
          await loadMessagesForConversation(list[0].id)
        } else {
          setActiveConversationId(null)
          setMessages([])
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load conversations.')
      })
      .finally(() => {
        if (active) setLoadingConversations(false)
      })

    return () => {
      active = false
    }
  }, [user, loadMessagesForConversation])

  const selectConversation = useCallback(
    async (conversationId) => {
      if (!conversationId || conversationId === activeConversationId) return
      setActiveConversationId(conversationId)
      await loadMessagesForConversation(conversationId)
    },
    [activeConversationId, loadMessagesForConversation],
  )

  const startNewChat = useCallback(() => {
    setActiveConversationId(null)
    setMessages([])
    setExistingDocIds(new Set())
    setError(null)
  }, [])

  const renameConversation = useCallback(
    async (conversationId, rawTitle) => {
      const title = rawTitle.trim()
      if (!title || !supabase || !user) return false

      setMutatingId(conversationId)
      try {
        const { data, error: updateError } = await supabase
          .from('conversations')
          .update({ title })
          .eq('id', conversationId)
          .eq('user_id', user.id)
          .select()
          .single()

        if (updateError) throw updateError
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? data : c)),
        )
        toast.success('Conversation renamed.')
        return true
      } catch (err) {
        toast.error(err.message || 'Failed to rename conversation.')
        return false
      } finally {
        setMutatingId(null)
      }
    },
    [toast, user],
  )

  const deleteConversation = useCallback(
    async (conversationId) => {
      if (!supabase || !user) return false

      setMutatingId(conversationId)
      try {
        const { error: deleteError } = await supabase
          .from('conversations')
          .delete()
          .eq('id', conversationId)
          .eq('user_id', user.id)

        if (deleteError) throw deleteError

        let nextActiveId = activeConversationId
        setConversations((prev) => {
          const remaining = prev.filter((c) => c.id !== conversationId)
          if (activeConversationId === conversationId) {
            nextActiveId = remaining[0]?.id || null
          }
          return remaining
        })

        if (activeConversationId === conversationId) {
          setActiveConversationId(nextActiveId)
          if (nextActiveId) {
            await loadMessagesForConversation(nextActiveId)
          } else {
            setMessages([])
          }
        }

        toast.success('Conversation deleted.')
        return true
      } catch (err) {
        toast.error(err.message || 'Failed to delete conversation.')
        return false
      } finally {
        setMutatingId(null)
      }
    },
    [activeConversationId, loadMessagesForConversation, toast, user],
  )

  const sendMessage = useCallback(
    async (rawQuestion) => {
      const question = rawQuestion.trim()
      if (!question || sending) return false

      const accessToken = session?.access_token
      if (!supabase || !user || !accessToken) {
        toast.error('You must be signed in to chat.')
        return false
      }

      setSending(true)
      setError(null)

      const tempUserMsg = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: question,
        sources: [],
      }
      setMessages((prev) => [...prev, tempUserMsg])

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            question,
            conversationId: activeConversationId,
          }),
        })

        const payload = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to get AI response.')
        }

        const savedUserMsg = payload.userMessage || tempUserMsg
        const savedAssistantMsg = payload.assistantMessage || {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: payload.answer || '',
          sources: Array.isArray(payload.sources) ? payload.sources : [],
        }

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserMsg.id),
          savedUserMsg,
          savedAssistantMsg,
        ])

        if (Array.isArray(savedAssistantMsg.sources) && savedAssistantMsg.sources.length > 0) {
          setExistingDocIds((prev) => {
            const next = new Set(prev)
            for (const src of savedAssistantMsg.sources) {
              if (src?.id) next.add(src.id)
            }
            return next
          })
        }

        if (payload.conversation) {
          setActiveConversationId(payload.conversation.id)
          setConversations((prev) => [
            payload.conversation,
            ...prev.filter((c) => c.id !== payload.conversation.id),
          ])
        }

        return true
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id))
        const msg = err.message || 'Failed to send message.'
        setError(msg)
        toast.error(msg)
        return false
      } finally {
        setSending(false)
      }
    },
    [activeConversationId, sending, session?.access_token, toast, user],
  )

  const markDocumentDeleted = useCallback((docId) => {
    setExistingDocIds((prev) => {
      const next = new Set(prev)
      next.delete(docId)
      return next
    })
  }, [])

  return {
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
  }
}
