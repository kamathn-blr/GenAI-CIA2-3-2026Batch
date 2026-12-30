/**
 * Renders the small piece of Markdown formatting returned by the assistant
 * without allowing arbitrary HTML into the page.
 */
function renderInline(text, lineIndex) {
  const parts = text.split(/(\*\*[^*\n]+?\*\*|`[^`\n]+?`)/g)

  return parts.map((part, index) => {
    const key = `${lineIndex}-${index}-${part}`
    const isBold = part.startsWith('**') && part.endsWith('**')
    const isCode = part.startsWith('`') && part.endsWith('`')

    if (isBold) {
      return (
        <strong key={key} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      )
    }

    if (isCode) {
      return (
        <code
          key={key}
          className="rounded bg-slate-950/70 px-1 py-0.5 font-mono text-[0.9em] text-indigo-200"
        >
          {part.slice(1, -1)}
        </code>
      )
    }

    return <span key={key}>{part}</span>
  })
}

export default function RichText({ children, as: Component = 'span', className = '' }) {
  const text = children == null ? '' : String(children)
  const lines = text.split('\n')

  return (
    <Component className={className}>
      {lines.map((line, index) => {
        const bulletMatch = line.match(/^(\s*)\*\s+/)
        const content = bulletMatch ? line.slice(bulletMatch[0].length) : line

        return (
          <span
            key={`${index}-${line}`}
            className={bulletMatch ? 'block pl-4 relative' : undefined}
          >
            {bulletMatch && (
              <span aria-hidden="true" className="absolute left-0">
                •
              </span>
            )}
            {renderInline(content, index)}
            {index < lines.length - 1 && <br />}
          </span>
        )
      })}
    </Component>
  )
}
