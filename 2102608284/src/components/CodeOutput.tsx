"use client";

import type { ReactNode } from "react";

type CodeLanguage = "json" | "csv" | "markdown" | "bash" | "sql" | "python" | "auto";

interface CodeOutputProps {
  code: string;
  language?: CodeLanguage;
  className?: string;
}

const JSON_TOKEN_RE =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlightJsonLine(line: string, lineIdx: number): ReactNode {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  JSON_TOKEN_RE.lastIndex = 0;

  while ((match = JSON_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={`p-${lineIdx}-${lastIndex}`} className="text-slate-300">
          {line.slice(lastIndex, match.index)}
        </span>
      );
    }

    const [full, str, colon, boolNull, num] = match;
    if (str) {
      if (colon) {
        parts.push(
          <span key={`k-${lineIdx}-${match.index}`} className="text-cyan-300 font-semibold">
            {str}
          </span>
        );
        parts.push(
          <span key={`c-${lineIdx}-${match.index}`} className="text-slate-400">
            {colon}
          </span>
        );
      } else {
        parts.push(
          <span key={`s-${lineIdx}-${match.index}`} className="text-emerald-300">
            {str}
          </span>
        );
      }
    } else if (boolNull) {
      parts.push(
        <span key={`b-${lineIdx}-${match.index}`} className="text-pink-400 font-semibold">
          {boolNull}
        </span>
      );
    } else if (num) {
      parts.push(
        <span key={`n-${lineIdx}-${match.index}`} className="text-amber-300">
          {num}
        </span>
      );
    }
    lastIndex = match.index + full.length;
  }

  if (lastIndex < line.length) {
    parts.push(
      <span key={`end-${lineIdx}`} className="text-slate-300">
        {line.slice(lastIndex)}
      </span>
    );
  }
  return parts;
}

function highlightCsvLine(line: string, lineIdx: number): ReactNode {
  if (lineIdx === 0) {
    return <span className="text-cyan-300 font-bold">{line}</span>;
  }
  return line.split(/("[^"]*(?:""[^"]*)*")/g).map((seg, i) => {
    if (seg.startsWith('"') && seg.endsWith('"')) {
      return (
        <span key={i} className="text-emerald-300">
          {seg}
        </span>
      );
    }
    return seg.split(/(,)/g).map((tok, j) => {
      if (tok === ",") {
        return (
          <span key={`${i}-${j}`} className="text-pink-400/90 font-semibold">
            ,
          </span>
        );
      }
      if (/^-?\d+(?:\.\d+)?$/.test(tok.trim())) {
        return (
          <span key={`${i}-${j}`} className="text-amber-300">
            {tok}
          </span>
        );
      }
      return (
        <span key={`${i}-${j}`} className="text-slate-200">
          {tok}
        </span>
      );
    });
  });
}

function highlightMarkdownLine(line: string): ReactNode {
  if (/^#{1,6}\s/.test(line)) {
    return <span className="text-cyan-300 font-bold">{line}</span>;
  }
  if (/^\|.*\|$/.test(line.trim())) {
    return line.split(/(\|)/g).map((tok, i) =>
      tok === "|" ? (
        <span key={i} className="text-sky-400 font-semibold">
          |
        </span>
      ) : (
        <span key={i} className="text-slate-200">
          {tok}
        </span>
      )
    );
  }
  if (/^\s*[-*]\s/.test(line) || /^\s*\d+\.\s/.test(line)) {
    return <span className="text-emerald-200">{line}</span>;
  }
  if (/^\s*>/.test(line)) {
    return <span className="text-amber-300 italic">{line}</span>;
  }
  return <span className="text-slate-200">{line}</span>;
}

function highlightBashLine(line: string): ReactNode {
  return line
    .split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\s-[A-Za-z]+)/g)
    .map((tok, i) => {
      if (/^\s-[A-Za-z]+$/.test(tok)) {
        return (
          <span key={i} className="text-violet-300 font-semibold">
            {tok}
          </span>
        );
      }
      if (tok.startsWith('"') || tok.startsWith("'")) {
        return (
          <span key={i} className="text-emerald-300">
            {tok}
          </span>
        );
      }
      if (tok.startsWith("curl")) {
        return (
          <span key={i} className="text-cyan-300 font-bold">
            {tok}
          </span>
        );
      }
      return (
        <span key={i} className="text-sky-200">
          {tok}
        </span>
      );
    });
}

