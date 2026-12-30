import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useToast } from './useToast'

export function useChat() {
  const { user, session } = useAuth()
  const toast = useToast()
  const [messages, setMessages] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [sending, setSending] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!supabase || !user) return

    let active = true
    supabase
      .from('chat_messages')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) {
          setError(fetchError.message || 'Failed to load chat history.')
        } else {
          setError(null)
          setMessages(data || [])
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load chat history.')
      })
      .finally(() => {
        if (active) setLoadingHistory(false)
      })

    return () => {
      active = false
    }
  }, [user])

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

      const historySnapshot = messages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }))

      try {
        const { data: userMsg, error: userInsertError } = await supabase
          .from('chat_messages')
          .insert({
            user_id: user.id,
            role: 'user',
            content: question,
            sources: [],
          })
          .select()
          .single()

        if (userInsertError) throw userInsertError
        setMessages((prev) => [...prev, userMsg])

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            question,
            history: historySnapshot,
          }),
        })

        const payload = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to get AI response.')
        }

        const { data: assistantMsg, error: assistantInsertError } = await supabase
          .from('chat_messages')
          .insert({
            user_id: user.id,
            role: 'assistant',
            content: payload.answer || '',
            sources: Array.isArray(payload.sources) ? payload.sources : [],
          })
          .select()
          .single()

        if (assistantInsertError) throw assistantInsertError
        setMessages((prev) => [...prev, assistantMsg])
        return true
      } catch (err) {
        const msg = err.message || 'Failed to send message.'
        setError(msg)
        toast.error(msg)
        return false
      } finally {
        setSending(false)
      }
    },
    [messages, sending, session?.access_token, toast, user],
  )

  const newChat = useCallback(async () => {
    if (!supabase || !user || clearing) return
    setClearing(true)
    setError(null)
    try {
      const { error: deleteError } = await supabase
        .from('chat_messages')
        .delete()
        .eq('user_id', user.id)

      if (deleteError) throw deleteError
      setMessages([])
      toast.info('Started a new chat.')
    } catch (err) {
      const msg = err.message || 'Failed to clear chat.'
      setError(msg)
      toast.error(msg)
    } finally {
      setClearing(false)
    }
  }, [clearing, toast, user])

  return {
    messages,
    loadingHistory,
    sending,
    clearing,
    error,
    sendMessage,
    newChat,
  }
}
