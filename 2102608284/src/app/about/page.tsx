import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Code2,
  Cpu,
  Layers,
  Sparkles,
  Target,
} from "lucide-react";
import { MizanLogo } from "@/components/MizanLogo";
import { SubmissionToolkit } from "@/components/SubmissionToolkit";

export default function AboutProjectPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      {/* Title & Problem Statement */}
      <section className="xeno-card rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-indigo-700">
            BTIN135 · CIA-2/3 Generative AI Project
          </div>
          <div className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-mono font-semibold text-emerald-700">
            Mohd Husainul Haque · USN 2102608284
          </div>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Dataset Profiling and Automatic Data Dictionary Generator
        </h2>

        <div className="pt-1 space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Problem Statement
          </h3>
          <p className="text-sm text-slate-600 leading-relaxed">
            Raw CSV datasets are frequently shared without documentation, hiding
            missing values, duplicate rows, inconsistent formats, mixed types, and
            unclear column names. Writing accurate data dictionaries manually is
            slow and error-prone, while passing raw files directly to an LLM risks
            hallucinated statistics and unnecessary exposure of personal data.
          </p>
        </div>
      </section>

      {/* Brand Identity & Logo Etymology */}
      <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/35 bg-gradient-to-br from-[#06142a] via-[#0a1a38] to-[#1e1042] shadow-[0_0_24px_rgba(34,211,238,0.28)]">
          <MizanLogo size={46} title="Mizan AI — 8-pointed star and precision balance scale" />
        </div>
        <div className="space-y-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <div className="font-semibold text-slate-900">
            Brand Identity: Mizan AI{" "}
            <span className="font-normal text-slate-500">
              (ميزان · <em className="not-italic">mizan</em>)
            </span>
          </div>
          <p className="text-xs leading-relaxed">
            <strong>Mizan</strong> (Arabic <span dir="rtl">ميزان</span>, Turkish{" "}
            <em>mizan</em>) means <strong>scale, balance, or precision measure</strong>{" "}
            — and in Turkish finance/data work, a <strong>trial balance summary</strong>.{" "}
            <strong>Kamus</strong> (Arabic <span dir="rtl">قاموس</span>, Turkish{" "}
            <em>kamus</em>) means <strong>dictionary / vast ocean</strong>. The app
            mark forms a bold open-book <strong>&ldquo;M&rdquo;</strong>{" "}
            (<em>Mizan / Kamus</em>) topped with a horizontal balance beam anchored
            by an emerald diamond fulcrum — weighing a cyan data orb (raw CSV)
            against a violet 4-point AI spark (Gemini enrichment).
          </p>
        </div>
      </section>

      {/* Live CIA-2/3 Requirement Verification Matrix */}
      <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-900">
            CIA-2/3 Rubric Quick-Jump (20 Marks)
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            Faculty Review Ready
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {[
            { href: "/upload", num: "01", title: "CSV Upload & Profiling", detail: "Upload, validate & inspect" },
            { href: "/profile", num: "02", title: "Stats, Charts & Correlation", detail: "Pearson r, topology & KPIs" },
            { href: "/insights", num: "03", title: "Direct Gemini AI", detail: "Redacted @google/genai calls" },
            { href: "/export", num: "04", title: "Clean CSV, SQL & Pandas", detail: "6 export formats + re-profiler" },
            { href: "/api-keys", num: "05", title: "API Key Auth & Scopes", detail: "SHA-256 keys & rate limits" },
            { href: "/docs", num: "06", title: "OpenAPI 3.1 Docs", detail: "Live REST sandbox & specs" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 hover:border-indigo-300 transition-colors"
            >
              <span className="font-mono text-[10px] font-bold text-indigo-600 pt-0.5">
                {item.num}
              </span>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">{item.title}</div>
                <div className="text-[11px] text-slate-500">{item.detail}</div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Submission Toolkit: Guided Demo Launcher, Google Sheet Links & Handwritten Report Draft */}
      <SubmissionToolkit />

      {/* Project Objectives */}
      <section className="xeno-card rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Target className="h-4 w-4 text-indigo-600" />
          Project Objectives
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
          <li>• Parse real CSV files safely with clear validation errors.</li>
          <li>• Compute exact, reproducible column &amp; dataset quality stats.</li>
          <li>• Visualize missingness, types, distributions &amp; completeness.</li>
          <li>• Generate a deterministic, editable data dictionary offline.</li>
          <li>• Enrich descriptions &amp; anomaly explanations with Gemini AI.</li>
          <li>• Export JSON/CSV/Markdown/PDF reports &amp; expose documented REST APIs.</li>
        </ul>
      </section>

      {/* Core Architecture Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Cpu className="h-4 w-4 text-indigo-600" />
            How Dataset Profiling Works
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            A standalone, deterministic TypeScript engine parses CSVs via PapaParse
            (handling quoted commas, escaped quotes, BOM, and CRLF/LF/CR endings).
            For each column it infers type (<code className="font-mono">integer</code>,{" "}
            <code className="font-mono">float</code>,{" "}
            <code className="font-mono">boolean</code>,{" "}
            <code className="font-mono">date</code>,{" "}
            <code className="font-mono">email</code>,{" "}
            <code className="font-mono">url</code>,{" "}
            <code className="font-mono">categorical</code>,{" "}
            <code className="font-mono">mixed</code>,{" "}
            <code className="font-mono">text</code>,{" "}
            <code className="font-mono">empty</code>) and computes exact missing %,
            unique/repeated counts, numeric stats (population σ), date ranges, text
            lengths, constant/mixed flags, and duplicate rows.
          </p>
        </section>

        <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            How Gemini Contributes
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Using the official <code className="font-mono">@google/genai</code> SDK
            and structured JSON output (<code className="font-mono">responseSchema</code>)
            on the server, Gemini (<code className="font-mono">gemini-3.5-flash-lite</code>)
            receives <strong>only compact, redacted column summaries</strong> — never
            raw personal emails, names, or full CSV rows. It suggests business-friendly
            field names, descriptions, domain summaries, cleaning actions, and
            plain-language anomaly explanations.
          </p>
        </section>

        <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BookOpen className="h-4 w-4 text-emerald-600" />
            Data Dictionary Generation
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Every column automatically receives an offline, rule-based entry with
            original name, suggested readable name, inferred type, example values,
            missing %, unique count, identifier candidacy check, and validation
            observations. The UI and exports explicitly distinguish{" "}
            <strong>measured facts</strong> from <strong>inferred descriptions</strong>{" "}
            (<code className="font-mono">deterministic</code>,{" "}
            <code className="font-mono">gemini_ai</code>, or{" "}
            <code className="font-mono">user_edited</code>).
          </p>
        </section>

        <section className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="h-4 w-4 text-indigo-600" />
            Technology Stack
          </div>
          <ul className="text-xs text-slate-600 space-y-1 leading-relaxed">
            <li>• <strong>Frontend &amp; API:</strong> Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4</li>
            <li>• <strong>Data &amp; Charts:</strong> PapaParse, Zod, Recharts, Lucide Icons</li>
            <li>• <strong>Generative AI:</strong> Google Gemini API (<code className="font-mono">@google/genai</code>)</li>
            <li>• <strong>Authentication:</strong> Clerk (sign-in/sign-up, OAuth, OTP) + SHA-256 scoped API keys</li>
            <li>• <strong>Persistence &amp; Hosting:</strong> Supabase Postgres &amp; Vercel (free tiers)</li>
            <li>• <strong>Testing:</strong> Node.js built-in test runner (<code className="font-mono">npm test</code>)</li>
          </ul>
        </section>
      </div>

      {/* Honest Limitations */}
      <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-2.5 text-amber-950">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="h-4 w-4 text-amber-700" />
          Known Limitations &amp; Review Status
        </div>
        <ul className="text-xs text-amber-900 space-y-1.5 leading-relaxed">
          <li>
            • <strong>Heuristic quality score:</strong> The 0–100 score is a weighted
            estimate (<code className="font-mono">0.55×Completeness + 0.25×Uniqueness + 0.20×Consistency</code>),
            not a domain-specific validity audit.
          </li>
          <li>
            • <strong>External credentials required for live AI &amp; storage:</strong>{" "}
            Live Gemini insights require <code className="font-mono">GEMINI_API_KEY</code>{" "}
            (subject to free-tier rate limits and a 20s timeout); saved history and API
            keys require Supabase Postgres.
          </li>
          <li>
            • <strong>File size limits:</strong> Browser CSV parsing supports up to
            25 MB (default 10 MB); external API routes enforce a 4 MB CSV body limit to
            match Vercel serverless limits.
          </li>
          <li>
            • <strong>External API checkpoint:</strong> Scoped API key authentication
            and authorization must complete faculty review with live credentials before
            external access is enabled (see{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">API_CHECKPOINT.md</code>).
          </li>
        </ul>
      </section>

      {/* Footer CTA */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-medium text-slate-800">
          Ready to explore the live workspace or API contract?
        </span>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/docs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Code2 className="h-3.5 w-3.5" />
            API Documentation
          </Link>
          <Link
            href="/upload"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Upload a Dataset
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