function highlightSqlLine(line: string): ReactNode {
  if (/^\s*--/.test(line)) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  return line
    .split(/('(?:''|[^'])*'|\b(?:CREATE|TABLE|IF|NOT|EXISTS|NULL|PRIMARY|KEY|COMMENT|ON|COLUMN|IS|BIGINT|DOUBLE|PRECISION|BOOLEAN|DATE|VARCHAR|TEXT)\b|-?\d+)/gi)
    .map((tok, i) => {
      if (tok.startsWith("'")) {
        return (
          <span key={i} className="text-emerald-300">
            {tok}
          </span>
        );
      }
      if (/^(CREATE|TABLE|IF|NOT|EXISTS|NULL|PRIMARY|KEY|COMMENT|ON|COLUMN|IS)$/i.test(tok)) {
        return (
          <span key={i} className="text-cyan-300 font-semibold">
            {tok}
          </span>
        );
      }
      if (/^(BIGINT|DOUBLE|PRECISION|BOOLEAN|DATE|VARCHAR|TEXT)$/i.test(tok)) {
        return (
          <span key={i} className="text-violet-300 font-semibold">
            {tok}
          </span>
        );
      }
      if (/^-?\d+$/.test(tok)) {
        return (
          <span key={i} className="text-amber-300">
            {tok}
          </span>
        );
      }
      return <span key={i} className="text-slate-200">{tok}</span>;
    });
}

function highlightPythonLine(line: string): ReactNode {
  if (/^\s*#/.test(line)) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  return line
    .split(/("(?:\\.|[^"\\])*"|\b(?:import|as|print|int|True|False|None|def|return)\b|-?\d+)/g)
    .map((tok, i) => {
      if (tok.startsWith('"')) {
        return (
          <span key={i} className="text-emerald-300">
            {tok}
          </span>
        );
      }
      if (/^(import|as|print|int|def|return)$/.test(tok)) {
        return (
          <span key={i} className="text-cyan-300 font-semibold">
            {tok}
          </span>
        );
      }
      if (/^(True|False|None)$/.test(tok)) {
        return (
          <span key={i} className="text-pink-400 font-semibold">
            {tok}
          </span>
        );
      }
      if (/^-?\d+$/.test(tok)) {
        return (
          <span key={i} className="text-amber-300">
            {tok}
          </span>
        );
      }
      return <span key={i} className="text-slate-200">{tok}</span>;
    });
}

function detectLanguage(code: string): Exclude<CodeLanguage, "auto"> {
  const trimmed = code.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "json";
  if (trimmed.startsWith("curl ")) return "bash";
  if (trimmed.startsWith("#")) return "markdown";
  return "csv";
}

/**
 * Zero-dependency, XSS-safe React JSX syntax colorizer for JSON, CSV, Markdown, and curl.
 * Guarantees crisp vivid readability across API outputs, privacy previews, exports, and docs.
 */
export function CodeOutput({
  code,
  language = "auto",
  className = "",
}: CodeOutputProps) {
  const lang = language === "auto" ? detectLanguage(code) : language;
  const lines = code.split(/\r?\n/);

  return (
    <pre
      className={`overflow-auto font-mono text-[11px] sm:text-xs leading-relaxed bg-[#030916] border border-cyan-400/25 border-l-2 border-l-cyan-400 rounded-xl p-4 text-slate-100 ${className}`}
    >
      {lines.map((line, i) => (
        <div key={i} className="min-h-[1.25em] whitespace-pre">
          {lang === "json"
            ? highlightJsonLine(line, i)
            : lang === "csv"
              ? highlightCsvLine(line, i)
              : lang === "markdown"
                ? highlightMarkdownLine(line)
                : lang === "sql"
                  ? highlightSqlLine(line)
                  : lang === "python"
                    ? highlightPythonLine(line)
                    : highlightBashLine(line)}
        </div>
      ))}
    </pre>
  );
}
