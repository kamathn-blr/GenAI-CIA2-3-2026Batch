"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { Check, FastForward, Sparkles } from "lucide-react";
import { MizanLogo } from "./MizanLogo";

export const MIZAN_BOOT_KEY = "mizan_boot_pending";
const TOTAL_DURATION_MS = 6200;

interface BootStage {
  id: number;
  label: string;
  detail: string;
  status: string;
  atMs: number;
}

const BOOT_STAGES: readonly BootStage[] = [
  { id: 1, label: "CSV PARSER", detail: "PapaParse · UTF-8 / RFC-4180", status: "READY", atMs: 1100 },
  { id: 2, label: "PROFILER ENGINE", detail: "Deterministic · 10 types & r", status: "ONLINE", atMs: 2100 },
  { id: 3, label: "KAMUS DICTIONARY", detail: "Offline rules · PII redaction", status: "ARMED", atMs: 3100 },
  { id: 4, label: "GEMINI AI CORE", detail: "3.5-flash-lite · schema link", status: "LINKED", atMs: 4000 },
];

const HOLO_COLUMNS = [
  { side: "left", col: "order_id", meta: "INTEGER · KEY", color: "text-cyan-300 border-cyan-400/40 bg-cyan-500/12", delay: "0.08s" },
  { side: "left", col: "order_date", meta: "DATE · RANGE", color: "text-sky-300 border-sky-400/40 bg-sky-500/12", delay: "0.26s" },
  { side: "right", col: "unit_price", meta: "FLOAT · σ STATS", color: "text-violet-300 border-violet-400/40 bg-violet-500/12", delay: "0.14s" },
  { side: "right", col: "customer_email", meta: "PII · REDACTED", color: "text-emerald-300 border-emerald-400/40 bg-emerald-500/12", delay: "0.32s" },
] as const;

function BootGreetingText({
  clerkConfigured,
  className,
}: {
  clerkConfigured: boolean;
  className: string;
}) {
  if (!clerkConfigured) {
    return <span className={className}>Welcome to Mizan AI</span>;
  }
  return <ClerkBootGreeting className={className} />;
}

function ClerkBootGreeting({ className }: { className: string }) {
  const { user } = useUser();
  const name = user?.firstName?.trim();
  return (
    <span className={className}>
      {name ? `Welcome, ${name}` : "Welcome to Mizan AI"}
    </span>
  );
}

interface MizanBootSequenceProps {
  clerkConfigured: boolean;
}

/**
 * 6.2-second 2090 AI Observatory Boot Sequence triggered once after login
 * (via sessionStorage flag set by GlassyOtpPortal on Email/Password/Google login)
 * or replayed anytime via Command Deck (`Ctrl+K` -> Replay 2090 Boot Intro).
 *
 * Every phase directly tells the story of Mizan AI:
 *  Act 1 (0.0–1.4s): Observatory rings & Mizan emblem ignition
 *  Act 2 (1.4–3.1s): Raw CSV columns snap into balanced alignment
 *  Act 3 (3.1–4.7s): Kamus dictionary & Gemini AI core telemetry online
 *  Act 4 (4.7–6.2s): Personalized greeting + smooth iris dissolve to dashboard
 */
