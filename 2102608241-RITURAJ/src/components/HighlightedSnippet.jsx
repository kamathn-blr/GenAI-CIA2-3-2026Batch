import RichText from './RichText'

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'how',
  'in',
  'is',
  'it',
  'of',
  'on',
  'or',
  'that',
  'the',
  'this',
  'to',
  'what',
  'with',
])

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export default function HighlightedSnippet({ text, query }) {
  if (!text) return null

  const normalizedQuery = (query || '').trim().replace(/\s+/g, ' ')
  const words = normalizedQuery
    .split(/[^a-zA-Z0-9_+#.-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t.toLowerCase()))

  const patterns = []
  if (normalizedQuery.includes(' ')) {
    const flexiblePhrase = normalizedQuery
      .split(/\s+/)
      .map(escapeRegExp)
      .join('[\\s.-]+')
    patterns.push(flexiblePhrase)
  }

  for (const word of Array.from(new Set(words)).sort((a, b) => b.length - a.length)) {
    patterns.push(escapeRegExp(word))
  }

  if (patterns.length === 0) {
    return (
      <RichText
        as="p"
        className="text-sm text-slate-300 leading-relaxed line-clamp-3 whitespace-pre-wrap"
      >
        {text}
      </RichText>
    )
  }

  const fullRegex = new RegExp(
    `(\\*\\*[^*\\n]+?\\*\\*|\\b(?:${patterns.join('|')})\\b)`,
    'gi',
  )
  const matchCheckRegex = new RegExp(`^\\b(?:${patterns.join('|')})\\b$`, 'i')
  const parts = text.split(fullRegex)

  return (
    <p className="text-sm text-slate-300 leading-relaxed line-clamp-3">
      {parts.map((part, index) => {
        const isMatch = matchCheckRegex.test(part)
        return isMatch ? (
          <mark
            key={`${index}-${part}`}
            className="rounded bg-indigo-500/30 px-1 py-0.5 text-indigo-200"
          >
            {part}
          </mark>
        ) : (
          <RichText key={`${index}-${part}`}>{part}</RichText>
        )
      })}
    </p>
  )
}
