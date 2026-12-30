import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import DOMPurify from 'dompurify';
import { Check, Copy, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { HelpTooltip } from './HelpTooltip';
import { PREMIUM_EASE } from './MotionPrimitives';

interface MermaidDiagramProps {
  chart: string | undefined;
  title?: string;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.2;
const ZOOM_STEP = 0.2;

export function MermaidDiagram({ chart, title = 'Pattern structure diagram' }: MermaidDiagramProps) {
  const { theme } = useTheme();
  const { showToast } = useToast();
  const [svg, setSvg] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const rawId = useId();
  const safeId = `mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cleaned = (chart || '')
      .trim()
      .replace(/^```(?:mermaid)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .replace(/\\n/g, '\n')
      .trim();

    if (
      !cleaned ||
      (!cleaned.startsWith('classDiagram') &&
        !cleaned.startsWith('flowchart') &&
        !cleaned.startsWith('graph') &&
        !cleaned.startsWith('sequenceDiagram'))
    ) {
      setSvg(null);
      return;
    }

    let activeRenderId = '';
    (async () => {
      const renderId = `${safeId}-${Date.now()}`;
      activeRenderId = renderId;
      try {
        const mermaidModule = await import('mermaid');
        const mermaid = mermaidModule.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'default',
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
        });

        const { svg: rendered } = await mermaid.render(renderId, cleaned);
        if (cancelled) {
          document.getElementById(`d${renderId}`)?.remove();
          document.getElementById(renderId)?.remove();
          return;
        }
        const sanitized = DOMPurify.sanitize(rendered, {
          USE_PROFILES: { svg: true, svgFilters: true },
          ADD_TAGS: ['foreignObject'],
          FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
        });
        setSvg(sanitized);
        setZoom(1);
      } catch {
        document.getElementById(`d${renderId}`)?.remove();
        document.getElementById(renderId)?.remove();
        if (!cancelled) {
          setSvg(null);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (activeRenderId) {
        document.getElementById(`d${activeRenderId}`)?.remove();
        document.getElementById(activeRenderId)?.remove();
      }
    };
  }, [chart, theme, safeId]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [fullscreen]);

  if (!svg) return null;

  const zoomOut = () => setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - ZOOM_STEP) * 10) / 10));
  const zoomIn = () => setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + ZOOM_STEP) * 10) / 10));
  const resetZoom = () => setZoom(1);

  const handleCopySvg = async () => {
    try {
      await navigator.clipboard.writeText(svg);
      setCopied(true);
      showToast('Diagram SVG copied!');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1600);
    } catch {
      showToast('Could not copy diagram SVG automatically.', 'error');
    }
  };

  return (
    <>
      <div className="rounded-xl border hairline-rule bg-[var(--surface-elevated)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            <span>{title}</span>
            <HelpTooltip
              label="UML Diagram"
              explanation="A simple map of boxes and arrows showing how classes in this pattern connect together."
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border hairline-rule bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={zoomOut}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Zoom out diagram"
              className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-[var(--surface-elevated)] hover:text-neutral-950 disabled:opacity-40 dark:text-neutral-300 dark:hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              title="Reset zoom"
              className="min-w-[44px] rounded-md px-1.5 py-1 font-mono text-[11px] font-medium tabular-nums text-neutral-600 transition-colors hover:bg-[var(--surface-elevated)] hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={zoomIn}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Zoom in diagram"
              className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-[var(--surface-elevated)] hover:text-neutral-950 disabled:opacity-40 dark:text-neutral-300 dark:hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <span className="mx-0.5 h-4 w-px bg-[var(--rule-hairline)]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => void handleCopySvg()}
              aria-label="Copy diagram SVG"
              title="Copy SVG"
              className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-[var(--surface-elevated)] hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Open diagram fullscreen"
              title="Fullscreen"
              className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-[var(--surface-elevated)] hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-auto rounded-xl bg-neutral-50 p-4 dark:bg-[#010314]">
          <div
            style={{
              width: `${Math.round(zoom * 100)}%`,
              transition: 'width 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="mermaid-svg-wrap mx-auto min-w-[280px]"
            // Safe: sanitized strictly via DOMPurify SVG profile from Mermaid strict-mode output
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {fullscreen && (
              <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-8">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setFullscreen(false)}
                  className="absolute inset-0 bg-black/75 backdrop-blur-sm"
                />
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={title}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                  className="relative z-10 flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border hairline-rule bg-[var(--surface-elevated)] shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-4 border-b hairline-rule px-5 py-3.5">
                    <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                      {title}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={zoomOut}
                        disabled={zoom <= MIN_ZOOM}
                        aria-label="Zoom out"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border hairline-rule text-neutral-600 hover:bg-[var(--surface-subtle)] disabled:opacity-40 dark:text-neutral-300"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[46px] text-center font-mono text-xs tabular-nums text-neutral-600 dark:text-neutral-300">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={zoomIn}
                        disabled={zoom >= MAX_ZOOM}
                        aria-label="Zoom in"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border hairline-rule text-neutral-600 hover:bg-[var(--surface-subtle)] disabled:opacity-40 dark:text-neutral-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={resetZoom}
                        aria-label="Reset zoom"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border hairline-rule text-neutral-600 hover:bg-[var(--surface-subtle)] dark:text-neutral-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullscreen(false)}
                        aria-label="Close fullscreen diagram"
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-[var(--surface-subtle)] hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto bg-neutral-50 p-6 sm:p-10 dark:bg-[#010314]">
                    <div
                      style={{
                        width: `${Math.round(zoom * 100)}%`,
                        transition: 'width 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                      className="mermaid-svg-wrap mx-auto min-w-[280px]"
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
