"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileUp,
  Info,
  Loader2,
  Radar,
  ShieldCheck,
  Sparkles,
  Table2,
  Terminal,
} from "lucide-react";
import { useDataset, SAMPLE_DATASETS } from "@/components/DatasetContext";
import { KpiCard } from "@/components/KpiCard";

const SECTION_CARDS = [
  {
    href: "/upload",
    title: "Dataset Upload",
    desc: "Drag-and-drop CSV parser with live validation.",
    icon: FileUp,
    code: "01",
    iconWrap: "bg-cyan-500/15 text-cyan-300 ring-cyan-400/30",
  },
  {
    href: "/profile",
    title: "Dataset Profile",
    desc: "Schema topology, quality scores & charts.",
    icon: BarChart3,
    code: "02",
    iconWrap: "bg-sky-500/15 text-sky-300 ring-sky-400/30",
  },
  {
    href: "/dictionary",
    title: "Data Dictionary",
    desc: "Search, sort & inline-edit field metadata.",
    icon: BookOpen,
    code: "03",
    iconWrap: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  },
  {
    href: "/insights",
    title: "AI Insights",
    desc: "Privacy-redacted Gemini summaries & fixes.",
    icon: Sparkles,
    code: "04",
    iconWrap: "bg-violet-500/15 text-violet-300 ring-violet-400/30",
  },
  {
    href: "/export",
    title: "Export Reports",
    desc: "JSON, CSV, Markdown & print-ready PDF.",
    icon: Download,
    code: "05",
    iconWrap: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
  },
  {
    href: "/docs",
    title: "API Documentation",
    desc: "REST v1, OpenAPI 3.1 & live console.",
    icon: Code2,
    code: "06",
    iconWrap: "bg-slate-500/20 text-slate-200 ring-slate-400/30",
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Ingest & Validate",
    detail: "Quotes, BOM & endings",
    dot: "bg-cyan-400 shadow-[0_0_8px_#22d3ee]",
  },
  {
    step: "02",
    title: "Statistical Scan",
    detail: "Types, nulls & duplicates",
    dot: "bg-sky-400 shadow-[0_0_8px_#38bdf8]",
  },
  {
    step: "03",
    title: "Data Dictionary",
    detail: "Offline rules & edits",
    dot: "bg-emerald-400 shadow-[0_0_8px_#34d399]",
  },
  {
    step: "04",
    title: "Gemini Enrichment",
    detail: "Redacted AI insights",
    dot: "bg-violet-400 shadow-[0_0_8px_#a78bfa]",
  },
];

