"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  ChevronDown,
  Radar,
  RefreshCw,
  Terminal,
  Zap,
} from "lucide-react";
import { useDataset } from "./DatasetContext";
import type { GridIntensity, SpectrumKey } from "./CommandDeck";

interface HealthProbe {
  ok: boolean;
  status: number;
  latencyMs: number;
  submissionStatus: string;
  gemini: string;
  supabase: string;
  checkedAt: string;
}

interface SystemDiagnosticsProps {
  spectrum: SpectrumKey;
  gridMode: GridIntensity;
  onToggleGridMode: () => void;
  /** Render the diagnostics pill inline (inside footer) so it never overlaps page controls */
  inline?: boolean;
}

/** Live Scroll-Depth Chromatic Progress Beam right beneath header. */
export function ScrollProgressBeam() {
  const pathname = usePathname();
  const scrollBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateScroll = () => {
      const bar = scrollBarRef.current;
      if (!bar) return;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct =
        docHeight > 0 ? Math.min(100, (window.scrollY / docHeight) * 100) : 0;
      bar.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
    };
  }, [pathname]);

  return (
    <div
      aria-hidden="true"
      className="no-print fixed left-0 lg:left-64 right-0 top-16 z-30 h-[2px] pointer-events-none bg-transparent"
    >
      <div
        ref={scrollBarRef}
        className="h-full w-full origin-left"
        style={{
          transform: "scaleX(0)",
          background:
            "linear-gradient(90deg, var(--xeno-a), var(--xeno-c), var(--xeno-b))",
          boxShadow: "0 0 10px var(--xeno-a)",
        }}
      />
    </div>
  );
}

/**
 * Unobtrusive 2090 Engineering Diagnostics Console.
 * Reports 100% REAL live browser FPS (sparkline), real `/api/v1/health` HTTP
 * roundtrip latency, and real dependency status. Docked inline in the footer
 * by default so it NEVER overlaps page buttons, dropdowns, or footer links.
 */
