import * as React from "react";

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--ww-text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Safely renders AI text responses using plain React nodes (no dangerouslySetInnerHTML).
 * Supports paragraphs and simple `-` / `*` bullet lines while neutralizing any HTML tags.
 */
export function SafeAnswerText({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[var(--ww-text)]">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);

        const isBulletList =
          lines.length > 0 &&
          lines.every((line) => line.startsWith("- ") || line.startsWith("* "));

        if (isBulletList) {
          return (
            <ul
              key={blockIdx}
              className="list-disc space-y-1 pl-5 text-[var(--ww-text)]"
            >
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>{renderInlineBold(line.slice(2))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIdx} className="whitespace-pre-wrap">
            {renderInlineBold(block)}
          </p>
        );
      })}
    </div>
  );
}
