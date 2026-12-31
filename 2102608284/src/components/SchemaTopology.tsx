"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  KeyRound,
  Network,
  Sparkles,
} from "lucide-react";
import type { ColumnProfile, DatasetProfile } from "@/lib/profiler/types";

const TYPE_COLOR: Record<string, string> = {
  integer: "#22d3ee",
  float: "#38bdf8",
  boolean: "#818cf8",
  date: "#2dd4bf",
  email: "#fbbf24",
  url: "#a78bfa",
  categorical: "#34d399",
  mixed: "#f472b6",
  text: "#94a3b8",
  empty: "#fb7185",
};

type TopologyFilter = "all" | "numeric" | "keys" | "issues";

interface SchemaTopologyProps {
  profile: DatasetProfile;
}

interface PositionedNode {
  col: ColumnProfile;
  x: number;
  y: number;
  r: number;
  color: string;
  hasIssue: boolean;
  isKey: boolean;
  matches: boolean;
}

const CX = 310;
const CY = 210;

export function SchemaTopology({ profile }: SchemaTopologyProps) {
  const [filter, setFilter] = useState<TopologyFilter>("all");
  const [activeColName, setActiveColName] = useState<string>(
    profile.columns.find((c) => c.missingCount > 0 || c.invalidCount > 0)?.name ??
      profile.columns[0]?.name ??
      ""
  );

  const nodes = useMemo<PositionedNode[]>(() => {
    const keyCols = profile.columns.filter((c) => c.isUniqueKeyCandidate);
    const otherCols = profile.columns.filter((c) => !c.isUniqueKeyCandidate);
    const positioned: PositionedNode[] = [];

    const matchesFilter = (col: ColumnProfile) => {
      const hasIssue = col.missingCount > 0 || col.invalidCount > 0 || col.isEmpty;
      if (filter === "numeric") return col.numericStats !== null;
      if (filter === "keys") return col.isUniqueKeyCandidate;
      if (filter === "issues") return hasIssue;
      return true;
    };

    // Inner ring for unique key candidates (radius 108)
    keyCols.forEach((col, i) => {
      const angle = (i / Math.max(1, keyCols.length)) * Math.PI * 2 - Math.PI / 2;
      const completeness = (100 - col.missingPct) / 100;
      positioned.push({
        col,
        x: CX + Math.cos(angle) * 108,
        y: CY + Math.sin(angle) * 102,
        r: 12 + completeness * 5,
        color: TYPE_COLOR[col.inferredType] ?? "#22d3ee",
        hasIssue: col.missingCount > 0 || col.invalidCount > 0 || col.isEmpty,
        isKey: true,
        matches: matchesFilter(col),
      });
    });

    // Outer orbital ring for remaining columns (radius 168 x 154)
    const count = otherCols.length;
    otherCols.forEach((col, i) => {
      const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2 + 0.25;
      const ringOffset = count > 14 ? (i % 2 === 0 ? 18 : -16) : 0;
      const rx = 188 + ringOffset;
      const ry = 152 + ringOffset * 0.7;
      const completeness = (100 - col.missingPct) / 100;
      positioned.push({
        col,
        x: CX + Math.cos(angle) * rx,
        y: CY + Math.sin(angle) * ry,
        r: 10 + completeness * 5.5,
        color: TYPE_COLOR[col.inferredType] ?? "#94a3b8",
        hasIssue: col.missingCount > 0 || col.invalidCount > 0 || col.isEmpty,
        isKey: false,
        matches: matchesFilter(col),
      });
    });

    return positioned;
  }, [profile.columns, filter]);

  const activeNode =
    nodes.find((n) => n.col.name === activeColName) ?? nodes[0] ?? null;

  const scorePct = Math.max(0, Math.min(100, profile.quality.overallScore));
  const coreCircumference = 2 * Math.PI * 46;
  const strokeDashoffset = coreCircumference * (1 - scorePct / 100);

  const issueCount = profile.columns.filter(
    (c) => c.missingCount > 0 || c.invalidCount > 0 || c.isEmpty
  ).length;
  const keyCount = profile.columns.filter((c) => c.isUniqueKeyCandidate).length;
  const numericCount = profile.columns.filter((c) => c.numericStats !== null).length;

  return (
    <section className="xeno-card print-card rounded-2xl border border-[rgba(var(--xeno-a-rgb),0.28)] bg-[#050c1c]/82 p-5 backdrop-blur-xl shadow-[0_12px_40px_rgba(2,6,23,0.6)]">
      {/* Header + interactive topology filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Network className="h-4 w-4 text-[var(--xeno-a)]" />
            <h2 className="text-sm font-bold text-slate-100">
              Live Schema Topology Map
            </h2>
            <span className="rounded-full border border-[rgba(var(--xeno-b-rgb),0.35)] bg-[rgba(var(--xeno-b-rgb),0.12)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--xeno-b)]">
              Interactive Graph
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Hover or click any column node to inspect real profiling telemetry.
            Inner ring = unique key candidates • pulsing amber/rose ring = missing or invalid values.
          </p>
        </div>

        <div className="no-print flex flex-wrap md:flex-nowrap shrink-0 items-center gap-1.5 font-mono text-[10px]">
          {(
            [
              { id: "all", label: `ALL (${profile.columnCount})` },
              { id: "numeric", label: `NUMERIC (${numericCount})` },
              { id: "keys", label: `KEYS (${keyCount})` },
              { id: "issues", label: `ISSUES (${issueCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`whitespace-nowrap rounded-lg border px-2.5 py-1 font-semibold tracking-wider transition-all ${
                filter === tab.id
                  ? "border-[var(--xeno-a)] bg-[rgba(var(--xeno-a-rgb),0.18)] text-white shadow-[0_0_12px_rgba(var(--xeno-a-rgb),0.32)]"
                  : "border-white/10 bg-white/5 text-slate-400 hover:text-white hover:border-white/25"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Constellation canvas + Live Telemetry Inspector */}
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-8 min-w-0 rounded-xl border border-white/10 bg-[#030815]/85 overflow-hidden relative">
          <div className="hero-grid absolute inset-0 opacity-45 pointer-events-none" />
          <svg
            viewBox="0 0 620 420"
            className="relative w-full h-auto max-h-[400px] block"
            role="img"
            aria-label={`Interactive schema topology map for ${profile.datasetName}`}
          >
            <defs>
              <radialGradient id="xenoCoreGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.32" />
                <stop offset="60%" stopColor="#a78bfa" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#02050c" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Ambient core aura */}
            <circle cx={CX} cy={CY} r="135" fill="url(#xenoCoreGlow)" />

            {/* Orbital guide rings */}
            <ellipse
              cx={CX}
              cy={CY}
              rx={108}
              ry={102}
              fill="none"
              stroke="rgba(34,211,238,0.16)"
              strokeDasharray="4 6"
            />
            <ellipse
              cx={CX}
              cy={CY}
              rx={188}
              ry={152}
              fill="none"
              stroke="rgba(167,139,250,0.14)"
              strokeDasharray="6 8"
            />

            {/* Edges + active animated signal packet */}
            {nodes.map((n) => {
              const isSelected = activeNode?.col.name === n.col.name;
              const edgeOpacity = !n.matches ? 0.08 : isSelected ? 0.92 : 0.34;
              const pathId = `edge-${n.col.index}`;
              return (
                <g key={`edge-${n.col.name}`}>
                  <line
                    id={pathId}
                    x1={CX}
                    y1={CY}
                    x2={n.x}
                    y2={n.y}
                    stroke={isSelected ? n.color : n.hasIssue ? "#fbbf24" : n.color}
                    strokeWidth={isSelected ? 2.2 : 1}
                    strokeOpacity={edgeOpacity}
                    strokeDasharray={n.hasIssue ? "5 4" : undefined}
                  />
                  {n.matches && isSelected && (
                    <circle r="3.2" fill={n.color}>
                      <animateMotion
                        dur="1.4s"
                        repeatCount="indefinite"
                        path={`M ${n.x} ${n.y} L ${CX} ${CY}`}
                      />
                    </circle>
                  )}
                </g>
              );
            })}

            {/* Central Dataset Reactor Core */}
            <g>
              <circle
                cx={CX}
                cy={CY}
                r="52"
                fill="#050d1e"
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="1"
              />
              <circle
                cx={CX}
                cy={CY}
                r="46"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4"
              />
              <circle
                cx={CX}
                cy={CY}
                r="46"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={coreCircumference}
                strokeDashoffset={strokeDashoffset}
                transform={`rotate(-90 ${CX} ${CY})`}
              />
              <text
                x={CX}
                y={CY - 8}
                textAnchor="middle"
                className="font-mono"
                fill="#f8fafc"
                fontSize="16"
                fontWeight="700"
              >
                {scorePct}
              </text>
              <text
                x={CX}
                y={CY + 8}
                textAnchor="middle"
                className="font-mono"
                fill="#67e8f9"
                fontSize="8.5"
                fontWeight="600"
                letterSpacing="1.4"
              >
                GRADE {profile.quality.grade}
              </text>
              <text
                x={CX}
                y={CY + 22}
                textAnchor="middle"
                className="font-mono"
                fill="#94a3b8"
                fontSize="8"
              >
                {profile.rowCount}×{profile.columnCount}
              </text>
            </g>

            {/* Column Nodes */}
            {nodes.map((n) => {
              const isSelected = activeNode?.col.name === n.col.name;
              const shortLabel =
                n.col.name.length > 15
                  ? `${n.col.name.slice(0, 14)}…`
                  : n.col.name;
              const labelY = n.y >= CY ? n.y + n.r + 20 : n.y - n.r - 13;

              return (
                <g
                  key={n.col.name}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect column ${n.col.name} (${n.col.inferredType})`}
                  className="xeno-node-btn"
                  onMouseEnter={() => setActiveColName(n.col.name)}
                  onFocus={() => setActiveColName(n.col.name)}
                  onClick={() => setActiveColName(n.col.name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveColName(n.col.name);
                    }
                  }}
                  style={{
                    cursor: "pointer",
                    opacity: n.matches ? 1 : 0.22,
                    transition: "opacity 220ms ease",
                  }}
                >
                  {/* Anomaly pulsing outer halo */}
                  {n.hasIssue && n.matches && (
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={n.r + 5}
                      fill="none"
                      stroke={n.col.invalidCount > 0 ? "#fb7185" : "#fbbf24"}
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                    />
                  )}

                  {/* Selected targeting halo */}
                  {isSelected && (
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={n.r + 9}
                      fill="none"
                      stroke={n.color}
                      strokeWidth="1.8"
                      strokeOpacity="0.9"
                    />
                  )}

                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.r}
                    fill="#071326"
                    stroke={n.color}
                    strokeWidth={isSelected ? 2.8 : 1.8}
                  />
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={Math.max(3, n.r * 0.36)}
                    fill={n.color}
                  />

                  <text
                    x={n.x}
                    y={labelY}
                    textAnchor="middle"
                    className="font-mono"
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize={isSelected ? "10" : "9"}
                    fontWeight={isSelected ? "700" : "500"}
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live Docked Telemetry Readout Panel */}
        <div className="lg:col-span-4 min-w-0 rounded-xl border border-white/10 bg-[#061024]/85 p-4 space-y-3.5 text-xs">
          {activeNode ? (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--xeno-a)] flex items-center gap-1.5">
                    <Cpu className="h-3 w-3" />
                    Node Locked · Col #{activeNode.col.index + 1}
                  </div>
                  <div className="mt-1 font-mono text-sm font-bold text-white truncate">
                    {activeNode.col.name}
                  </div>
                </div>
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase border"
                  style={{
                    color: activeNode.color,
                    borderColor: `${activeNode.color}66`,
                    backgroundColor: `${activeNode.color}1A`,
                  }}
                >
                  {activeNode.col.inferredType}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    label: "Confidence",
                    val: `${activeNode.col.typeConfidence}%`,
                    accent: "text-cyan-300",
                  },
                  {
                    label: "Completeness",
                    val: `${(100 - activeNode.col.missingPct).toFixed(1)}%`,
                    accent:
                      activeNode.col.missingPct > 0
                        ? "text-amber-300"
                        : "text-emerald-300",
                  },
                  {
                    label: "Unique Vals",
                    val: `${activeNode.col.uniqueCount} (${activeNode.col.uniquePct}%)`,
                    accent: "text-slate-100",
                  },
                  {
                    label: "Invalid",
                    val: `${activeNode.col.invalidCount}`,
                    accent:
                      activeNode.col.invalidCount > 0
                        ? "text-rose-300"
                        : "text-emerald-300",
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-lg border border-white/10 bg-[#040a16]/90 p-2"
                  >
                    <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                      {m.label}
                    </div>
                    <div className={`mt-0.5 font-mono text-xs font-bold ${m.accent}`}>
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeNode.isKey && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                    <KeyRound className="h-3 w-3" />
                    Unique Key Candidate
                  </span>
                )}
                {activeNode.hasIssue && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    <AlertTriangle className="h-3 w-3" />
                    Needs Quality Check
                  </span>
                )}
                {!activeNode.hasIssue && !activeNode.isKey && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <Sparkles className="h-3 w-3" />
                    Healthy Column
                  </span>
                )}
              </div>

              {activeNode.col.numericStats && (
                <div className="rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 font-mono text-[11px] text-cyan-100 leading-relaxed">
                  min {activeNode.col.numericStats.min} · max{" "}
                  {activeNode.col.numericStats.max}
                  <br />
                  mean {activeNode.col.numericStats.mean} · median{" "}
                  {activeNode.col.numericStats.median} · σ{" "}
                  {activeNode.col.numericStats.stdDev}
                </div>
              )}

              {activeNode.col.dateStats && (
                <div className="rounded-lg border border-teal-400/25 bg-teal-500/10 px-3 py-2 font-mono text-[11px] text-teal-100">
                  {activeNode.col.dateStats.minDate} →{" "}
                  {activeNode.col.dateStats.maxDate} (
                  {activeNode.col.dateStats.spanDays}d)
                </div>
              )}

              {activeNode.col.sampleValues.length > 0 && (
                <div className="space-y-1">
                  <div className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                    Sample Values
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {activeNode.col.sampleValues.slice(0, 4).map((s) => (
                      <span
                        key={s}
                        className="max-w-[140px] truncate rounded bg-white/5 border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                        title={s}
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <Link
                href="/dictionary"
                className="no-print inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[rgba(var(--xeno-a-rgb),0.35)] bg-[rgba(var(--xeno-a-rgb),0.12)] px-3 py-2 font-mono text-[11px] font-semibold text-[var(--xeno-a)] hover:bg-[rgba(var(--xeno-a-rgb),0.22)] hover:text-white transition-all"
              >
                Open in Data Dictionary
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