export function SystemDiagnostics({
  spectrum,
  gridMode,
  onToggleGridMode,
  inline = false,
}: SystemDiagnosticsProps) {
  const pathname = usePathname();
  const { profile } = useDataset();
  const [open, setOpen] = useState(false);
  const [fps, setFps] = useState<number>(60);
  const [pinging, setPinging] = useState(false);
  const [health, setHealth] = useState<HealthProbe | null>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement>(null);
  const fpsHistoryRef = useRef<number[]>(Array(24).fill(60));

  const pingBackend = useCallback(async () => {
    setPinging(true);
    const t0 = performance.now();
    try {
      const res = await fetch("/api/v1/health", { cache: "no-store" });
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const json = await res.json();
      setHealth({
        ok: Boolean(res.ok && json.ok),
        status: res.status,
        latencyMs,
        submissionStatus: json.data?.submissionStatus ?? "unknown",
        gemini: json.data?.dependencies?.gemini ?? "unknown",
        supabase: json.data?.dependencies?.supabase ?? "unknown",
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch {
      setHealth({
        ok: false,
        status: 0,
        latencyMs: Math.round(performance.now() - t0),
        submissionStatus: "unreachable",
        gemini: "unknown",
        supabase: "unknown",
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setPinging(false);
    }
  }, []);

  // Initial non-blocking backend health check on mount (async fetch callback only)
  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - lastTime;
      if (elapsed >= 450) {
        const current = Math.min(144, Math.max(1, Math.round((frames * 1000) / elapsed)));
        frames = 0;
        lastTime = now;
        fpsHistoryRef.current.push(current);
        if (fpsHistoryRef.current.length > 24) fpsHistoryRef.current.shift();
        setFps(current);

        // Draw sparkline if console is open
        const canvas = sparkCanvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const w = canvas.width;
            const h = canvas.height;
            ctx.clearRect(0, 0, w, h);
            const arr = fpsHistoryRef.current;
            const accent =
              getComputedStyle(document.documentElement)
                .getPropertyValue("--xeno-a")
                .trim() || "#22d3ee";

            ctx.beginPath();
            arr.forEach((v, i) => {
              const x = (i / (arr.length - 1)) * w;
              const y = h - (Math.min(120, v) / 120) * (h - 4) - 2;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.lineTo(w, h);
            ctx.lineTo(0, h);
            ctx.closePath();
            ctx.fillStyle = "rgba(34, 211, 238, 0.14)";
            ctx.fill();
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Initial non-blocking backend health check on mount (async fetch callback only)
  useEffect(() => {
    const id = window.setTimeout(() => {
      void pingBackend();
    }, 350);
    return () => window.clearTimeout(id);
  }, [pingBackend]);

  return (
    <div
      className={
        inline
          ? "no-print relative hidden sm:inline-flex flex-col items-end"
          : "no-print fixed bottom-4 right-4 z-40 hidden sm:flex flex-col items-end gap-2"
      }
    >
      {open && (
        <div
          className={`${
            inline ? "absolute bottom-full right-0 mb-2.5 z-50" : ""
          } w-[292px] rounded-2xl border border-[rgba(var(--xeno-a-rgb),0.4)] bg-[#040b18]/94 p-3.5 shadow-[0_0_40px_rgba(2,6,23,0.85),0_0_24px_rgba(var(--xeno-a-rgb),0.18)] backdrop-blur-2xl font-mono text-[10px] space-y-3`}
        >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="flex items-center gap-1.5 font-semibold tracking-widest text-[var(--xeno-a)]">
                <Activity className="h-3.5 w-3.5" />
                SYSTEM DIAGNOSTICS
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Collapse system diagnostics"
                className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Real FPS Sparkline */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span>RENDER ENGINE</span>
                <span className="text-emerald-300 font-bold">{fps} FPS</span>
              </div>
              <canvas
                ref={sparkCanvasRef}
                width={260}
                height={34}
                className="w-full h-[34px] rounded-lg border border-white/10 bg-[#020612]"
              />
            </div>

            {/* Real Backend Health Probe */}
            <div className="rounded-xl border border-white/10 bg-[#061124]/85 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">
                  GET /api/v1/health
                </span>
                <button
                  type="button"
                  onClick={() => void pingBackend()}
                  disabled={pinging}
                  className="inline-flex items-center gap-1 rounded bg-[rgba(var(--xeno-a-rgb),0.15)] border border-[rgba(var(--xeno-a-rgb),0.35)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--xeno-a)] hover:text-white disabled:opacity-60"
                >
                  <RefreshCw className={`h-2.5 w-2.5 ${pinging ? "animate-spin" : ""}`} />
                  PING
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[9px]">
                <span className="text-slate-400">
                  HTTP:{" "}
                  <strong className={health?.ok ? "text-emerald-300" : "text-amber-300"}>
                    {health ? `${health.status} (${health.latencyMs}ms)` : "—"}
                  </strong>
                </span>
                <span className="text-slate-400">
                  GEMINI:{" "}
                  <strong
                    className={
                      health?.gemini === "configured"
                        ? "text-emerald-300"
                        : "text-amber-300"
                    }
                  >
                    {health?.gemini === "configured" ? "LIVE" : "STANDBY"}
                  </strong>
                </span>
                <span className="text-slate-400">
                  DB:{" "}
                  <strong
                    className={
                      health?.supabase === "configured"
                        ? "text-emerald-300"
                        : "text-amber-300"
                    }
                  >
                    {health?.supabase === "configured" ? "LIVE" : "STANDBY"}
                  </strong>
                </span>
                <span className="text-slate-400">
                  ROUTE: <strong className="text-cyan-200">{pathname}</strong>
                </span>
              </div>
              {health?.checkedAt && (
                <div className="text-[9px] text-slate-500">
                  Last probe: {health.checkedAt}
                </div>
              )}
            </div>

            {/* Active state summary */}
            <div className="flex items-center justify-between text-[9px] text-slate-400">
              <span>SPECTRUM: <strong className="text-white uppercase">{spectrum}</strong></span>
              <span>
                DATASET:{" "}
                <strong className="text-cyan-200">
                  {profile ? `${profile.rowCount}×${profile.columnCount}` : "IDLE"}
                </strong>
              </span>
            </div>

            {/* Quick actions */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("xeno:pulse"))}
                className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[9px] font-semibold text-[var(--xeno-a)] hover:border-[rgba(var(--xeno-a-rgb),0.5)] hover:text-white transition-all"
              >
                <Radar className="h-3 w-3" />
                Pulse
              </button>
              <button
                type="button"
                onClick={onToggleGridMode}
                className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[9px] font-semibold text-slate-200 hover:border-[rgba(var(--xeno-c-rgb),0.5)] hover:text-white transition-all"
              >
                <Zap className="h-3 w-3 text-amber-300" />
                {gridMode === "turbo" ? "Turbo" : "Std"}
              </button>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("xeno:open-deck"))}
                className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[9px] font-semibold text-[var(--xeno-b)] hover:border-[rgba(var(--xeno-b-rgb),0.5)] hover:text-white transition-all"
              >
                <Terminal className="h-3 w-3" />
                Deck
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Toggle live system diagnostics console"
          className="inline-flex items-center gap-2 rounded-full border border-[rgba(var(--xeno-a-rgb),0.35)] bg-[#040c1a]/88 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 shadow-[0_0_20px_rgba(2,6,23,0.75)] backdrop-blur-xl hover:border-[var(--xeno-a)] hover:text-white hover:shadow-[0_0_20px_rgba(var(--xeno-a-rgb),0.32)] transition-all"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              health?.ok ? "bg-emerald-400 shadow-[0_0_6px_#34d399]" : "bg-cyan-400"
            }`}
          />
          <span className="tabular-nums text-[var(--xeno-a)]">{fps} FPS</span>
          <span className="h-2.5 w-px bg-white/15" />
          <span className="tabular-nums text-slate-300">
            API {health ? `${health.latencyMs}ms` : "—"}
          </span>
          <span className="h-2.5 w-px bg-white/15" />
          <span className="text-[var(--xeno-b)]">SYS</span>
        </button>
    </div>
  );
}
