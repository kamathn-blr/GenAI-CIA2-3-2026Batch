"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  Loader2,
  LogIn,
  Menu,
  Radar,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { useDataset } from "./DatasetContext";
import {
  CommandDeck,
  SPECTRUM_OPTIONS,
  type GridIntensity,
  type SpectrumKey,
} from "./CommandDeck";
import { SystemDiagnostics } from "./SystemDiagnostics";
import { ClerkAccountControl } from "./ClerkAccountControl";
import { MizanLogo } from "./MizanLogo";
import { PageTransition } from "./PageTransition";
import { MizanBootSequence } from "./MizanBootSequence";

interface NavGroup {
  label: string;
  items: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    requiresDataset?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/upload", label: "Dataset Upload", icon: FileUp },
      {
        href: "/profile",
        label: "Dataset Profile",
        icon: BarChart3,
        requiresDataset: true,
      },
      {
        href: "/dictionary",
        label: "Data Dictionary",
        icon: BookOpen,
        requiresDataset: true,
      },
      {
        href: "/insights",
        label: "AI Insights",
        icon: Sparkles,
        requiresDataset: true,
      },
      {
        href: "/export",
        label: "Export Reports",
        icon: Download,
        requiresDataset: true,
      },
    ],
  },
  {
    label: "Platform & API",
    items: [
      { href: "/datasets", label: "Saved History", icon: Database },
      { href: "/docs", label: "API Documentation", icon: Code2 },
      { href: "/api-keys", label: "API Keys", icon: KeyRound },
      { href: "/about", label: "About Project", icon: Info },
    ],
  },
];

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Overview",
    subtitle: "CSV profiling & AI data dictionary",
  },
  "/upload": {
    title: "Dataset Upload",
    subtitle: "Drop CSV or load a sample",
  },
  "/profile": {
    title: "Dataset Profile",
    subtitle: "Stats, topology & quality charts",
  },
  "/dictionary": {
    title: "Data Dictionary",
    subtitle: "Search, sort & edit schema",
  },
  "/insights": {
    title: "AI Insights",
    subtitle: "Privacy-safe Gemini enrichment",
  },
  "/export": {
    title: "Export Reports",
    subtitle: "JSON, CSV, Markdown & PDF",
  },
  "/datasets": {
    title: "Saved History",
    subtitle: "Supabase Postgres archive",
  },
  "/docs": {
    title: "API Documentation",
    subtitle: "REST v1 & live console",
  },
  "/api-keys": {
    title: "API Keys",
    subtitle: "Scoped key access & logs",
  },
  "/about": {
    title: "About Project",
    subtitle: "Architecture & tech stack",
  },
};

function subscribePrefs(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("xeno:prefs", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("xeno:prefs", onStoreChange);
  };
}

function getSpectrumSnapshot(): SpectrumKey {
  try {
    const val = window.localStorage.getItem("xeno-spectrum") as SpectrumKey | null;
    if (val && SPECTRUM_OPTIONS.some((o) => o.key === val)) return val;
  } catch {
    // ignore storage errors
  }
  return "auto";
}

function getGridSnapshot(): GridIntensity {
  try {
    return window.localStorage.getItem("xeno-grid") === "turbo" ? "turbo" : "normal";
  } catch {
    return "normal";
  }
}

