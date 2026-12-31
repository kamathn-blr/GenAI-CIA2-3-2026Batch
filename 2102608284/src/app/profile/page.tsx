"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Copy,
  ShieldCheck,
  Sparkles,
  Table2,
} from "lucide-react";
import { ActiveDatasetBanner } from "@/components/ActiveDatasetBanner";
import { useDataset } from "@/components/DatasetContext";
import { EmptyDatasetState } from "@/components/EmptyDatasetState";
import { KpiCard } from "@/components/KpiCard";
import { QualityCharts } from "@/components/QualityCharts";
import { SchemaTopology } from "@/components/SchemaTopology";
import { CorrelationMatrix } from "@/components/CorrelationMatrix";
import { DataPreviewTable } from "@/components/DataPreviewTable";

export default function DatasetProfilePage() {
  const { profile, previewRows, parseMeta } = useDataset();

  if (!profile) {
    return (
      <EmptyDatasetState
        title="No Dataset Profile Yet"
        description="Upload a CSV file or load a realistic sample dataset to inspect column types, quality scores, missing values, duplicates, and interactive distributions."
      />
    );
  }

  return (
    <div className="space-y-6">
      <ActiveDatasetBanner />

      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          label="Quality Score"
          value={
            <>
              {profile.quality.overallScore}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </>
          }
          helper={`Grade ${profile.quality.grade}`}
          accent="indigo"
          icon={ShieldCheck}
          compact
        />
        <KpiCard
          label="Rows & Columns"
          value={`${profile.rowCount} × ${profile.columnCount}`}
          helper={`${profile.totalCells} total cells`}
          icon={Table2}
          compact
        />
        <KpiCard
          label="Completeness"
          value={`${profile.quality.completenessScore}%`}
          helper="Weight: 55% of score"
          accent="emerald"
          icon={CheckCircle2}
          compact
        />
        <KpiCard
          label="Missing Cells"
          value={profile.missingCells}
          helper={`${profile.missingPct}% of cells`}
          accent={profile.missingCells > 0 ? "amber" : "default"}
          icon={AlertTriangle}
          compact
        />
        <div className="col-span-2 lg:col-span-1">
          <KpiCard
            label="Duplicate Rows"
            value={profile.duplicateRowCount}
            helper={`${profile.duplicateRowPct}% of rows`}
            accent={profile.duplicateRowCount > 0 ? "rose" : "default"}
            icon={Copy}
            compact
          />
        </div>
      </div>

      {/* Heuristic quality score summary */}
      <div className="xeno-card print-card rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Dataset Quality Summary
              </h2>
              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                Heuristic Estimate
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              <strong>Formula:</strong>{" "}
              <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                0.55 × Completeness + 0.25 × Uniqueness + 0.20 × Consistency
              </code>{" "}
              = <strong className="text-indigo-700">{profile.quality.overallScore}/100</strong>{" "}
              (Grade {profile.quality.grade}). Treat this as a quick heuristic
              indicator, not a domain-specific data validity audit.
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/dictionary"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Data Dictionary
            </Link>
            <Link
              href="/insights"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Insights
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          {[
            {
              label: "Completeness (55% weight)",
              score: profile.quality.completenessScore,
              color: "bg-emerald-500",
            },
            {
              label: "Uniqueness / No Duplicate Rows (25% weight)",
              score: profile.quality.uniquenessScore,
              color: "bg-indigo-500",
            },
            {
              label: "Type Consistency (20% weight)",
              score: profile.quality.consistencyScore,
              color: "bg-sky-500",
            },
          ].map((m) => (
            <div key={m.label} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{m.label}</span>
                <strong className="text-slate-900">{m.score}%</strong>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${m.color}`}
                  style={{ width: `${Math.max(0, Math.min(100, m.score))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Schema Topology Constellation — keyed by dataset identity */}
      <SchemaTopology
        key={`topology-${profile.datasetName}-${profile.generatedAt}`}
        profile={profile}
      />

      {/* Charts — keyed by dataset identity so selectors reset cleanly on every new upload */}
      <QualityCharts
        key={`${profile.datasetName}-${profile.generatedAt}`}
        profile={profile}
      />

      {/* Deterministic Pearson correlation heatmap (numeric columns only) */}
      <CorrelationMatrix
        key={`corr-${profile.datasetName}-${profile.generatedAt}`}
        rows={previewRows}
        columns={profile.columns}
      />

      {/* Automated quality warnings */}
      <div className="xeno-card print-card rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Automated Data Quality Warnings ({profile.warnings.length})
        </h2>
        {profile.warnings.length === 0 ? (
          <p className="mt-2 text-sm text-emerald-700">
            No major data quality issues detected in this dataset.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {profile.warnings.map((w, i) => (
              <li
                key={i}
                className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs sm:text-sm text-amber-900"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Missing values table */}
      <div className="xeno-card print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">
            Missing Values by Column
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50/50">
                <th className="px-4 py-2.5">Column</th>
                <th className="px-4 py-2.5">Detected Type</th>
                <th className="px-4 py-2.5">Missing</th>
                <th className="px-4 py-2.5">Missing %</th>
                <th className="px-4 py-2.5 w-48">Distribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.columns
                .slice()
                .sort((a, b) => b.missingCount - a.missingCount)
                .map((col) => (
                  <tr key={col.name}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                      {col.name}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {col.inferredType}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800">
                      {col.missingCount}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-amber-700">
                      {col.missingPct}%
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${Math.min(100, col.missingPct)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Duplicate row samples */}
      <div className="xeno-card print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">
            Duplicate Rows ({profile.duplicateRowCount})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview of up to 10 exact duplicate rows detected across all columns
          </p>
        </div>
        {profile.duplicateSamples.length === 0 ? (
          <div className="p-6 text-sm text-emerald-700">
            Zero duplicate rows found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500">
                  <th className="px-3 py-2 whitespace-nowrap">Row #</th>
                  <th className="px-3 py-2 whitespace-nowrap">Matches</th>
                  {profile.columns.map((c) => (
                    <th
                      key={c.name}
                      className="px-3 py-2 whitespace-nowrap font-mono"
                    >
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile.duplicateSamples.map((dup) => (
                  <tr key={dup.rowNumber} className="bg-rose-50/30">
                    <td className="px-3 py-2 font-semibold text-rose-700">
                      {dup.rowNumber}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      Row {dup.duplicateOfRow}
                    </td>
                    {profile.columns.map((c) => (
                      <td
                        key={c.name}
                        className="px-3 py-2 text-slate-700 whitespace-nowrap max-w-[160px] truncate"
                      >
                        {dup.values[c.name] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Column statistics summary */}
      <div className="xeno-card print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Per-Column Statistical Summary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deterministic calculations computed in TypeScript (independent of Gemini AI)
            </p>
          </div>
          <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
            Population Std Dev (σ)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 uppercase text-slate-500">
                <th className="px-4 py-2.5">Column</th>
                <th className="px-4 py-2.5">Type &amp; Flags</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Total / Missing</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Unique / Dupes</th>
                <th className="px-4 py-2.5 min-w-[260px]">
                  Stats (Numeric / Date / Length / Top)
                </th>
                <th className="px-4 py-2.5 whitespace-nowrap">Invalid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.columns.map((col) => (
                <tr key={col.name} className="align-top hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {col.name}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap space-y-1">
                    <div className="font-medium text-slate-800">
                      <span className="font-mono">{col.inferredType}</span>{" "}
                      <span className="text-slate-400">
                        ({col.typeConfidence}%)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {col.isEmpty && (
                        <span className="rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                          Empty
                        </span>
                      )}
                      {col.isConstant && (
                        <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Constant
                        </span>
                      )}
                      {col.isMixedType && (
                        <span className="rounded bg-pink-50 border border-pink-200 px-1.5 py-0.5 text-[10px] font-semibold text-pink-700">
                          Mixed
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-700 space-y-0.5">
                    <div>
                      <strong>{col.totalValues}</strong> total ({col.nonNullCount} valid)
                    </div>
                    <div
                      className={
                        col.missingCount > 0
                          ? "text-amber-700 font-medium"
                          : "text-emerald-700"
                      }
                    >
                      {col.missingCount} missing ({col.missingPct}%)
                    </div>
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap text-slate-700 space-y-0.5">
                    <div>
                      <strong>{col.uniqueCount}</strong> unique ({col.uniquePct}%)
                    </div>
                    <div className="text-slate-500">
                      {col.duplicateValueCount} repeated ({col.duplicateValuePct}%)
                    </div>
                  </td>

                  <td className="px-4 py-3 text-slate-600 space-y-1">
                    {col.numericStats && (
                      <div>
                        min <strong>{col.numericStats.min}</strong> • max{" "}
                        <strong>{col.numericStats.max}</strong> • mean{" "}
                        <strong>{col.numericStats.mean}</strong> • median{" "}
                        <strong>{col.numericStats.median}</strong> • sd{" "}
                        <strong>{col.numericStats.stdDev}</strong>
                      </div>
                    )}
                    {col.dateStats && (
                      <div>
                        Date range:{" "}
                        <strong className="font-mono">
                          {col.dateStats.minDate}
                        </strong>{" "}
                        →{" "}
                        <strong className="font-mono">
                          {col.dateStats.maxDate}
                        </strong>{" "}
                        ({col.dateStats.spanDays} days)
                      </div>
                    )}
                    {col.minLength !== null && col.maxLength !== null && (
                      <div>
                        Text length: <strong>{col.minLength}</strong>–
                        <strong>{col.maxLength}</strong> chars
                      </div>
                    )}
                    {col.topValues.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Top:{" "}
                        {col.topValues
                          .slice(0, 2)
                          .map((t) => `"${t.value}" (${t.count})`)
                          .join(", ")}
                      </div>
                    )}
                    {col.isMixedType && (
                      <div className="text-[11px] text-pink-700">
                        Mix:{" "}
                        {col.mixedTypeBreakdown
                          .map((b) => `${b.type} ${b.count}`)
                          .join(" • ")}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap">
                    {col.invalidCount > 0 ? (
                      <span className="font-medium text-rose-700">
                        {col.invalidCount} ({col.invalidExamples.join(", ")})
                      </span>
                    ) : (
                      <span className="text-emerald-700">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginated raw row preview */}
      {previewRows.length > 0 && (
        <DataPreviewTable
          datasetName={profile.datasetName}
          columns={profile.columns.map((c) => c.name)}
          rows={previewRows}
          parseMeta={parseMeta}
        />
      )}
    </div>
  );
}
