"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  Printer,
  Sheet,
} from "lucide-react";
import { useDataset } from "./DatasetContext";

const SUBMISSION_FIELDS = [
  { label: "Student Name", value: "Mohd Husainul Haque" },
  { label: "USN", value: "2102608284" },
  {
    label: "Project Title",
    value: "Dataset Profiling and Automatic Data Dictionary Generator (Mizan AI)",
  },
  { label: "Live Vercel URL", value: "https://data-dictionary-app-eta.vercel.app" },
  {
    label: "University PR #12",
    value: "https://github.com/kamathn-blr/GenAI-CIA2-3-2026Batch/pull/12",
  },
  {
    label: "Personal Repo",
    value: "https://github.com/mohdhusainnulhaque/GEN-AI-PROJECT",
  },
] as const;

const HANDWRITTEN_REPORT_DRAFT = `BTIN135 — Introduction to Generative AI Applications (CIA-2/3)
One-Page Handwritten Project Report Draft

Title: Dataset Profiling and Automatic Data Dictionary Generator (Mizan AI)
Student Name: Mohd Husainul Haque   |   USN: 2102608284
Live URL: https://data-dictionary-app-eta.vercel.app
GitHub PR: https://github.com/kamathn-blr/GenAI-CIA2-3-2026Batch/pull/12

1. Problem Statement
Raw CSV datasets often lack documentation and hide missing values, duplicates, mixed types, and invalid formats. Writing data dictionaries manually is slow, while sending raw CSVs directly to an LLM risks hallucinated statistics and privacy exposure.

2. Objectives
- Parse and validate real CSV files safely with clear error messages.
- Compute exact, deterministic column and dataset quality statistics.
- Visualize missingness, types, distributions, schema topology, and numeric correlations.
- Generate an offline, editable data dictionary separating measured facts from AI text.
- Enrich descriptions via direct Google Gemini API using privacy-redacted summaries.
- Export reports, schemas, and cleaned CSVs; expose documented, key-protected REST APIs.

3. Architecture & Technology Stack
Frontend/Backend: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
CSV & Validation: PapaParse, Zod   |   Charts: Recharts
Generative AI: Google Gemini API (@google/genai, gemini-3.5-flash-lite)
Auth & Security: Clerk (OAuth, OTP) + SHA-256 hashed, scoped API keys
Database & Hosting: Supabase Postgres (RLS enabled) & Vercel (Free Tier)

4. Key Features Implemented
- Deterministic Profiler: Detects 10 column types, missing %, unique/duplicate counts, numeric min/max/mean/median/stdDev, date ranges, duplicate rows, and Pearson r correlation matrix. Quality Score = 0.55*Completeness + 0.25*Uniqueness + 0.20*Consistency.
- Automatic Data Dictionary: Offline-first, searchable, sortable, inline-editable; preserves manual edits during Gemini enrichment.
- Direct Gemini Integration: Server-side structured JSON output (responseSchema), PII redaction, 20s timeout, graceful error fallback.
- Exports & Cleaner: Profile JSON, Dictionary CSV/JSON, Markdown/PDF report, PostgreSQL CREATE TABLE (.sql), Python pandas loader (.py), and One-Click CSV Cleaner with Live Re-Profiler.
- External API & Docs: /api/v1/* endpoints, OpenAPI 3.1 (/api/openapi.json), /docs sandbox, /api-keys portal (401/403/429/503 fail-closed, audit logs).

5. Verification & Results
- Automated tests: 30/30 passing (profiler, dictionary, exports, SQL/pandas, Pearson r, OpenAPI sync).
- Production build: 28/28 routes clean on Vercel with live Gemini, Supabase & Clerk.
- Demo result (ecommerce_sales.csv): 20x11 rows (2 duplicates, 93.4/100) cleaned live to 18x11 rows (0 duplicates, 95.8/100, 100% uniqueness).

6. Limitations & Future Scope
- Quality score is a heuristic indicator, not a domain validity audit.
- External API body limit is 4 MB (Vercel serverless limit); browser handles up to 25 MB.
- Gemini free-tier rate limits apply; external API checkpoint awaits formal faculty sign-off (API_CHECKPOINT.md).
- Future: Multi-file joins, Excel (.xlsx) ingestion, and scheduled drift alerts.`;

