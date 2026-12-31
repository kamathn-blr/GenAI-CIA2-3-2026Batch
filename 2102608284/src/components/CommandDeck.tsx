"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Code2,
  Database,
  Download,
  FileUp,
  Info,
  KeyRound,
  LayoutDashboard,
  Palette,
  Radar,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { useDataset } from "./DatasetContext";

export type SpectrumKey = "auto" | "matrix" | "crimson" | "solar" | "ultra";
export type GridIntensity = "normal" | "turbo";

export const SPECTRUM_OPTIONS: {
  key: SpectrumKey;
  label: string;
  swatch: string;
  hint: string;
}[] = [
  { key: "auto", label: "Prism", swatch: "from-cyan-400 via-pink-400 to-emerald-400", hint: "Multi-color 2090 matrix" },
  { key: "matrix", label: "Matrix", swatch: "from-green-400 via-emerald-400 to-lime-300", hint: "Classic breach green" },
  { key: "crimson", label: "Crimson", swatch: "from-rose-400 via-red-500 to-amber-400", hint: "Red-alert mainframe" },
  { key: "solar", label: "Solar", swatch: "from-amber-400 via-orange-400 to-violet-400", hint: "Quantum amber flare" },
  { key: "ultra", label: "Ultra", swatch: "from-violet-400 via-sky-400 to-pink-400", hint: "Hyper-synth nebula" },
];

