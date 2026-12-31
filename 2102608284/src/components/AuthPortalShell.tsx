"use client";

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Terminal,
} from "lucide-react";
import { GlassyOtpPortal } from "./GlassyOtpPortal";

const PIPELINE_HIGHLIGHTS = [
  {
    step: "01",
    title: "Ingest & Validate CSV",
    detail: "Quotes, BOM & size check",
    dot: "bg-cyan-400 shadow-[0_0_8px_#22d3ee]",
  },
  {
    step: "02",
    title: "Exact Statistical Scan",
    detail: "Types, missing % & charts",
    dot: "bg-sky-400 shadow-[0_0_8px_#38bdf8]",
  },
  {
    step: "03",
    title: "Auto Data Dictionary",
    detail: "Offline rules & live edits",
    dot: "bg-emerald-400 shadow-[0_0_8px_#34d399]",
  },
  {
    step: "04",
    title: "Gemini AI Synthesis",
    detail: "Redacted summaries & fixes",
    dot: "bg-violet-400 shadow-[0_0_8px_#a78bfa]",
  },
];

interface AuthPortalShellProps {
  mode: "sign-in" | "sign-up";
  clerkConfigured: boolean;
}

/**
 * Full-screen 2090 Xenotech Observatory authentication portal matching the app
 * starting page (/). Uses a dedicated overflow-hidden decorative layer so Clerk
 * popovers, OTP menus, and CAPTCHA frames are NEVER clipped by the card border.
 */
export function AuthPortalShell({ mode, clerkConfigured }: AuthPortalShellProps) {
  const isSignUp = mode === "sign-up";

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <section className="relative rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#071226]/92 via-[#08152d]/88 to-[#120e2e]/88 p-6 sm:p-10 shadow-[0_0_60px_rgba(34,211,238,0.12)] backdrop-blur-xl">
        {/* Decorative clipped background layer (keeps Clerk popovers unclipped!) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
          <div className="hero-grid absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_75%)]" />
          <svg
            aria-hidden="true"
            viewBox="0 0 320 320"
            className="xeno-spin-slow absolute -right-20 -top-16 h-80 w-80 opacity-30 hidden sm:block"
          >
            <circle
              cx="160"
              cy="160"
              r="142"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="0.8"
              strokeDasharray="6 10"
            />
            <circle
              cx="160"
              cy="160"
              r="108"
              fill="none"
              stroke="#a78bfa"
              strokeWidth="0.8"
              strokeDasharray="24 14 4 14"
            />
            <circle
              cx="160"
              cy="160"
              r="72"
              fill="none"
              stroke="#34d399"
              strokeWidth="0.6"
              strokeDasharray="2 6"
            />
          </svg>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left side — identical branding & pipeline hero as starting page */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-500/12 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-cyan-200">
              <span className="xeno-beacon h-1.5 w-1.5 rounded-full bg-cyan-300" />
              {isSignUp
                ? "Mizan · Create Account"
                : "Mizan · Secure Access Portal"}
            </div>

            <h1 className="xeno-glitch-hover text-3xl sm:text-4xl lg:text-[40px] font-extrabold tracking-tight text-white leading-[1.08]">
              Dataset Profiling &amp;{" "}
              <span className="bg-gradient-to-r from-[var(--xeno-a)] via-[var(--xeno-c)] to-[var(--xeno-b)] bg-clip-text text-transparent">
                Automatic Data Dictionary
              </span>{" "}
              Generator
            </h1>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-md">
              {isSignUp
                ? "Create an account to profile datasets and enrich dictionaries with Gemini AI."
                : "Sign in to access profiling, topology maps, dictionaries, and AI insights."}
            </p>

            {/* Pipeline highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {PIPELINE_HIGHLIGHTS.map((item) => (
                <div
                  key={item.step}
                  className="flex items-start gap-2.5 rounded-xl border border-cyan-400/20 bg-[#09152b]/82 px-3 py-2.5"
                >
                  <span className="font-mono text-[10px] font-bold text-cyan-300 pt-0.5">
                    {item.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${item.dot}`}
                      />
                      <span>{item.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {item.detail}
                    </div>
                  </div>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[10px] tracking-wider">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200 hover:border-cyan-300/60 hover:text-white transition-all"
              >
                Explore Overview
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Right side — Glassy OTP V15 Morphing Authentication Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            {clerkConfigured ? (
              <GlassyOtpPortal mode={mode} />
            ) : (
              <div className="glass-card glass-card--stable w-full max-w-md rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-cyan-400/20 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-400/35 text-cyan-300">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        {isSignUp ? "Create Account" : "Sign In"}
                      </div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                        Awaiting Clerk Keys
                      </div>
                    </div>
                  </div>
                  <KeyRound className="h-4 w-4 text-amber-300 shrink-0" />
                </div>

                <p className="text-xs text-slate-200 leading-relaxed">
                  Clerk authentication and route protection (
                  <code className="font-mono">src/proxy.ts</code>) are installed
                  and ready. Link your Clerk app via the CLI to activate live
                  sign-in here:
                </p>

                <div className="rounded-xl border border-cyan-400/25 bg-[#020612] p-3.5 space-y-2 font-mono text-[11px] text-cyan-200">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-slate-300">
                    <Terminal className="h-3 w-3 text-cyan-300" />
                    Run in PowerShell
                  </div>
                  <pre className="whitespace-pre-wrap leading-relaxed !p-0 !border-0 !bg-transparent text-emerald-300">
{`clerk auth login
cd "C:\\Users\\HP\\.gemini\\antigravity\\scratch\\data-dictionary-app"
clerk init`}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <Link
                    href={isSignUp ? "/sign-in" : "/sign-up"}
                    className="text-xs font-semibold text-cyan-300 hover:text-white"
                  >
                    {isSignUp
                      ? "Already have an account? Sign In"
                      : "Need an account? Sign Up"}
                  </Link>
                  <Link
                    href="/"
                    className="xeno-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    Open Overview
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
