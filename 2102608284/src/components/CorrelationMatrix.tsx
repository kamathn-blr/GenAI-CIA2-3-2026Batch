"use client";

import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import {
  computeCorrelationMatrix,
  type CorrelationCell,
} from "@/lib/export/transformers";
import type { ColumnProfile } from "@/lib/profiler/types";

interface CorrelationMatrixProps {
  rows: Record<string, string>[];
  columns: ColumnProfile[];
}

function getCorrelationLabel(r: number | null): string {
  if (r === null) return "Insufficient variance or pairs";
  const abs = Math.abs(r);
  const dir = r >= 0 ? "positive" : "negative";
  if (abs >= 0.999) return "Identity (same column)";
  if (abs >= 0.7) return `Strong ${dir}`;
  if (abs >= 0.4) return `Moderate ${dir}`;
  if (abs >= 0.2) return `Weak ${dir}`;
  return "Negligible / uncorrelated";
}

function getCellStyle(r: number | null, isDiagonal: boolean): {
  background: string;
  color: string;
  border: string;
} {
  if (r === null) {
    return {
      background: "rgba(15, 23, 42, 0.55)",
      color: "#64748b",
      border: "rgba(148, 163, 184, 0.16)",
    };
  }
  if (isDiagonal) {
    return {
      background: "rgba(56, 189, 248, 0.24)",
      color: "#e0f2fe",
      border: "rgba(56, 189, 248, 0.5)",
    };
  }
  const intensity = Math.min(1, Math.abs(r));
  if (r >= 0) {
    const alpha = 0.12 + intensity * 0.62;
    return {
      background: `rgba(16, 185, 129, ${alpha.toFixed(2)})`,
      color: intensity > 0.45 ? "#ecfdf5" : "#a7f3d0",
      border: `rgba(52, 211, 153, ${(0.22 + intensity * 0.48).toFixed(2)})`,
    };
  }
  const alpha = 0.12 + intensity * 0.62;
  return {
    background: `rgba(244, 63, 94, ${alpha.toFixed(2)})`,
    color: intensity > 0.45 ? "#fff1f2" : "#fecdd3",
    border: `rgba(251, 113, 133, ${(0.22 + intensity * 0.48).toFixed(2)})`,
  };
}

export function CorrelationMatrix({ rows, columns }: CorrelationMatrixProps) {
  const result = useMemo(
    () => computeCorrelationMatrix(rows, columns),
    [rows, columns]
  );

  const [selected, setSelected] = useState<CorrelationCell | null>(null);

  // Highlight strongest off-diagonal correlation by default (called unconditionally before early return)
  const defaultHighlight = useMemo<CorrelationCell | null>(() => {
    let best: CorrelationCell | null = null;
    for (let i = 0; i < result.matrix.length; i++) {
      for (let j = i + 1; j < result.matrix[i].length; j++) {
        const cell = result.matrix[i][j];
        if (cell.r === null) continue;
        if (!best || Math.abs(cell.r) > Math.abs(best.r ?? 0)) {
          best = cell;
        }
      }
    }
    return best;
  }, [result]);

  if (result.columns.length < 2 || result.matrix.length === 0) {
    return null;
  }

  const active = selected ?? defaultHighlight;

  return (
    <section className="xeno-card print-card rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-900">
              Numeric Correlation Matrix (Pearson r)
            </h2>
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              Deterministic Math
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Pairwise linear correlation across {result.columns.length} numeric
            columns (<span className="text-emerald-400 font-medium">+1.0</span>{" "}
            positive,{" "}
            <span className="text-rose-400 font-medium">-1.0</span> negative,{" "}
            <code>0.0</code> uncorrelated). Click any cell to inspect.
          </p>
        </div>

        {active && (
          <div className="rounded-xl border border-cyan-400/30 bg-[#07162e]/85 px-3 py-2 text-xs shrink-0">
            <div className="font-mono text-[11px] text-cyan-200">
              {active.row} × {active.col}
            </div>
            <div className="text-slate-300 mt-0.5 tabular-nums">
              r ={" "}
              <strong className="text-white">
                {active.r === null ? "N/A" : active.r.toFixed(3)}
              </strong>{" "}
              · n = {active.n} ·{" "}
              <span className="text-cyan-300">
                {getCorrelationLabel(active.r)}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1.5 text-xs">
          <thead>
            <tr>
              <th className="p-2 text-left font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Column
              </th>
              {result.columns.map((col) => (
                <th
                  key={col}
                  className="p-2 text-center font-mono text-[10px] text-slate-300 max-w-[110px] truncate"
                  title={col}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.matrix.map((rowCells, rIdx) => (
              <tr key={result.columns[rIdx]}>
                <th
                  className="p-2 text-left font-mono text-[11px] font-semibold text-slate-200 whitespace-nowrap max-w-[150px] truncate"
                  title={result.columns[rIdx]}
                >
                  {result.columns[rIdx]}
                </th>
                {rowCells.map((cell, cIdx) => {
                  const isDiagonal = rIdx === cIdx;
                  const style = getCellStyle(cell.r, isDiagonal);
                  const isFocused =
                    active?.row === cell.row && active?.col === cell.col;
                  return (
                    <td key={cell.col} className="p-0">
                      <button
                        type="button"
                        onClick={() => setSelected(cell)}
                        title={`${cell.row} vs ${cell.col}: r=${
                          cell.r === null ? "N/A" : cell.r.toFixed(3)
                        } (n=${cell.n})`}
                        style={{
                          backgroundColor: style.background,
                          color: style.color,
                          borderColor: isFocused ? "#22d3ee" : style.border,
                        }}
                        className={`w-full min-w-[66px] rounded-lg border px-2 py-2.5 font-mono text-[11px] font-semibold tabular-nums transition-all hover:brightness-115 cursor-pointer ${
                          isFocused ? "ring-2 ring-cyan-300/60" : ""
                        }`}
                      >
                        {cell.r === null ? "—" : cell.r.toFixed(2)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