export function AppShell({
  children,
  clerkConfigured = false,
}: {
  children: ReactNode;
  clerkConfigured?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage =
    pathname.startsWith("/sign-in") || pathname.startsWith("/sign-up");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const spectrum = useSyncExternalStore(
    subscribePrefs,
    getSpectrumSnapshot,
    () => "auto" as SpectrumKey
  );
  const gridMode = useSyncExternalStore(
    subscribePrefs,
    getGridSnapshot,
    () => "normal" as GridIntensity
  );
  const { profile, isSampleData, loadingSample, loadSampleDataset } =
    useDataset();

  // Mirror saved spectrum & grid intensity onto <html> data attributes
  // and signal to XenotechBackdrop that AppShell has finished hydrating
  useEffect(() => {
    document.documentElement.dataset.spectrum = spectrum;
    document.documentElement.dataset.grid = gridMode;
    document.documentElement.dataset.xenoHydrated = "true";
  }, [spectrum, gridMode]);

  const handleSelectSpectrum = (next: SpectrumKey) => {
    try {
      window.localStorage.setItem("xeno-spectrum", next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("xeno:prefs"));
  };

  const handleToggleGridMode = () => {
    const next: GridIntensity = gridMode === "turbo" ? "normal" : "turbo";
    try {
      window.localStorage.setItem("xeno-grid", next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("xeno:prefs"));
  };

  // Global Ctrl+K / Cmd+K shortcut + custom event for Command Deck
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDeckOpen((prev) => !prev);
      }
    };
    const onOpenDeck = () => setDeckOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("xeno:open-deck", onOpenDeck);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("xeno:open-deck", onOpenDeck);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const headerMeta =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/datasets/")
      ? {
          title: "Saved Dataset Report",
          subtitle: "Read-only profile loaded from Supabase history",
        }
      : {
          title: "Mizan AI",
          subtitle: "Dataset Profiling & Automatic Data Dictionary Generator",
        });

  const handleQuickSample = async () => {
    const ok = await loadSampleDataset("ecommerce");
    if (ok) {
      router.push("/profile");
      setMobileOpen(false);
    }
  };

  const renderNav = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-5 border-b border-cyan-400/15 shrink-0">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-gradient-to-br from-[#06142a] via-[#0a1a38] to-[#1e1042] shadow-[0_0_20px_rgba(34,211,238,0.3)]">
          <MizanLogo size={30} title="Mizan AI balance and star logo" />
          <span className="xeno-beacon absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-cyan-300 ring-2 ring-[#040a16]" />
        </div>
        <div className="leading-tight min-w-0">
          <div className="text-sm font-bold tracking-tight text-slate-100 truncate">
            Mizan <span className="text-cyan-300">AI</span>
          </div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-300/75 truncate">
            Kamus · Observatory
          </div>
        </div>
      </div>

      {/* Navigation groups */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ href, label, icon: Icon, requiresDataset }) => {
                const active =
                  href === "/" ? pathname === "/" : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 hover:translate-x-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      active
                        ? "bg-gradient-to-r from-cyan-500/15 via-indigo-500/15 to-transparent text-cyan-200 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.3)]"
                        : "text-slate-400 hover:bg-cyan-500/10 hover:text-cyan-100"
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-cyan-300 to-violet-400 shadow-[0_0_10px_#22d3ee]" />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active ? "text-cyan-300" : "text-slate-500"
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    {requiresDataset && profile && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 shadow-[0_0_8px_currentColor] ${
                          active ? "bg-cyan-300 text-cyan-300" : "bg-emerald-400 text-emerald-400"
                        }`}
                        title="Active dataset ready"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Active Dataset Footer Card & Clerk Account Control */}
      <div className="border-t border-cyan-400/15 p-3 shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#050d1e]/85 px-3 py-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 truncate">
            {clerkConfigured ? "Account" : "Auth Portal"}
          </span>
          {clerkConfigured ? (
            <ClerkAccountControl />
          ) : (
            <Link
              href="/sign-in"
              onClick={onNavigate}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2 py-1 text-[11px] font-semibold text-cyan-200 hover:border-cyan-300/60 hover:text-white transition-all"
            >
              <LogIn className="h-3 w-3" />
              Sign In
            </Link>
          )}
        </div>

        {profile ? (
          <Link
            href="/profile"
            onClick={onNavigate}
            className="xeno-card block rounded-xl border border-cyan-400/25 bg-gradient-to-br from-[#07162e] via-[#09152b] to-[#12102f] p-3 hover:border-cyan-300/60 hover:shadow-[0_0_22px_rgba(34,211,238,0.2)] transition-all"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                Active Dataset
              </span>
              {isSampleData && (
                <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                  Sample
                </span>
              )}
            </div>
            <div className="mt-1.5 font-mono text-xs font-semibold text-slate-100 truncate">
              {profile.datasetName}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {profile.rowCount} rows × {profile.columnCount} cols • Grade{" "}
              <span className="font-semibold text-cyan-300">
                {profile.quality.grade}
              </span>
            </div>
          </Link>
        ) : (
          <div className="rounded-xl border border-dashed border-cyan-400/25 bg-[#071326]/80 p-3 text-center">
            <div className="text-[11px] font-medium text-slate-400">
              No dataset loaded yet
            </div>
            <button
              type="button"
              onClick={handleQuickSample}
              disabled={loadingSample}
              className="mt-2 w-full rounded-lg border border-cyan-400/30 bg-[#0b1b33] px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 hover:border-cyan-300/60 transition-all disabled:opacity-60"
            >
              {loadingSample ? "Loading..." : "Try Sample Dataset"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  // Full-screen 2090 Auth layout for /sign-in and /sign-up (no sidebar, matches starting page)
  if (isAuthPage) {
    return (
      <div className="min-h-screen flex flex-col text-slate-100">
        <div id="xeno-scan-edge" aria-hidden="true" className="no-print" />
        <header className="no-print sticky top-0 z-30 h-16 border-b border-cyan-400/15 bg-[#040a16]/75 backdrop-blur-xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-gradient-to-br from-[#06142a] via-[#0a1a38] to-[#1e1042] shadow-[0_0_20px_rgba(34,211,238,0.3)]">
              <MizanLogo size={30} title="Mizan AI balance and star logo" />
              <span className="xeno-beacon absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-cyan-300 ring-2 ring-[#040a16]" />
            </div>
            <div className="leading-tight min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-100 truncate">
                Mizan <span className="text-cyan-300">AI</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-300/75 truncate">
                Kamus · Observatory
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Color spectrum theme"
              className="hidden sm:flex items-center gap-1 rounded-xl border border-white/10 bg-[#050e1f]/85 px-2 py-1.5"
            >
              {SPECTRUM_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  title={`${opt.label} — ${opt.hint}`}
                  aria-label={`Switch spectrum to ${opt.label}`}
                  aria-pressed={spectrum === opt.key}
                  onClick={() => {
                    handleSelectSpectrum(opt.key);
                    window.dispatchEvent(new Event("xeno:pulse"));
                  }}
                  className={`h-3.5 w-3.5 rounded-full bg-gradient-to-br ${opt.swatch} transition-transform hover:scale-125 ${
                    spectrum === opt.key
                      ? "ring-2 ring-white ring-offset-1 ring-offset-[#050e1f] scale-110"
                      : "opacity-55 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-[#081224]/85 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-300/60 hover:text-white transition-all"
            >
              Overview
            </Link>
          </div>
        </header>

        <main id="main-content" className="flex-1 flex items-center justify-center">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex text-slate-100">
      {/* 6.2s 2090 AI Observatory Boot Intro (plays once right after login or on Replay) */}
      <MizanBootSequence clerkConfigured={clerkConfigured} />

      {/* Subtle pulse-only top edge effect (hidden at rest & during scrolling) */}
      <div id="xeno-scan-edge" aria-hidden="true" className="no-print" />

      <CommandDeck
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        spectrum={spectrum}
        onSelectSpectrum={handleSelectSpectrum}
        gridMode={gridMode}
        onToggleGridMode={handleToggleGridMode}
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 border-r border-white/[0.08] bg-[#040a16]/90 backdrop-blur-2xl sticky top-0 h-screen">
        {renderNav()}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] border-r border-cyan-400/20 bg-[#040a16] h-full shadow-2xl">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-cyan-500/15 hover:text-cyan-200"
            >
              <X className="h-5 w-5" />
            </button>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar (clean elevated obsidian glass, zero scrolling neon line) */}
        <header className="no-print sticky top-0 z-30 h-16 border-b border-white/[0.08] bg-[#040a16]/90 backdrop-blur-2xl shadow-[0_8px_28px_rgba(2,6,23,0.42)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl border border-cyan-400/25 bg-[#081224] p-2 text-cyan-200 hover:bg-cyan-500/15"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-100 truncate leading-tight">
                {headerMeta.title}
              </h1>
              <p className="text-xs text-slate-400 truncate hidden sm:block">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact 5-dot Spectrum Core color switcher */}
            <div
              role="group"
              aria-label="Color spectrum theme"
              className="hidden md:flex items-center gap-1 rounded-xl border border-white/10 bg-[#050e1f]/85 px-2 py-1.5"
            >
              {SPECTRUM_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  title={`${opt.label} — ${opt.hint}`}
                  aria-label={`Switch spectrum to ${opt.label}`}
                  aria-pressed={spectrum === opt.key}
                  onClick={() => {
                    handleSelectSpectrum(opt.key);
                    window.dispatchEvent(new Event("xeno:pulse"));
                  }}
                  className={`h-3.5 w-3.5 rounded-full bg-gradient-to-br ${opt.swatch} transition-transform hover:scale-125 ${
                    spectrum === opt.key
                      ? "ring-2 ring-white ring-offset-1 ring-offset-[#050e1f] scale-110"
                      : "opacity-55 hover:opacity-100"
                  }`}
                />
              ))}
            </div>

            {/* Matrix Scan Pulse button */}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("xeno:pulse"))}
              title="Launch full-screen matrix scan pulse"
              aria-label="Trigger matrix scan pulse"
              className="hidden lg:inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#061022]/85 p-2 text-[var(--xeno-a)] hover:border-[rgba(var(--xeno-a-rgb),0.6)] hover:text-white hover:shadow-[0_0_16px_rgba(var(--xeno-a-rgb),0.28)] transition-all"
            >
              <Radar className="h-3.5 w-3.5" />
            </button>

            {/* Ctrl+K Command Deck trigger */}
            <button
              type="button"
              onClick={() => setDeckOpen(true)}
              aria-label="Open Command Deck (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#061022]/85 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-slate-300 hover:border-[rgba(var(--xeno-b-rgb),0.55)] hover:text-white hover:shadow-[0_0_16px_rgba(var(--xeno-b-rgb),0.25)] transition-all"
            >
              <Terminal className="h-3 w-3 text-[var(--xeno-b)]" />
              <span>CMD</span>
              <kbd className="rounded bg-white/10 px-1 py-0.5 text-[9px] text-slate-400">
                ^K
              </kbd>
            </button>

            {/* Live reactive Xenotech telemetry HUD (updated via DOM refs — zero React re-renders) */}
            <div
              id="xeno-hud"
              suppressHydrationWarning
              aria-hidden="true"
              className="hidden xl:flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-[#060f20]/80 px-2.5 py-1.5 font-mono text-[10px] tracking-wider text-slate-400 transition-all duration-200"
            >
              <span className="xeno-beacon h-1.5 w-1.5 rounded-full bg-[var(--xeno-a)] shrink-0" />
              <span
                id="xeno-signal-state"
                suppressHydrationWarning
                className="text-[var(--xeno-a)] min-w-[78px]"
              >
                NODE ONLINE
              </span>
              <span className="h-3 w-px bg-cyan-400/20" />
              <span
                id="xeno-coords"
                suppressHydrationWarning
                className="tabular-nums text-slate-400 min-w-[84px]"
              >
                X 0000 · Y 0000
              </span>
              <span id="xeno-wave" className="flex items-end gap-[2px] h-3 w-4">
                <span suppressHydrationWarning className="w-[2px] h-full origin-bottom rounded-full bg-cyan-400" />
                <span suppressHydrationWarning className="w-[2px] h-full origin-bottom rounded-full bg-pink-400" />
                <span suppressHydrationWarning className="w-[2px] h-full origin-bottom rounded-full bg-emerald-400" />
                <span suppressHydrationWarning className="w-[2px] h-full origin-bottom rounded-full bg-violet-400" />
                <span suppressHydrationWarning className="w-[2px] h-full origin-bottom rounded-full bg-amber-400" />
              </span>
            </div>

            {!profile && (
              <button
                type="button"
                onClick={handleQuickSample}
                disabled={loadingSample}
                className="hidden 2xl:inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-[#081224]/80 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-300/60 hover:bg-cyan-500/15 hover:shadow-[0_0_16px_rgba(34,211,238,0.2)] disabled:opacity-60 transition-all"
              >
                {loadingSample ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                )}
                Try Sample
              </button>
            )}
            <Link
              href="/upload"
              className="xeno-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Upload Dataset</span>
            </Link>
          </div>
        </header>

        {/* Page body */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 focus:outline-none"
        >
          <PageTransition>{children}</PageTransition>
        </main>

        <footer className="no-print border-t border-cyan-400/15 bg-[#040a16]/70 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-4">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span className="font-mono text-[11px] tracking-wide">
              MIZAN AI // Dataset Profiling &amp; Automatic Data Dictionary Generator
            </span>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-4">
              <Link href="/docs" className="hover:text-cyan-300 transition-colors">
                API Docs
              </Link>
              <Link href="/about" className="hover:text-cyan-300 transition-colors">
                About Project
              </Link>
              <SystemDiagnostics
                spectrum={spectrum}
                gridMode={gridMode}
                onToggleGridMode={handleToggleGridMode}
                inline
              />
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
