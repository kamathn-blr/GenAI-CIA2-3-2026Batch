import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';
import { PREMIUM_EASE } from './MotionPrimitives';

const GRID_SIZE = 44;
const MIN_DURATION_MS = 1200;
const MAX_WAIT_MS = 3200;
const READY_HOLD_MS = 180;

interface WorkspaceLoaderProps {
  visible: boolean;
  authReady: boolean;
  onComplete: () => void;
}

function getStageLabel(progress: number): string {
  if (progress >= 100) return 'Workspace ready';
  if (progress >= 68) return 'Aligning blueprints';
  if (progress >= 34) return 'Indexing 23 patterns';
  return 'Initializing workspace';
}

function DraftingGridCanvas({ dark }: { dark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const darkRef = useRef(dark);
  darkRef.current = dark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const startTime = performance.now();

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawGrid = (elapsed: number) => {
      const isDark = darkRef.current;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2 - 20;
      const maxDiag = Math.hypot(cx, cy) + 80;
      const startX = ((cx % GRID_SIZE) + GRID_SIZE) % GRID_SIZE;
      const startY = ((cy % GRID_SIZE) + GRID_SIZE) % GRID_SIZE;

      const baseRgb = isDark ? '200, 188, 255' : '12, 14, 31';
      const baseAlpha = isDark ? 0.045 : 0.042;

      ctx.strokeStyle = `rgba(${baseRgb}, ${baseAlpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = startX; x <= width; x += GRID_SIZE) {
        const px = Math.round(x) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = startY; y <= height; y += GRID_SIZE) {
        const py = Math.round(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      if (prefersReduced) return;

      const waveRadius = Math.max(0, (elapsed - 0.05) * maxDiag * 0.85);
      const waveWidth = 110;
      const irisRgb = isDark ? '139, 115, 255' : '91, 61, 245';

      for (let x = startX; x <= width; x += GRID_SIZE) {
        const dx = x - cx;
        for (let y = startY; y <= height; y += GRID_SIZE) {
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);
          const delta = Math.abs(dist - waveRadius);
          if (delta >= waveWidth) continue;
          const p = 1 - delta / waveWidth;
          const energy = p * p;
          ctx.fillStyle = `rgba(${irisRgb}, ${(energy * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    if (prefersReduced) {
      drawGrid(0);
      return () => window.removeEventListener('resize', resize);
    }

    const tick = (now: number) => {
      drawGrid((now - startTime) / 1000);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}

export function WorkspaceLoader({ visible, authReady, onComplete }: WorkspaceLoaderProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const authReadyRef = useRef(authReady);
  authReadyRef.current = authReady;

  useEffect(() => {
    if (!visible) return;
    const start = performance.now();
    let rafId = 0;
    let holdTimer: number | undefined;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setProgress(100);
      holdTimer = window.setTimeout(() => onComplete(), READY_HOLD_MS);
    };

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / MIN_DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      const readyToComplete = authReadyRef.current || elapsed >= MAX_WAIT_MS;

      if (t < 1) {
        setProgress(Math.min(94, Math.round(eased * 94)));
        rafId = requestAnimationFrame(tick);
      } else if (!readyToComplete) {
        const extra = Math.min(4, Math.floor((elapsed - MIN_DURATION_MS) / 360));
        setProgress(Math.min(98, 94 + extra));
        rafId = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (holdTimer !== undefined) window.clearTimeout(holdTimer);
    };
  }, [visible, onComplete]);

  const stageLabel = getStageLabel(progress);
  const formattedProgress = String(progress).padStart(2, '0');

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="workspace-loader"
          role="status"
          aria-live="polite"
          aria-label="Loading PatternPilot workspace"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: 0.36, ease: PREMIUM_EASE },
          }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#f8f8fd] text-[#0c0e1f] select-none dark:bg-[#010314] dark:text-white"
        >
          {/* Subtle bottom iris light field */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%] opacity-60 dark:opacity-100"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse 68% 90% at 50% 108%, rgba(109, 74, 255, 0.28) 0%, rgba(109, 74, 255, 0.06) 52%, transparent 78%)'
                : 'radial-gradient(ellipse 68% 90% at 50% 108%, rgba(91, 61, 245, 0.12) 0%, rgba(139, 115, 255, 0.03) 55%, transparent 78%)',
            }}
          />

          <DraftingGridCanvas dark={isDark} />

          {/* Corner architectural ticks */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-6 sm:inset-10">
            <span className="absolute left-0 top-0 h-4 w-4 border-l border-t border-[#0c0e1f]/15 dark:border-white/20" />
            <span className="absolute right-0 top-0 h-4 w-4 border-r border-t border-[#0c0e1f]/15 dark:border-white/20" />
            <span className="absolute bottom-0 left-0 h-4 w-4 border-b border-l border-[#0c0e1f]/15 dark:border-white/20" />
            <span className="absolute bottom-0 right-0 h-4 w-4 border-b border-r border-[#0c0e1f]/15 dark:border-white/20" />
          </div>

          <div className="relative z-10 flex flex-col items-center px-6">
            {/* Refined geometric brand mark */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.42, ease: PREMIUM_EASE }}
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0c0e1f] text-white shadow-[0_0_40px_rgba(109,74,255,0.22)] dark:bg-white dark:text-[#06081a]"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <path d="M14 17.5h7" />
                <path d="M17.5 14v7" />
              </svg>
            </motion.div>

            {/* Wordmark */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.1, ease: PREMIUM_EASE }}
              className="mt-5 font-display text-2xl font-semibold tracking-[-0.04em] text-[#0c0e1f] dark:text-white"
            >
              PatternPilot
            </motion.div>

            {/* Iris gradient progress line */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.18, ease: PREMIUM_EASE }}
              className="mt-6 w-56 sm:w-64"
            >
              <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-[#0c0e1f]/10 dark:bg-white/10">
                <motion.div
                  className="h-full origin-left bg-gradient-to-r from-[#5b3df5] via-[#8b73ff] to-[#c8bcff]"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: progress / 100 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between font-mono text-[11px] tracking-tight">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={stageLabel}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.18, ease: PREMIUM_EASE }}
                    className="text-[#565872] dark:text-[#9c9eb8]"
                  >
                    {stageLabel}
                  </motion.span>
                </AnimatePresence>
                <span className="tabular-nums text-[#0c0e1f] dark:text-[#f4f1ff]">
                  {formattedProgress}%
                </span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
