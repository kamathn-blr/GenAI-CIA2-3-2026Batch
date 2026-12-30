import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export type CodeLanguage = 'json' | 'bash' | 'javascript' | 'python' | 'auto';

interface CodeBlockProps {
  code: string;
  label?: string;
  language?: CodeLanguage;
  maxHeightClass?: string;
}

const TOKEN_COLORS = {
  key: 'text-[#5b3df5] dark:text-[#c4b5fd]', // iris-lavender
  string: 'text-[#047857] dark:text-[#6ee7b7]', // mint-emerald
  number: 'text-[#0369a1] dark:text-[#7dd3fc]', // sky-cyan
  literal: 'text-[#b45309] dark:text-[#fcd34d]', // amber (true/false/null/None)
  keyword: 'text-[#7e22ce] dark:text-[#d8b4fe]', // violet-orchid
  fn: 'text-[#1d4ed8] dark:text-[#93c5fd]', // periwinkle-blue
  flag: 'text-[#5b3df5] dark:text-[#c4b5fd]', // curl flags / cli options
  verb: 'text-[#0369a1] font-semibold dark:text-[#7dd3fc]', // GET / POST / curl
  punct: 'text-[#6c7194] dark:text-[#848ab0]', // slate-iris punctuation
  comment: 'text-[#767a99] italic dark:text-[#7d83a8]', // muted comments
  plain: 'text-[#161830] dark:text-[#edf0ff]', // legible base text
};

const LANG_ACCENT_DOT: Record<Exclude<CodeLanguage, 'auto'>, string> = {
  json: 'bg-[#0284c7] dark:bg-[#7dd3fc]',
  bash: 'bg-[#059669] dark:bg-[#6ee7b7]',
  javascript: 'bg-[#d97706] dark:bg-[#fcd34d]',
  python: 'bg-[#6d4aff] dark:bg-[#c4b5fd]',
};

function detectLanguage(code: string, label?: string): Exclude<CodeLanguage, 'auto'> {
  const lbl = (label || '').toLowerCase();
  if (lbl.includes('json') || lbl.includes('response') || lbl.includes('error')) return 'json';
  if (lbl.includes('curl') || lbl.includes('bash') || lbl.includes('shell')) return 'bash';
  if (lbl.includes('javascript') || lbl.includes('js') || lbl.includes('node')) return 'javascript';
  if (lbl.includes('python') || lbl.includes('py')) return 'python';

  const trimmed = code.trim();
  if (trimmed.startsWith('curl ')) return 'bash';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (/^\s*import\s+requests\b/m.test(trimmed)) return 'python';
  return 'javascript';
}

function tokenizeJson(code: string): ReactNode[] {
  const regex =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\]:,])/g;
  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.plain}>
          {code.slice(lastIndex, match.index)}
        </span>
      );
    }

    const [, str, colon, literal, num, punct] = match;
    if (str !== undefined) {
      if (colon !== undefined) {
        out.push(
          <span key={key++} className={TOKEN_COLORS.key}>
            {str}
          </span>
        );
        out.push(
          <span key={key++} className={TOKEN_COLORS.punct}>
            {colon}
          </span>
        );
      } else {
        out.push(
          <span key={key++} className={TOKEN_COLORS.string}>
            {str}
          </span>
        );
      }
    } else if (literal !== undefined) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.literal}>
          {literal}
        </span>
      );
    } else if (num !== undefined) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.number}>
          {num}
        </span>
      );
    } else if (punct !== undefined) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.punct}>
          {punct}
        </span>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    out.push(
      <span key={key++} className={TOKEN_COLORS.plain}>
        {code.slice(lastIndex)}
      </span>
    );
  }
  return out;
}

function tokenizeBash(code: string): ReactNode[] {
  const regex =
    /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:curl|GET|POST|PUT|DELETE|PATCH)\b)|(\s-[a-zA-Z]+|\s--[a-zA-Z-]+)|(\\$)/gm;
  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.plain}>
          {code.slice(lastIndex, match.index)}
        </span>
      );
    }
    const [, comment, str, verb, flag, cont] = match;
    if (comment) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.comment}>
          {comment}
        </span>
      );
    } else if (str) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.string}>
          {str}
        </span>
      );
    } else if (verb) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.verb}>
          {verb}
        </span>
      );
    } else if (flag) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.flag}>
          {flag}
        </span>
      );
    } else if (cont) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.punct}>
          {cont}
        </span>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    out.push(
      <span key={key++} className={TOKEN_COLORS.plain}>
        {code.slice(lastIndex)}
      </span>
    );
  }
  return out;
}

