import { useCallback, useState } from 'react'
import { useAuth } from './useAuth'

export function useSearch() {
  const { session } = useAuth()
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [lastQuery, setLastQuery] = useState('')

  const search = useCallback(
    async (rawQuery) => {
      const query = rawQuery.trim()
      if (!query) {
        setResults([])
        setHasSearched(false)
        setLastQuery('')
        setError(null)
        return
      }

      const accessToken = session?.access_token
      if (!accessToken) {
        setError('You must be signed in to search.')
        return
      }

      setLoading(true)
      setError(null)
      setHasSearched(true)
      setLastQuery(query)

      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ query }),
        })

        const payload = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(payload.error || 'Search failed.')
        }

        setResults(payload.results || [])
      } catch (err) {
        setError(err.message || 'Failed to perform semantic search.')
        setResults([])
      } finally {
        setLoading(false)
      }
    },
    [session?.access_token],
  )

  const clearSearch = useCallback(() => {
    setResults([])
    setHasSearched(false)
    setLastQuery('')
    setError(null)
  }, [])

  const removeDocumentFromResults = useCallback((docId) => {
    setResults((prev) => prev.filter((item) => item.document?.id !== docId))
  }, [])

  return {
    results,
    loading,
    error,
    hasSearched,
    lastQuery,
    search,
    clearSearch,
    removeDocumentFromResults,
  }
}
