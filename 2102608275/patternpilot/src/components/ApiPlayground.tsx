import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Eye, EyeOff, KeyRound, Play, RotateCcw } from 'lucide-react';
import { CustomSelect, type CustomSelectOption } from './CustomSelect';
import { CodeBlock } from './CodeBlock';
import { PREMIUM_EASE } from './MotionPrimitives';
import { useToast } from '../context/ToastContext';

export interface PlaygroundEndpoint {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  authRequired: boolean;
  bodyExample?: string;
}

interface ApiPlaygroundProps {
  endpoints: PlaygroundEndpoint[];
}

function statusMeta(status: number): { label: string; className: string } {
  if (status >= 200 && status < 300) {
    return {
      label: 'Success',
      className:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300',
    };
  }
  if (status === 401) {
    return {
      label: 'Missing key',
      className:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300',
    };
  }
  if (status === 403) {
    return {
      label: 'Forbidden',
      className:
        'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200',
    };
  }
  if (status === 422 || status === 400) {
    return {
      label: 'Rejected input',
      className:
        'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-200',
    };
  }
  return {
    label: 'Error',
    className:
      'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-400/40 dark:bg-rose-500/15 dark:text-rose-200',
  };
}

export function ApiPlayground({ endpoints }: ApiPlaygroundProps) {
  const { showToast } = useToast();
  const defaultEp = endpoints.find((e) => e.id === 'identify') || endpoints[0];
  const [selectedId, setSelectedId] = useState(defaultEp.id);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [bodyText, setBodyText] = useState(defaultEp.bodyExample || '');
  const [sending, setSending] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const [result, setResult] = useState<{
    status: number;
    statusText: string;
    durationMs: number;
    body: string;
    endpointPath: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const active = endpoints.find((e) => e.id === selectedId) || endpoints[0];

  const options: CustomSelectOption<string>[] = useMemo(
    () =>
      endpoints.map((ep) => ({
        value: ep.id,
        label: `${ep.method} ${ep.path}`,
        description: ep.authRequired ? 'API key required' : 'Public endpoint',
      })),
    [endpoints]
  );

  const handleSelectEndpoint = (nextId: string) => {
    const next = endpoints.find((e) => e.id === nextId);
    if (!next) return;
    setSelectedId(nextId);
    setBodyText(next.bodyExample || '');
    setClientError(null);
    setResult(null);
  };

  const runRequest = async (ep: PlaygroundEndpoint, keyOverride?: string, bodyOverride?: string) => {
    setClientError(null);

    const nextBody = bodyOverride !== undefined ? bodyOverride : bodyText;
    const nextKey = keyOverride !== undefined ? keyOverride : apiKey;

    let parsedBody: string | undefined;
    if (ep.method === 'POST') {
      try {
        JSON.parse(nextBody);
        parsedBody = nextBody;
      } catch {
        setClientError('Request body must be valid JSON before sending.');
        return;
      }
    }

    const headers: Record<string, string> = {};
    if (ep.method === 'POST') headers['Content-Type'] = 'application/json';
    if (nextKey.trim()) headers['x-api-key'] = nextKey.trim();

    setSending(true);
    const started = performance.now();
    try {
      const res = await fetch(ep.path, {
        method: ep.method,
        headers,
        body: ep.method === 'POST' ? parsedBody : undefined,
      });
      const durationMs = Math.round(performance.now() - started);
      const raw = await res.text();
      let formatted = raw;
      try {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } catch {
        // Keep raw text if server returned non-JSON
      }
      setResult({
        status: res.status,
        statusText: res.statusText || '',
        durationMs,
        body: formatted,
        endpointPath: ep.path,
      });
    } catch {
      setClientError('Network error while calling this endpoint. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleCopyCurl = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const lines = [`curl -X ${active.method} "${origin}${active.path}"`];
    if (active.authRequired) {
      lines.push(`  -H "x-api-key: YOUR_API_KEY"`);
    }
    if (active.method === 'POST') {
      lines.push(`  -H "Content-Type: application/json"`);
      const singleLine = bodyText.replace(/\n\s*/g, ' ').replace(/'/g, "'\\''");
      lines.push(`  -d '${singleLine}'`);
    }
    try {
      await navigator.clipboard.writeText(lines.join(' \\\n'));
      setCopiedCurl(true);
      showToast('Copied cURL snippet (with YOUR_API_KEY placeholder).');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedCurl(false);
      }, 1800);
    } catch {
      showToast('Could not copy cURL command.', 'error');
    }
  };

  const runQuickPreset = (preset: 'health' | '401' | '403') => {
    if (preset === 'health') {
      const ep = endpoints.find((e) => e.id === 'health') || active;
      setSelectedId(ep.id);
      setBodyText(ep.bodyExample || '');
      void runRequest(ep, '', '');
      return;
    }
    const identifyEp = endpoints.find((e) => e.id === 'identify') || active;
    setSelectedId(identifyEp.id);
    const nextBody = identifyEp.bodyExample || bodyText;
    setBodyText(nextBody);
    if (preset === '401') {
      setApiKey('');
      void runRequest(identifyEp, '', nextBody);
    } else {
      setApiKey('invalid-demo-key');
      void runRequest(identifyEp, 'invalid-demo-key', nextBody);
    }
  };

  const badge = result ? statusMeta(result.status) : null;

  return (
    <section
      id="playground"
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-black/[0.09] bg-[var(--surface-elevated)] shadow-[0_18px_48px_-32px_rgba(12,14,31,0.2)] dark:border-white/[0.12] dark:shadow-[0_24px_64px_-32px_rgba(109,74,255,0.28)]"
    >
      {/* Header Band */}
      <div className="border-b hairline-rule bg-[var(--surface-subtle)]/70 px-6 py-5 sm:px-7 dark:bg-[#090d22]/90">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#5b3df5] dark:text-[#b7a9ff]">
              Interactive runner
            </p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Live API Playground
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-[#c4c7df]">
              Send real requests to{' '}
              <code className="rounded bg-[#6d4aff]/10 px-1.5 py-0.5 font-mono text-xs text-[#5b3df5] dark:bg-[#6d4aff]/22 dark:text-[#d4caff]">
                /api/v1/*
              </code>{' '}
              right from this page. Keys stay in memory only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => runQuickPreset('health')}
              className="inline-flex items-center rounded-lg border border-emerald-300/60 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100/80 disabled:opacity-50 cursor-pointer whitespace-nowrap dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:border-emerald-400/50 dark:hover:bg-emerald-500/18"
            >
              Try 200 health
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => runQuickPreset('401')}
              className="inline-flex items-center rounded-lg border border-amber-300/70 bg-amber-50/70 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:border-amber-400 hover:bg-amber-100/80 disabled:opacity-50 cursor-pointer whitespace-nowrap dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:border-amber-400/50 dark:hover:bg-amber-500/18"
            >
              Try 401
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => runQuickPreset('403')}
              className="inline-flex items-center rounded-lg border border-rose-300/70 bg-rose-50/70 px-2.5 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100/80 disabled:opacity-50 cursor-pointer whitespace-nowrap dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200 dark:hover:border-rose-400/50 dark:hover:bg-rose-500/18"
            >
              Try 403
            </button>
          </div>
        </div>
      </div>

      {/* Body Controls */}
      <div className="p-6 sm:p-7">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="playground-endpoint"
              className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-[#cdd0e8]"
            >
              Endpoint
            </label>
            <CustomSelect
              id="playground-endpoint"
              value={selectedId}
              onChange={handleSelectEndpoint}
              options={options}
              ariaLabel="Choose API endpoint"
              className="w-full"
              menuClassName="w-full min-w-[260px]"
            />
          </div>

          <div>
            <label
              htmlFor="playground-api-key"
              className="mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-[#cdd0e8]"
            >
              x-api-key header{' '}
              <span className="font-normal text-neutral-500 dark:text-[#989cbd]">
                {active.authRequired ? '(required for 200)' : '(optional)'}
              </span>
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                id="playground-api-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste a valid API key (never stored)"
                className="ev-input-surface h-10 w-full rounded-xl pl-9 pr-10 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-neutral-400 transition-colors hover:text-neutral-700 cursor-pointer dark:hover:text-neutral-200"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {active.method === 'POST' && (
            <motion.div
              key="body-editor"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: PREMIUM_EASE }}
              className="mt-5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="playground-body"
                  className="text-xs font-semibold text-neutral-700 dark:text-[#cdd0e8]"
                >
                  JSON request body
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setBodyText(active.bodyExample || '');
                    setClientError(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-neutral-600 transition-colors hover:bg-[var(--surface-subtle)] hover:text-neutral-950 cursor-pointer dark:text-[#a8acc8] dark:hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset example</span>
                </button>
              </div>
              <textarea
                id="playground-body"
                rows={7}
                spellCheck={false}
                value={bodyText}
                onChange={(e) => {
                  setBodyText(e.target.value);
                  if (clientError) setClientError(null);
                }}
                className="ev-input-surface w-full resize-none rounded-xl border-[#dedbf2] bg-[#f7f6fc] p-3.5 font-mono text-[12.5px] leading-relaxed text-[#161830] dark:border-white/[0.12] dark:bg-[#060b21] dark:text-[#e6e9ff]"
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleCopyCurl()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900 cursor-pointer dark:text-neutral-400 dark:hover:text-white"
          >
            {copiedCurl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Copied cURL</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy as cURL</span>
              </>
            )}
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={sending}
            onClick={() => void runRequest(active)}
            className="ev-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{sending ? 'Sending...' : 'Send request'}</span>
          </motion.button>
        </div>

        <AnimatePresence initial={false}>
          {clientError && (
            <motion.div
              key="client-error"
              role="alert"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: PREMIUM_EASE }}
              className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
            >
              {clientError}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {result && badge && (
            <motion.div
              key={`${result.endpointPath}-${result.status}-${result.durationMs}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: PREMIUM_EASE }}
              className="mt-6 space-y-3 border-t hairline-rule pt-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono font-semibold tabular-nums ${badge.className}`}
                  >
                    <span>HTTP {result.status}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans font-medium">{badge.label}</span>
                  </span>
                  <span className="font-mono text-neutral-500 dark:text-neutral-400">
                    {result.endpointPath}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  {result.durationMs} ms
                </span>
              </div>
              <CodeBlock
                label="Live response body"
                language="json"
                code={result.body}
                maxHeightClass="max-h-[340px]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