function tokenizeScript(code: string, isPython: boolean): ReactNode[] {
  const keywords = isPython
    ? 'import|from|as|def|class|return|if|elif|else|not|and|or|in|for|while|with|try|except'
    : 'const|let|var|await|async|function|return|import|export|from|if|else|new|class|typeof|try|catch';
  const literals = isPython ? 'True|False|None' : 'true|false|null|undefined';
  const commentPattern = isPython ? '#.*$' : '//.*$';
  const regex = new RegExp(
    `(${commentPattern})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(${keywords})\\b|\\b(${literals})\\b|(-?\\d+(?:\\.\\d+)?)|\\b([A-Za-z_][A-Za-z0-9_]*)(?=\\s*\\()|([{}[\\](),;:.])`,
    'gm'
  );

  const out: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.plain}>
          {code.slice(lastIndex, match.index)}
        </span>
      );
    }
    const [, comment, str, kw, lit, num, fnName, punct] = match;
    if (comment) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.comment}>
          {comment}
        </span>
      );
    } else if (str) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.string}>
          {str}
        </span>
      );
    } else if (kw) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.keyword}>
          {kw}
        </span>
      );
    } else if (lit) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.literal}>
          {lit}
        </span>
      );
    } else if (num) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.number}>
          {num}
        </span>
      );
    } else if (fnName) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.fn}>
          {fnName}
        </span>
      );
    } else if (punct) {
      out.push(
        <span key={key++} className={TOKEN_COLORS.punct}>
          {punct}
        </span>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < code.length) {
    out.push(
      <span key={key++} className={TOKEN_COLORS.plain}>
        {code.slice(lastIndex)}
      </span>
    );
  }
  return out;
}

export function CodeBlock({
  code,
  label,
  language = 'auto',
  maxHeightClass = 'max-h-[420px]',
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const { showToast } = useToast();

  const resolvedLang = useMemo(
    () => (language === 'auto' ? detectLanguage(code, label) : language),
    [code, label, language]
  );

  const highlighted = useMemo(() => {
    if (resolvedLang === 'json') return tokenizeJson(code);
    if (resolvedLang === 'bash') return tokenizeBash(code);
    return tokenizeScript(code, resolvedLang === 'python');
  }, [code, resolvedLang]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      showToast('Copied!');
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      showToast('Could not copy automatically. Please select and copy.', 'error');
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#dedbf2] bg-[#f7f6fc] text-[#161830] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_28px_-22px_rgba(68,52,168,0.18)] dark:border-white/[0.12] dark:bg-[#060b21] dark:text-[#edf0ff] dark:shadow-[0_12px_32px_-20px_rgba(3,5,24,0.85),inset_0_1px_0_rgba(196,181,253,0.14)]">
      <div className="flex items-center justify-between border-b border-[#e3e0f3] bg-[#eeecf9] px-4 py-2.5 dark:border-white/[0.09] dark:bg-[#0c1230]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${LANG_ACCENT_DOT[resolvedLang]} opacity-85`}
          />
          <span className="truncate font-mono text-xs text-[#4b4e6b] dark:text-[#c1c5df]">
            {label || 'Code'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#d5d1ea] bg-white/80 px-3 py-1 text-xs font-medium text-[#373a56] transition-colors duration-150 hover:border-[#6d4aff]/45 hover:bg-[#f2efff] hover:text-[#4c2fe0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] whitespace-nowrap shrink-0 cursor-pointer dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-[#d4d7ec] dark:hover:border-[#8b73ff]/45 dark:hover:bg-[#8b73ff]/15 dark:hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className={`${maxHeightClass} overflow-auto px-5 py-4 font-mono text-[13px] leading-[1.7] text-[#161830] dark:text-[#edf0ff]`}>
        <code>{highlighted}</code>
      </pre>
    </div>
  );
}