export function MizanBootSequence({ clerkConfigured }: MizanBootSequenceProps) {
  const [visible, setVisible] = useState(false);
  const [act, setAct] = useState<1 | 2 | 3 | 4>(1);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearScheduled();
    setExiting(true);
    const id = window.setTimeout(() => {
      setVisible(false);
      setExiting(false);
    }, 680);
    timersRef.current.push(id);
  }, [clearScheduled]);

  const startSequence = useCallback(() => {
    clearScheduled();
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    setVisible(true);
    setExiting(false);
    setAct(reduced ? 4 : 1);
    setProgress(reduced ? 100 : 0);
    setCompletedCount(reduced ? BOOT_STAGES.length : 0);

    if (reduced) {
      timersRef.current.push(window.setTimeout(dismiss, 1100));
      return;
    }

    const startedAt = performance.now();
    const fillEnd = 4700;

    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const pct = Math.min(100, (elapsed / fillEnd) * 100);
      setProgress(pct);
      if (elapsed < fillEnd) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);

    timersRef.current.push(
      window.setTimeout(() => setAct(2), 1300),
      window.setTimeout(() => setAct(3), 2950),
      window.setTimeout(() => setAct(4), 4600),
      ...BOOT_STAGES.map((st, idx) =>
        window.setTimeout(() => setCompletedCount(idx + 1), st.atMs)
      ),
      window.setTimeout(() => setExiting(true), TOTAL_DURATION_MS - 720),
      window.setTimeout(() => {
        setVisible(false);
        setExiting(false);
      }, TOTAL_DURATION_MS)
    );
  }, [clearScheduled, dismiss]);

  // Trigger automatically once after login & subscribe to manual replay event
  useEffect(() => {
    const checkPending = () => {
      try {
        if (window.sessionStorage.getItem(MIZAN_BOOT_KEY) === "1") {
          window.sessionStorage.removeItem(MIZAN_BOOT_KEY);
          startSequence();
        }
      } catch {
        // Ignore storage errors
      }
    };

    const initId = window.setTimeout(checkPending, 60);
    const onReplay = () => startSequence();
    window.addEventListener("mizan:boot", onReplay);

    return () => {
      window.clearTimeout(initId);
      window.removeEventListener("mizan:boot", onReplay);
      clearScheduled();
    };
  }, [startSequence, clearScheduled]);

  // Lock page scroll + allow Escape key to skip cleanly
  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible, dismiss]);

  if (!visible) return null;

  const actLabel =
    act === 1
      ? "PHASE 01 · NEURAL WAKE"
      : act === 2
        ? "PHASE 02 · SCHEMA ALIGNMENT"
        : act === 3
          ? "PHASE 03 · ENGINE CALIBRATION"
          : "PHASE 04 · OBSERVATORY READY";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mizan AI boot animation"
      className={`mizan-boot-overlay no-print fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#020612] px-4 text-center ${
        exiting ? "mizan-boot-iris-out" : ""
      }`}
    >
      {/* Ambient aurora volumetric wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(34,211,238,0.2) 0%, rgba(99,102,241,0.14) 32%, rgba(168,85,247,0.08) 54%, rgba(2,6,18,0) 76%)",
        }}
      />

      {/* Perspective 2090 horizon grid floor */}
      <div aria-hidden="true" className="mizan-boot-grid pointer-events-none" />

      {/* Subtle horizontal scan beam */}
      <div aria-hidden="true" className="mizan-boot-scanline pointer-events-none" />

      {/* Top status bar & Skip button */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 sm:px-8 py-5 z-20">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/25 bg-[#061124]/80 px-3 py-1 font-mono text-[10px] tracking-[0.2em] text-cyan-200 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
          <span>{actLabel}</span>
        </div>

        <button
          type="button"
          onClick={dismiss}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 font-mono text-[11px] font-medium text-slate-200 backdrop-blur-md hover:border-cyan-300/60 hover:bg-cyan-500/15 hover:text-white transition-all cursor-pointer"
        >
          <span>Skip Intro</span>
          <FastForward className="h-3 w-3" />
          <kbd className="hidden sm:inline rounded bg-white/10 px-1 py-0.5 text-[9px] text-slate-300">
            ESC
          </kbd>
        </button>
      </div>

      {/* Central Cinematic Stage */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
        {/* Emblem + rotating observatory astrolabe rings + floating CSV column chips */}
        <div className="relative flex h-52 sm:h-60 w-full items-center justify-center">
          {/* Concentric astrolabe rings */}
          <svg
            aria-hidden="true"
            viewBox="0 0 260 260"
            className="mizan-boot-ring-outer pointer-events-none absolute h-56 w-56 sm:h-64 sm:w-64 opacity-55"
          >
            <circle
              cx="130"
              cy="130"
              r="118"
              fill="none"
              stroke="url(#bootRingA)"
              strokeWidth="1"
              strokeDasharray="10 12 2 10"
            />
            <circle
              cx="130"
              cy="130"
              r="92"
              fill="none"
              stroke="#a855f7"
              strokeOpacity="0.45"
              strokeWidth="0.9"
              strokeDasharray="24 14"
            />
            <defs>
              <linearGradient id="bootRingA" x1="0" y1="0" x2="260" y2="260">
                <stop offset="0%" stopColor="#22d3ee" />
                <stop offset="50%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#34d399" />
              </linearGradient>
            </defs>
          </svg>

          <svg
            aria-hidden="true"
            viewBox="0 0 260 260"
            className="mizan-boot-ring-inner pointer-events-none absolute h-40 w-40 sm:h-48 sm:w-48 opacity-65"
          >
            <circle
              cx="130"
              cy="130"
              r="68"
              fill="none"
              stroke="#34d399"
              strokeOpacity="0.5"
              strokeWidth="0.8"
              strokeDasharray="4 8"
            />
            <path
              d="M130 46L134 52L130 58L126 52Z M130 202L134 208L130 214L126 208Z M46 130L52 126L58 130L52 134Z M202 130L208 126L214 130L208 134Z"
              fill="#67e8f9"
              opacity="0.7"
            />
          </svg>

          {/* Neural filament beams connecting holographic chips to logo (Act 2+) */}
          {act >= 2 && (
            <svg
              aria-hidden="true"
              viewBox="0 0 560 200"
              className="pointer-events-none absolute hidden sm:block h-48 w-full"
            >
              <path
                d="M115 58 C185 58 205 100 250 100"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="1.4"
                strokeOpacity="0.6"
                className="mizan-boot-filament"
              />
              <path
                d="M115 142 C185 142 205 100 250 100"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.4"
                strokeOpacity="0.55"
                className="mizan-boot-filament"
              />
              <path
                d="M445 58 C375 58 355 100 310 100"
                fill="none"
                stroke="#a855f7"
                strokeWidth="1.4"
                strokeOpacity="0.6"
                className="mizan-boot-filament"
              />
              <path
                d="M445 142 C375 142 355 100 310 100"
                fill="none"
                stroke="#34d399"
                strokeWidth="1.4"
                strokeOpacity="0.6"
                className="mizan-boot-filament"
              />
            </svg>
          )}

          {/* 4 Floating Holographic CSV Column Chips (Act 2–4) */}
          {act >= 2 && (
            <>
              <div className="pointer-events-none absolute left-0 top-6 hidden sm:flex flex-col gap-8">
                {HOLO_COLUMNS.filter((c) => c.side === "left").map((chip) => (
                  <div
                    key={chip.col}
                    style={{ animationDelay: chip.delay }}
                    className={`mizan-boot-chip-left rounded-xl border px-3 py-1.5 text-left font-mono backdrop-blur-md shadow-lg ${chip.color}`}
                  >
                    <div className="text-[11px] font-bold text-white leading-tight">
                      {chip.col}
                    </div>
                    <div className="text-[9px] tracking-wider opacity-85">
                      {chip.meta}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pointer-events-none absolute right-0 top-6 hidden sm:flex flex-col gap-8">
                {HOLO_COLUMNS.filter((c) => c.side === "right").map((chip) => (
                  <div
                    key={chip.col}
                    style={{ animationDelay: chip.delay }}
                    className={`mizan-boot-chip-right rounded-xl border px-3 py-1.5 text-right font-mono backdrop-blur-md shadow-lg ${chip.color}`}
                  >
                    <div className="text-[11px] font-bold text-white leading-tight">
                      {chip.col}
                    </div>
                    <div className="text-[9px] tracking-wider opacity-85">
                      {chip.meta}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Hero Mizan AI emblem jewel */}
          <div
            className={`mizan-boot-logo relative flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-[30px] border bg-gradient-to-br from-[#06142a] via-[#0b1b3a] to-[#1f1045] transition-all duration-700 ${
              act === 4
                ? "border-emerald-300/75 shadow-[0_0_80px_rgba(52,211,153,0.45),0_0_40px_rgba(34,211,238,0.3)] scale-105"
                : "border-cyan-300/50 shadow-[0_0_64px_rgba(34,211,238,0.35),0_0_32px_rgba(168,85,247,0.28)]"
            }`}
          >
            <MizanLogo size={68} title="Mizan AI emblem" />
          </div>
        </div>

        {/* Brand Wordmark / Act 4 Personalized Welcome */}
        <div className="mt-2 min-h-[76px] space-y-1.5">
          {act < 4 ? (
            <div key="wordmark" className="mizan-boot-rise space-y-1">
              <div className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                Mizan{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-400 bg-clip-text text-transparent">
                  AI
                </span>
              </div>
              <div className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.28em] text-cyan-200/80">
                Kamus · Data Observatory · 2090 Edition
              </div>
            </div>
          ) : (
            <div key="welcome" className="mizan-boot-rise space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Workspace Synchronized
              </div>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                <BootGreetingText
                  clerkConfigured={clerkConfigured}
                  className="bg-gradient-to-r from-white via-cyan-100 to-emerald-200 bg-clip-text text-transparent"
                />
              </h2>
            </div>
          )}
        </div>

        {/* Segmented Progress Bar (0 -> 100%) */}
        <div className="mt-6 w-full max-w-md space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-widest text-slate-400">
            <span>INITIALIZING OBSERVATORY</span>
            <span className="tabular-nums text-cyan-200 font-semibold">
              {Math.round(progress)}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
            <div
              style={{ width: `${progress}%` }}
              className={`h-full rounded-full transition-[background] duration-500 ${
                act === 4
                  ? "bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 shadow-[0_0_16px_rgba(52,211,153,0.7)]"
                  : "bg-gradient-to-r from-cyan-400 via-indigo-400 to-violet-400 shadow-[0_0_14px_rgba(34,211,238,0.65)]"
              }`}
            />
          </div>
        </div>

        {/* 4 Live Boot Engine Checklist Rows */}
        <div className="mt-5 grid w-full max-w-lg grid-cols-1 sm:grid-cols-2 gap-2 text-left font-mono">
          {BOOT_STAGES.map((stage, i) => {
            const done = completedCount > i;
            return (
              <div
                key={stage.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[10px] transition-all duration-300 ${
                  done
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-100"
                    : "border-white/10 bg-white/[0.03] text-slate-500"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold tracking-wider truncate">
                    {stage.label}
                  </div>
                  <div className="text-[9px] opacity-70 truncate">
                    {stage.detail}
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                    done
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-white/5 text-slate-500"
                  }`}
                >
                  {done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  {done ? stage.status : "WAIT"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle footer note */}
      <div className="absolute bottom-5 inset-x-0 text-center font-mono text-[10px] tracking-[0.22em] text-slate-500">
        DATASET PROFILING &amp; AUTOMATIC DATA DICTIONARY GENERATOR
      </div>
    </div>
  );
}