export default function OverviewPage() {
  const router = useRouter();
  const { profile, isSampleData, loadingSample, loadSampleDataset } =
    useDataset();

  const handleTrySample = async (
    sampleId: "ecommerce" | "students" = "ecommerce"
  ) => {
    const ok = await loadSampleDataset(sampleId);
    if (ok) {
      router.push("/profile");
    }
  };

  return (
    <div className="space-y-8">
      {/* Xenotech Observatory Hero */}
      <section className="xeno-card rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-[#071226]/90 via-[#08152d]/85 to-[#120e2e]/85 p-6 sm:p-9 shadow-[0_0_60px_rgba(34,211,238,0.08)] backdrop-blur-xl">
        <div className="hero-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_75%)]" />

        {/* Concentric rotating alien glyph rings */}
        <svg
          aria-hidden="true"
          viewBox="0 0 320 320"
          className="xeno-spin-slow pointer-events-none absolute -right-20 -top-16 h-80 w-80 opacity-30 hidden sm:block"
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

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
              <span className="xeno-beacon h-1.5 w-1.5 rounded-full bg-cyan-300" />
              Mizan · Kamus Observatory
            </div>

            <h2 className="xeno-glitch-hover text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-white leading-[1.08]">
              Dataset Profiling &amp;{" "}
              <span className="bg-gradient-to-r from-[var(--xeno-a)] via-[var(--xeno-c)] to-[var(--xeno-b)] bg-clip-text text-transparent">
                Automatic Data Dictionary
              </span>{" "}
              Generator
            </h2>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Deterministic CSV profiling and auto-generated data dictionaries —
              enriched with privacy-redacted{" "}
              <strong className="text-cyan-200 font-semibold">Gemini AI</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/upload"
                className="xeno-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                <FileUp className="h-4 w-4" />
                Upload Dataset
              </Link>
              <button
                type="button"
                onClick={() => handleTrySample("ecommerce")}
                disabled={loadingSample}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-[#081224]/85 px-5 py-2.5 text-sm font-semibold text-cyan-100 hover:border-cyan-300/70 hover:bg-cyan-500/15 hover:shadow-[0_0_22px_rgba(34,211,238,0.22)] disabled:opacity-60 transition-all duration-300 active:scale-[0.98]"
              >
                {loadingSample ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                )}
                {loadingSample ? "Loading..." : "Try Sample Dataset"}
              </button>
              <Link
                href="/about"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-300 hover:text-[var(--xeno-a)] transition-colors"
              >
                <Info className="h-4 w-4" />
                About
              </Link>
            </div>

            {/* Minimal interactive controls */}
            <div className="flex flex-wrap items-center gap-2 pt-2 font-mono text-[10px] tracking-wider">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("xeno:pulse"))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(var(--xeno-a-rgb),0.32)] bg-[rgba(var(--xeno-a-rgb),0.1)] px-2.5 py-1 font-semibold text-[var(--xeno-a)] hover:bg-[rgba(var(--xeno-a-rgb),0.2)] hover:text-white transition-all duration-300 active:scale-[0.97]"
              >
                <Radar className="h-3 w-3" />
                Pulse Matrix
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("xeno:open-deck"))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(var(--xeno-b-rgb),0.32)] bg-[rgba(var(--xeno-b-rgb),0.1)] px-2.5 py-1 font-semibold text-[var(--xeno-b)] hover:bg-[rgba(var(--xeno-b-rgb),0.2)] hover:text-white transition-all duration-300 active:scale-[0.97]"
              >
                <Terminal className="h-3 w-3" />
                Ctrl+K
              </button>
            </div>
          </div>

          {/* Right-side Orbital Pipeline Deck */}
          <div className="lg:col-span-5">
            <div className="xeno-card xeno-tilt rounded-2xl border border-cyan-400/25 bg-[#050d1e]/85 p-5 shadow-[0_14px_40px_rgba(2,6,23,0.65)] backdrop-blur-xl space-y-3">
              <div className="flex items-center justify-between border-b border-cyan-400/15 pb-3">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-cyan-200">
                  Analysis Pipeline
                </span>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  OFFLINE-FIRST
                </span>
              </div>
              <div className="space-y-2.5">
                {PIPELINE_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="group flex items-start gap-3 rounded-xl border border-cyan-400/10 bg-[#09152b]/75 px-3 py-2.5 transition-all hover:border-cyan-400/40 hover:bg-cyan-500/10"
                  >
                    <span className="font-mono text-[11px] font-bold text-cyan-400/70 pt-0.5">
                      {item.step}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                        <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {item.detail}
                      </div>
                    </div>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400/80 shrink-0 mt-0.5" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active dataset snapshot OR clearly labeled sample preview metrics */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-xs uppercase tracking-widest font-semibold text-cyan-200/90">
            {profile ? "Active Dataset Telemetry" : "Example Output Snapshot"}
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold border ${
              profile && !isSampleData
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                : "bg-amber-500/10 text-amber-300 border-amber-400/30"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                profile && !isSampleData ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {profile
              ? isSampleData
                ? `SAMPLE: ${profile.datasetName}`
                : `UPLOADED: ${profile.datasetName}`
              : "Illustrative Sample Data (ecommerce_sales.csv)"}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Quality Score"
            value={
              profile ? (
                <>
                  {profile.quality.overallScore}
                  <span className="text-sm font-medium text-slate-400 ml-0.5">
                    /100
                  </span>
                </>
              ) : (
                <>
                  93.4
                  <span className="text-sm font-medium text-slate-400 ml-0.5">
                    /100
                  </span>
                </>
              )
            }
            helper={
              profile
                ? `Grade ${profile.quality.grade} • computed live`
                : "Grade A • sample CSV"
            }
            accent="indigo"
            icon={ShieldCheck}
          />
          <KpiCard
            label="Rows & Columns"
            value={
              profile ? `${profile.rowCount} × ${profile.columnCount}` : "20 × 11"
            }
            helper={profile ? "Parsed in browser" : "Sample CSV shape"}
            icon={Table2}
          />
          <KpiCard
            label="Missing Cells"
            value={profile ? profile.missingCells : 12}
            helper={
              profile
                ? `${profile.missingPct}% of all cells`
                : "5.5% of sample cells"
            }
            accent="amber"
            icon={AlertTriangle}
          />
          <KpiCard
            label="Duplicate Rows"
            value={profile ? profile.duplicateRowCount : 2}
            helper={
              profile
                ? `${profile.duplicateRowPct}% of rows`
                : "10% in sample CSV"
            }
            accent="rose"
            icon={Copy}
          />
        </div>
      </section>

      {/* Command Modules Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="font-mono text-xs uppercase tracking-widest font-semibold text-cyan-200/90">
            Command Modules
          </h3>
          <span className="font-mono text-[11px] text-slate-400">
            06 SYSTEMS READY
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SECTION_CARDS.map(({ href, title, desc, icon: Icon, code, iconWrap }) => (
            <Link
              key={href}
              href={href}
              className="xeno-card xeno-tilt group rounded-2xl border border-cyan-400/20 bg-[#081224]/75 p-5 backdrop-blur-xl shadow-[0_8px_28px_rgba(2,6,23,0.45)] hover:border-cyan-300/55 hover:shadow-[0_0_32px_rgba(34,211,238,0.16)] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 transition-transform duration-200 group-hover:scale-105 ${iconWrap}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-[10px] tracking-widest text-slate-500 group-hover:text-cyan-300 transition-colors">
                    {code}
                  </span>
                </div>
                <h4 className="mt-4 text-sm font-bold text-slate-100 group-hover:text-cyan-200 transition-colors">
                  {title}
                </h4>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  {desc}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Launch
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Sample datasets quick picker */}
      <section className="xeno-card rounded-2xl border border-cyan-400/20 bg-[#081224]/75 p-5 sm:p-6 backdrop-blur-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-100">Sample Datasets</h3>
          <span className="rounded-full bg-cyan-500/10 border border-cyan-400/25 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            Instant Demo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {SAMPLE_DATASETS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => handleTrySample(s.id)}
              disabled={loadingSample}
              className="xeno-card xeno-tilt group flex items-start justify-between gap-3 rounded-xl border border-cyan-400/20 bg-[#060f20]/80 p-4 text-left hover:border-cyan-300/60 hover:shadow-[0_0_24px_rgba(34,211,238,0.16)] disabled:opacity-60"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-100 group-hover:text-cyan-200">
                    {s.label}
                  </span>
                  <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    {s.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {s.hint}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-1 transition-all shrink-0 mt-1" />
            </button>
          ))}
        </div>
      </section>

      {/* Architecture highlight */}
      <section className="xeno-card rounded-2xl border border-violet-400/25 bg-gradient-to-r from-[#071428]/90 via-[#0b1330]/90 to-[#190e36]/90 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_0_40px_rgba(139,92,246,0.12)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 ring-1 ring-violet-400/40 text-violet-300 shadow-[0_0_18px_rgba(167,139,250,0.25)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              Deterministic Math · Privacy-Safe AI · Scoped API
            </h3>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed max-w-xl">
              TypeScript computes exact stats; Gemini receives only redacted summaries.
            </p>
          </div>
        </div>
        <Link
          href="/api-keys"
          className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 px-4 py-2 text-xs font-semibold text-violet-100 shrink-0 transition-all hover:shadow-[0_0_20px_rgba(167,139,250,0.3)]"
        >
          Manage API Keys
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </div>
  );
}