export function SubmissionToolkit() {
  const router = useRouter();
  const { loadSampleDataset, loadingSample } = useDataset();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showDraft, setShowDraft] = useState(false);

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleStartLiveDemo = async () => {
    const ok = await loadSampleDataset("ecommerce");
    if (ok) {
      router.push("/profile");
    }
  };

  const handleDownloadDraft = () => {
    const blob = new Blob([HANDWRITTEN_REPORT_DRAFT], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "2102608284-handwritten-report-draft.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const tsvSummary = SUBMISSION_FIELDS.map((f) => `${f.label}: ${f.value}`).join(
    "\n"
  );

  return (
    <section className="space-y-4">
      {/* Live Demo Launcher + Google Sheet Copy Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card A: Guided Live Demo */}
        <div className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Play className="h-4 w-4 text-cyan-400" />
              Guided Live Demo (93.4 → 95.8/100)
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              Ready Live
            </span>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <li>
              <strong>1.</strong> Click <strong>Launch Demo Dataset</strong> below
              to load <code className="font-mono">ecommerce_sales.csv</code> (20×11,
              2 duplicates, Quality Score <strong>93.4/100</strong>).
            </li>
            <li>
              <strong>2.</strong> On <code className="font-mono">/profile</code>,
              show the <strong>Pearson r Correlation Matrix</strong> &amp; Schema
              Topology.
            </li>
            <li>
              <strong>3.</strong> Open <code className="font-mono">/export</code> to
              show colorized <code className="font-mono">.sql</code> &amp;{" "}
              <code className="font-mono">.py</code> code tabs.
            </li>
            <li>
              <strong>4.</strong> Click <strong>Clean &amp; Re-Profile</strong> —
              watch the score jump live to <strong>95.8/100</strong> with{" "}
              <strong>0 duplicates</strong>!
            </li>
          </ol>
          <button
            type="button"
            onClick={handleStartLiveDemo}
            disabled={loadingSample}
            className="xeno-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            {loadingSample ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {loadingSample ? "Loading sample…" : "Launch Demo Dataset"}
          </button>
        </div>

        {/* Card B: Copy Links for Google Sheet Tracker */}
        <div className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sheet className="h-4 w-4 text-emerald-500" />
              Google Sheet Tracker Links
            </div>
            <button
              type="button"
              onClick={() => copyText("all", tsvSummary)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copiedKey === "all" ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <ClipboardCopy className="h-3 w-3" />
              )}
              {copiedKey === "all" ? "Copied All" : "Copy All"}
            </button>
          </div>
          <div className="space-y-1.5">
            {SUBMISSION_FIELDS.map((field) => (
              <div
                key={field.label}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-2">
                    {field.label}:
                  </span>
                  {field.value.startsWith("https://") ? (
                    <a
                      href={field.value}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:underline inline-flex items-center gap-1 truncate max-w-[230px] align-bottom"
                    >
                      <span className="truncate">{field.value.replace("https://", "")}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                  ) : (
                    <span className="font-medium text-slate-800">{field.value}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(field.label, field.value)}
                  className="shrink-0 text-slate-500 hover:text-indigo-600 p-1 cursor-pointer"
                  title={`Copy ${field.label}`}
                >
                  {copiedKey === field.label ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Card C: 1-Page Handwritten Report Draft */}
      <div className="xeno-card rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-violet-500" />
            One-Page Handwritten Report Draft (Due 15 Jan 2027)
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDraft((s) => !s)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {showDraft ? "Hide Draft" : "Preview Draft"}
            </button>
            <button
              type="button"
              onClick={() => copyText("draft", HANDWRITTEN_REPORT_DRAFT)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copiedKey === "draft" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <ClipboardCopy className="h-3.5 w-3.5" />
              )}
              {copiedKey === "draft" ? "Copied!" : "Copy Draft"}
            </button>
            <button
              type="button"
              onClick={handleDownloadDraft}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download .txt
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDraft(true);
                window.setTimeout(() => window.print(), 120);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Reference
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Copy this concise draft onto one physical sheet (both sides allowed) in
          your prescribed <code className="font-mono">GenAI - CIA - Report - Template.docx</code>{" "}
          format.
        </p>
        {showDraft && (
          <pre className="rounded-xl border border-cyan-400/25 bg-[#030916] p-4 text-[11px] sm:text-xs font-mono leading-relaxed text-slate-100 whitespace-pre-wrap overflow-auto max-h-[420px]">
            {HANDWRITTEN_REPORT_DRAFT}
          </pre>
        )}
      </div>
    </section>
  );
}
