"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Play, Terminal } from "lucide-react";
import { CodeOutput } from "./CodeOutput";

interface SandboxPreset {
  id: string;
  label: string;
  method: "GET" | "POST";
  path: string;
  note: string;
  body?: string;
}

const PRESETS: SandboxPreset[] = [
  {
    id: "health",
    label: "Health Check",
    method: "GET",
    path: "/api/v1/health",
    note: "Public endpoint — returns real server status, review checkpoint, and dependency flags.",
  },
  {
    id: "openapi",
    label: "OpenAPI 3.1 Spec",
    method: "GET",
    path: "/api/openapi.json",
    note: "Public endpoint — returns the live machine-readable OpenAPI specification synced with routes.",
  },
  {
    id: "profile",
    label: "Profile (Auth Check)",
    method: "POST",
    path: "/api/v1/profile",
    note: "Demonstrates fail-closed security: returns 401/503 without a valid Supabase-backed API key.",
    body: JSON.stringify(
      {
        datasetName: "demo.csv",
        csvText: "id,score\n1,95\n2,88",
        save: false,
      },
      null,
      2
    ),
  },
  {
    id: "dictionary",
    label: "Dictionary (Auth Check)",
    method: "POST",
    path: "/api/v1/dictionary",
    note: "Demonstrates scoped external key authorization returning a structured JSON error envelope.",
    body: JSON.stringify(
      {
        datasetName: "orders.csv",
        csvText: "order_id,amount\n101,49.5\n102,80.0",
      },
      null,
      2
    ),
  },
];

interface ProbeResult {
  status: number;
  statusText: string;
  latencyMs: number;
  sizeBytes: number;
  contentType: string;
  body: string;
}

export function ApiSandbox() {
  const [selectedId, setSelectedId] = useState<string>("health");
  const [apiKey, setApiKey] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [copied, setCopied] = useState(false);

  const preset = PRESETS.find((p) => p.id === selectedId) ?? PRESETS[0];

  const runProbe = async () => {
    setRunning(true);
    const t0 = performance.now();
    try {
      const headers: Record<string, string> = {};
      if (preset.body) headers["Content-Type"] = "application/json";
      if (apiKey.trim()) headers["Authorization"] = `Bearer ${apiKey.trim()}`;

      const res = await fetch(preset.path, {
        method: preset.method,
        headers,
        body: preset.body,
        cache: "no-store",
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const rawText = await res.text();
      let pretty = rawText;
      try {
        pretty = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // leave plain text
      }
      // Trim extremely long OpenAPI preview neatly while showing full real byte size
      const truncated =
        pretty.length > 6000
          ? `${pretty.slice(0, 6000)}\n\n... [truncated for preview — full payload is ${rawText.length.toLocaleString()} bytes]`
          : pretty;

      setResult({
        status: res.status,
        statusText: res.statusText || "",
        latencyMs,
        sizeBytes: new Blob([rawText]).size,
        contentType: res.headers.get("content-type") || "unknown",
        body: truncated,
      });
    } catch (err) {
      setResult({
        status: 0,
        statusText: "NETWORK_ERROR",
        latencyMs: Math.round(performance.now() - t0),
        sizeBytes: 0,
        contentType: "none",
        body: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="xeno-card rounded-2xl border border-[rgba(var(--xeno-a-rgb),0.3)] bg-[#050c1c]/88 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--xeno-a)]" />
            <h3 className="text-sm font-bold text-slate-100">
              Live Interactive API Console
            </h3>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-300">
              Real Requests
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Execute live HTTP calls against this running Next.js backend and inspect real status codes, latency, and JSON envelopes.
          </p>
        </div>
      </div>

      {/* Preset Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSelectedId(p.id);
              setResult(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-all ${
              selectedId === p.id
                ? "border-[var(--xeno-a)] bg-[rgba(var(--xeno-a-rgb),0.16)] text-white shadow-[0_0_14px_rgba(var(--xeno-a-rgb),0.25)]"
                : "border-white/10 bg-white/5 text-slate-400 hover:text-white hover:border-white/25"
            }`}
          >
            <span
              className={
                p.method === "GET" ? "text-emerald-300" : "text-cyan-300"
              }
            >
              {p.method}
            </span>
            <span>{p.label}</span>
          </button>
        ))}
      </div>

      {/* Request bar */}
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
        <div className="flex-1 flex items-center gap-2 rounded-xl border border-white/15 bg-[#030814] px-3 py-2 font-mono text-xs min-w-0">
          <span
            className={`font-bold shrink-0 ${
              preset.method === "GET" ? "text-emerald-300" : "text-cyan-300"
            }`}
          >
            {preset.method}
          </span>
          <span className="text-slate-100 truncate">{preset.path}</span>
        </div>

        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Optional Bearer API key..."
          aria-label="Optional API key for live request"
          className="md:w-56 rounded-xl border border-white/15 bg-[#030814] px-3 py-2 font-mono text-xs"
        />

        <button
          type="button"
          onClick={() => void runProbe()}
          disabled={running}
          className="xeno-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-mono text-xs font-semibold shrink-0 disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {running ? "Sending..." : "Send Request"}
        </button>
      </div>

      <p className="text-[11px] text-slate-400">{preset.note}</p>

      {result && (
        <div className="rounded-xl border border-white/10 bg-[#020612] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#061124] px-3.5 py-2 font-mono text-[10px]">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded px-2 py-0.5 font-bold ${
                  result.status >= 200 && result.status < 300
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                    : "bg-amber-500/20 text-amber-300 border border-amber-400/35"
                }`}
              >
                HTTP {result.status} {result.statusText}
              </span>
              <span className="text-cyan-300">{result.latencyMs} ms</span>
              <span className="text-slate-400">
                {(result.sizeBytes / 1024).toFixed(2)} KB
              </span>
              <span className="text-slate-500 hidden sm:inline truncate max-w-[200px]">
                {result.contentType}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-slate-300 hover:text-white"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <CodeOutput
            code={result.body}
            language={result.contentType.includes("json") ? "json" : "auto"}
            className="max-h-72 !rounded-none !border-0 !border-l-2 !border-l-cyan-400"
          />
        </div>
      )}
    </section>
  );
}