interface CommandItem {
  id: string;
  group: string;
  code: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

interface CommandDeckProps {
  open: boolean;
  onClose: () => void;
  spectrum: SpectrumKey;
  onSelectSpectrum: (s: SpectrumKey) => void;
  gridMode: GridIntensity;
  onToggleGridMode: () => void;
}

export function CommandDeck({
  open,
  onClose,
  spectrum,
  onSelectSpectrum,
  gridMode,
  onToggleGridMode,
}: CommandDeckProps) {
  const router = useRouter();
  const { loadSampleDataset } = useDataset();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setQuery("");
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQuery("");
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const commands = useMemo<CommandItem[]>(() => {
    const closeDeck = () => {
      setQuery("");
      onClose();
    };

    const go = (href: string) => () => {
      router.push(href);
      closeDeck();
    };

    const list: CommandItem[] = [
      {
        id: "fx-pulse",
        group: "System FX",
        code: "SYS-01",
        label: "Trigger Matrix Scan Pulse",
        desc: "Launch a full-screen chromatic coordinate sweep across the observatory",
        icon: Radar,
        action: () => {
          window.dispatchEvent(new Event("xeno:pulse"));
          closeDeck();
        },
      },
      {
        id: "fx-grid",
        group: "System FX",
        code: "SYS-02",
        label: gridMode === "turbo" ? "Grid Mode: Standard" : "Grid Mode: Turbo Wide",
        desc: "Expand the hover-revealed multi-color tactical grid radius",
        icon: Zap,
        action: () => {
          onToggleGridMode();
          window.dispatchEvent(new Event("xeno:pulse"));
          closeDeck();
        },
      },
      {
        id: "fx-boot",
        group: "System FX",
        code: "SYS-03",
        label: "Replay 2090 Boot Intro",
        desc: "Play the 6-second post-login Mizan AI observatory sequence",
        icon: Sparkles,
        action: () => {
          window.dispatchEvent(new Event("mizan:boot"));
          closeDeck();
        },
      },
      {
        id: "sample-ecom",
        group: "Quick Actions",
        code: "DAT-01",
        label: "Load Sample: E-Commerce Sales (20×11)",
        desc: "Instantly profile demo CSV and open Dataset Profile charts",
        icon: Sparkles,
        action: () => {
          void loadSampleDataset("ecommerce").then((ok) => {
            if (ok) router.push("/profile");
          });
          closeDeck();
        },
      },
      {
        id: "sample-stu",
        group: "Quick Actions",
        code: "DAT-02",
        label: "Load Sample: Student Records (16×10)",
        desc: "Profile synthetic academic records with GPA, booleans & missing values",
        icon: Sparkles,
        action: () => {
          void loadSampleDataset("students").then((ok) => {
            if (ok) router.push("/profile");
          });
          closeDeck();
        },
      },
      ...SPECTRUM_OPTIONS.map((opt, idx) => ({
        id: `spec-${opt.key}`,
        group: "Spectrum Theme",
        code: `CLR-0${idx + 1}`,
        label: `Spectrum: ${opt.label}${spectrum === opt.key ? " (Active)" : ""}`,
        desc: opt.hint,
        icon: Palette,
        action: () => {
          onSelectSpectrum(opt.key);
          window.dispatchEvent(new Event("xeno:pulse"));
          closeDeck();
        },
      })),
      { id: "nav-home", group: "Navigate", code: "MOD-00", label: "Overview", desc: "Observatory dashboard & pipeline summary", icon: LayoutDashboard, action: go("/") },
      { id: "nav-upload", group: "Navigate", code: "MOD-01", label: "Dataset Upload", desc: "Upload CSV files with drag-and-drop & validation", icon: FileUp, action: go("/upload") },
      { id: "nav-profile", group: "Navigate", code: "MOD-02", label: "Dataset Profile", desc: "Quality score, charts, missing values & duplicates", icon: BarChart3, action: go("/profile") },
      { id: "nav-dict", group: "Navigate", code: "MOD-03", label: "Data Dictionary", desc: "Search, sort & edit column descriptions", icon: BookOpen, action: go("/dictionary") },
      { id: "nav-ai", group: "Navigate", code: "MOD-04", label: "AI Insights", desc: "Gemini AI metadata & anomaly analysis", icon: Sparkles, action: go("/insights") },
      { id: "nav-export", group: "Navigate", code: "MOD-05", label: "Export Reports", desc: "JSON, CSV, Markdown & print-ready PDF exports", icon: Download, action: go("/export") },
      { id: "nav-datasets", group: "Navigate", code: "MOD-06", label: "Saved History", desc: "Supabase Postgres persisted dataset history", icon: Database, action: go("/datasets") },
      { id: "nav-docs", group: "Navigate", code: "MOD-07", label: "API Documentation", desc: "External REST API v1 endpoints & OpenAPI 3.1", icon: Code2, action: go("/docs") },
      { id: "nav-keys", group: "Navigate", code: "MOD-08", label: "API Keys", desc: "Scoped SHA-256 API key management", icon: KeyRound, action: go("/api-keys") },
      { id: "nav-about", group: "Navigate", code: "MOD-09", label: "About Project", desc: "Objectives, architecture & university requirements", icon: Info, action: go("/about") },
    ];

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [query, router, onClose, loadSampleDataset, onSelectSpectrum, spectrum, gridMode, onToggleGridMode]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-start justify-center px-4 pt-16 sm:pt-24 bg-[#02050c]/75 backdrop-blur-md"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="2090 Command Deck"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[rgba(var(--xeno-a-rgb),0.45)] bg-[#040b18]/95 shadow-[0_0_60px_rgba(var(--xeno-a-rgb),0.22),0_0_30px_rgba(var(--xeno-b-rgb),0.15)] backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="xeno-scan-bar" aria-hidden="true" />

        {/* Search header */}
        <div className="flex items-center gap-3 border-b border-[rgba(var(--xeno-a-rgb),0.2)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--xeno-a)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Scan modules, launch samples, switch spectrum..."
            aria-label="Command deck search"
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none !border-0 !shadow-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command deck"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Spectrum quick bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(var(--xeno-a-rgb),0.14)] bg-[#061124]/80 px-4 py-2.5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Spectrum Core
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {SPECTRUM_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  onSelectSpectrum(opt.key);
                  window.dispatchEvent(new Event("xeno:pulse"));
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider transition-all ${
                  spectrum === opt.key
                    ? "border-white/50 bg-white/15 text-white shadow-[0_0_12px_rgba(var(--xeno-a-rgb),0.45)]"
                    : "border-white/10 bg-white/5 text-slate-400 hover:text-white hover:border-white/25"
                }`}
              >
                <span className={`h-2 w-2 rounded-full bg-gradient-to-r ${opt.swatch}`} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Command list */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {commands.length === 0 ? (
            <div className="py-10 text-center font-mono text-xs text-slate-500">
              NO MATCHING MODULE FOR &quot;{query}&quot;
            </div>
          ) : (
            commands.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="group w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all hover:bg-[rgba(var(--xeno-a-rgb),0.12)] hover:shadow-[inset_0_0_0_1px_rgba(var(--xeno-a-rgb),0.3)]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[var(--xeno-a)] group-hover:text-white group-hover:border-[rgba(var(--xeno-b-rgb),0.45)] transition-colors">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-100 truncate">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-slate-400 truncate">
                        {item.desc}
                      </span>
                    </span>
                  </span>
                  <span className="font-mono text-[10px] tracking-wider text-slate-500 group-hover:text-[var(--xeno-b)] shrink-0">
                    {item.code}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[rgba(var(--xeno-a-rgb),0.14)] bg-[#030812]/90 px-4 py-2 font-mono text-[10px] text-slate-500">
          <span>MIZAN AI // KAMUS OBSERVATORY</span>
          <span>ESC TO CLOSE · CTRL+K TO TOGGLE</span>
        </div>
      </div>
    </div>
  );
}
