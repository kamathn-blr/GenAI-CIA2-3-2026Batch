"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  TableProperties,
} from "lucide-react";
import { UploadZone } from "./UploadZone";
import { QualityCharts } from "./QualityCharts";
import { DictionaryTable } from "./DictionaryTable";
import {
  buildEnrichmentRequestPayload,
  profileCsvText,
} from "@/lib/profiler/profiler";
import {
  exportAsJson,
  exportAsMarkdown,
  exportDictionaryAsCsv,
} from "@/lib/export/formatters";
import type {
  DataDictionaryDocument,
  DataDictionaryEntry,
  DatasetProfile,
} from "@/lib/profiler/types";

type ActiveTab = "overview" | "dictionary" | "issues" | "stats";

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface ProfilerWorkspaceProps {
  initialProfile?: DatasetProfile | null;
  initialDictionary?: DataDictionaryDocument | null;
  readOnly?: boolean;
}

export function ProfilerWorkspace({
  initialProfile = null,
  initialDictionary = null,
  readOnly = false,
}: ProfilerWorkspaceProps) {
  const [profile, setProfile] = useState<DatasetProfile | null>(initialProfile);
  const [dictionary, setDictionary] = useState<DataDictionaryDocument | null>(
    initialDictionary
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const handleCsvLoaded = (csvText: string, fileName: string) => {
    setError(null);
    setStatusMessage(null);
    setSavedId(null);
    try {
      const result = profileCsvText(csvText, fileName);
      setProfile(result.profile);
      setDictionary(result.dictionary);
      setActiveTab("overview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to profile CSV.");
    }
  };

  const handleReset = () => {
    setProfile(null);
    setDictionary(null);
    setError(null);
    setStatusMessage(null);
    setSavedId(null);
    setActiveTab("overview");
  };

  const handleEnrich = async () => {
    if (!profile || !dictionary) return;
    setError(null);
    setStatusMessage(null);
    setEnriching(true);

    try {
      const payload = buildEnrichmentRequestPayload(profile);
      const res = await fetch("/api/internal/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gemini enrichment failed.");
      }

      const byCol = new Map<
        string,
        {
          columnName: string;
          suggestedFieldName?: string;
          description: string;
          semanticRole: DataDictionaryEntry["semanticRole"];
          piiSensitivity: DataDictionaryEntry["piiSensitivity"];
          qualityNotes: string;
          businessTags: string[];
        }
      >();
      for (const item of json.columns ?? []) {
        byCol.set(item.columnName, item);
      }

      setDictionary({
        ...dictionary,
        aiEnriched: true,
        enrichmentSummary: {
          datasetDomain: json.datasetDomain,
          datasetSummary: json.datasetSummary,
          recommendations: json.recommendations ?? [],
          anomalyExplanations: json.anomalyExplanations ?? [],
          modelUsed: json.modelUsed,
          enrichedAt: json.enrichedAt,
        },
        entries: dictionary.entries.map((entry) => {
          const match = byCol.get(entry.columnName);
          if (!match) return entry;
          return {
            ...entry,
            readableName:
              !entry.userEdited && match.suggestedFieldName
                ? match.suggestedFieldName
                : entry.readableName,
            description: match.description,
            descriptionSource: "gemini_ai",
            semanticRole: match.semanticRole,
            piiSensitivity: match.piiSensitivity,
            qualityNotes: match.qualityNotes || entry.qualityNotes,
            businessTags: match.businessTags ?? [],
            aiEnriched: true,
          };
        }),
      });
      setStatusMessage(
        `Dictionary enriched with Gemini (${json.modelUsed}). Review or edit descriptions in the Data Dictionary tab.`
      );
      setActiveTab("dictionary");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not enrich dictionary."
      );
    } finally {
      setEnriching(false);
    }
  };

  const handleSave = async () => {
    if (!profile || !dictionary) return;
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const res = await fetch("/api/internal/datasets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.datasetName,
          profile,
          dictionary,
          aiEnriched: dictionary.aiEnriched,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Could not save dataset.");
      }
      setSavedId(json.dataset?.id ?? null);
      setStatusMessage("Dataset profile and data dictionary saved to History.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateEntry = (
    columnName: string,
    updates: Partial<DataDictionaryEntry>
  ) => {
    if (!dictionary) return;
    setDictionary({
      ...dictionary,
      entries: dictionary.entries.map((e) =>
        e.columnName === columnName ? { ...e, ...updates } : e
      ),
    });
  };

  const slug = (profile?.datasetName ?? "dataset")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  if (!profile || !dictionary) {
    return (
      <div className="space-y-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 border border-indigo-200">
            <Sparkles className="h-3.5 w-3.5" />
            Generative AI Data Engineering Tool
          </div>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Dataset Profiling &amp; Automatic Data Dictionary Generator
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            Upload any CSV file to inspect data types, quality scores, missing
            values, duplicates, and distributions — then enrich a professional
            data dictionary with <strong>Gemini AI</strong> and export reports or
            call the documented external API.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <UploadZone onCsvLoaded={handleCsvLoaded} onError={setError} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {[
            {
              title: "1. Exact Profiling",
              desc: "Pure TypeScript computes column types, missingness, duplicates, and numeric stats with zero hallucinations.",
            },
            {
              title: "2. Gemini Enrichment",
              desc: "Compact column summaries are sent server-side to Gemini to draft descriptions, semantic roles, and PII flags.",
            },
            {
              title: "3. Exports & REST API",
              desc: "Export JSON, CSV, Markdown, or PDF, or integrate programmatically with scoped /api/v1 endpoints.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                {card.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Action bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 font-mono break-all">
              {profile.datasetName}
            </h1>
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200">
              Grade {profile.quality.grade} ({profile.quality.overallScore}/100)
            </span>
            {dictionary.aiEnriched && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                <Sparkles className="h-3 w-3" />
                AI Enriched
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Profiled {profile.rowCount} rows × {profile.columnCount} columns •{" "}
            {(profile.estimatedSizeBytes / 1024).toFixed(1)} KB
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {!readOnly && (
            <button
              type="button"
              disabled={enriching}
              onClick={handleEnrich}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              {enriching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {enriching ? "Enriching..." : "Enrich with Gemini AI"}
            </button>
          )}

          {!readOnly && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savedId ? "Saved" : "Save"}
            </button>
          )}

          {/* Export buttons */}
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  exportAsJson(profile, dictionary),
                  `${slug}-report.json`,
                  "application/json"
                )
              }
              title="Export JSON"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 border-r border-slate-200"
            >
              <FileJson className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  exportDictionaryAsCsv(dictionary),
                  `${slug}-dictionary.csv`,
                  "text/csv"
                )
              }
              title="Export CSV dictionary"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 border-r border-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  exportAsMarkdown(profile, dictionary),
                  `${slug}-report.md`,
                  "text/markdown"
                )
              }
              title="Export Markdown report"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 border-r border-slate-200"
            >
              <FileText className="h-3.5 w-3.5" />
              MD
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              title="Print / Save as PDF"
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              New CSV
            </button>
          )}
        </div>
      </div>

      {/* Feedback banners */}
      {error && (
        <div className="no-print rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {statusMessage && (
        <div className="no-print rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          {savedId && (
            <Link
              href={`/datasets/${savedId}`}
              className="text-xs font-semibold underline hover:text-emerald-950 shrink-0"
            >
              Open Saved Link
            </Link>
          )}
        </div>
      )}

      {/* AI Overview Banner */}
      {dictionary.enrichmentSummary && (
        <div className="print-card rounded-xl border border-indigo-200 bg-indigo-50/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Gemini Overview — {dictionary.enrichmentSummary.datasetDomain}
            </div>
            <span className="text-[11px] font-mono text-indigo-700 bg-white border border-indigo-200 rounded px-2 py-0.5">
              {dictionary.enrichmentSummary.modelUsed}
            </span>
          </div>
          <p className="mt-2 text-sm text-indigo-950 leading-relaxed">
            {dictionary.enrichmentSummary.datasetSummary}
          </p>
          {dictionary.enrichmentSummary.recommendations.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-indigo-900">
              {dictionary.enrichmentSummary.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="print-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Quality Score</div>
          <div className="mt-1 text-2xl font-bold text-indigo-600">
            {profile.quality.overallScore}
            <span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Grade {profile.quality.grade}
          </div>
        </div>
        <div className="print-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Rows</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {profile.rowCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {profile.columnCount} columns
          </div>
        </div>
        <div className="print-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Completeness</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {profile.quality.completenessScore}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Weight: 55% of score
          </div>
        </div>
        <div className="print-card rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Missing Cells</div>
          <div
            className={`mt-1 text-2xl font-bold ${
              profile.missingCells > 0 ? "text-amber-600" : "text-slate-900"
            }`}
          >
            {profile.missingCells}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {profile.missingPct}% of {profile.totalCells} cells
          </div>
        </div>
        <div className="print-card rounded-xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Duplicate Rows</div>
          <div
            className={`mt-1 text-2xl font-bold ${
              profile.duplicateRowCount > 0 ? "text-rose-600" : "text-slate-900"
            }`}
          >
            {profile.duplicateRowCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {profile.duplicateRowPct}% of rows
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print border-b border-slate-200 flex gap-1 overflow-x-auto">
        {[
          { id: "overview", label: "Overview & Charts", icon: BarChart3 },
          { id: "dictionary", label: "Data Dictionary", icon: BookOpen },
          {
            id: "issues",
            label: `Missing & Duplicates (${profile.missingCells + profile.duplicateRowCount})`,
            icon: AlertTriangle,
          },
          { id: "stats", label: "Column Statistics", icon: TableProperties },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id as ActiveTab)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === id
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Score formula transparency */}
          <div className="print-card rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <strong className="text-slate-900">How Quality Score works:</strong>{" "}
              Completeness ({profile.quality.completenessScore}% × 0.55) +
              Uniqueness ({profile.quality.uniquenessScore}% × 0.25) + Type
              Consistency ({profile.quality.consistencyScore}% × 0.20) ={" "}
              <strong className="text-indigo-700">
                {profile.quality.overallScore}/100
              </strong>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("dictionary")}
              className="no-print text-xs font-semibold text-indigo-600 hover:text-indigo-800 shrink-0"
            >
              Open Data Dictionary →
            </button>
          </div>

          <QualityCharts profile={profile} />
        </div>
      )}

      {activeTab === "dictionary" && (
        <DictionaryTable
          entries={dictionary.entries}
          onUpdateEntry={readOnly ? undefined : handleUpdateEntry}
          readOnly={readOnly}
        />
      )}

      {activeTab === "issues" && (
        <div className="space-y-6">
          {/* Warnings */}
          <div className="print-card rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Automated Data Quality Warnings
            </h3>
            {profile.warnings.length === 0 ? (
              <p className="mt-2 text-sm text-emerald-700">
                No major data quality issues detected!
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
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

          {/* Missing values breakdown */}
          <div className="print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">
                Missing Values per Column
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 bg-slate-50/50">
                    <th className="px-4 py-2.5">Column</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Missing Count</th>
                    <th className="px-4 py-2.5">Missing %</th>
                    <th className="px-4 py-2.5 w-48">Bar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profile.columns
                    .slice()
                    .sort((a, b) => b.missingCount - a.missingCount)
                    .map((col) => (
                      <tr key={col.name}>
                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-900">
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
                              className="h-full bg-amber-500 rounded-full"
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

          {/* Duplicate row preview */}
          <div className="print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">
                Duplicate Rows ({profile.duplicateRowCount})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing up to 10 exact duplicate rows detected in the dataset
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
                      <th className="px-3 py-2 whitespace-nowrap">Matches Row</th>
                      {profile.columns.map((c) => (
                        <th key={c.name} className="px-3 py-2 whitespace-nowrap font-mono">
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
        </div>
      )}

      {activeTab === "stats" && (
        <div className="print-card rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="px-4 py-3">Column</th>
                  <th className="px-4 py-3">Type (Conf.)</th>
                  <th className="px-4 py-3">Non-Null</th>
                  <th className="px-4 py-3">Unique</th>
                  <th className="px-4 py-3">Numeric Summary / Length</th>
                  <th className="px-4 py-3">Format Mismatches</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile.columns.map((col) => (
                  <tr key={col.name} className="align-top">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {col.name}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {col.inferredType}{" "}
                      <span className="text-slate-400">
                        ({col.typeConfidence}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {col.nonNullCount}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {col.uniqueCount}{" "}
                      <span className="text-slate-400">({col.uniquePct}%)</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {col.numericStats ? (
                        <div>
                          min <strong>{col.numericStats.min}</strong> • max{" "}
                          <strong>{col.numericStats.max}</strong> • mean{" "}
                          <strong>{col.numericStats.mean}</strong> • median{" "}
                          <strong>{col.numericStats.median}</strong> • sd{" "}
                          <strong>{col.numericStats.stdDev}</strong>
                        </div>
                      ) : col.minLength !== null ? (
                        <div>
                          Length {col.minLength}–{col.maxLength} chars
                        </div>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {col.invalidCount > 0 ? (
                        <span className="text-rose-700 font-medium">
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
      )}

      {/* Subtle footer link for API learners */}
      {!readOnly && (
        <div className="no-print rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-indigo-500" />
            <span>
              Want to automate this workflow from Python, Postman, or another app?
            </span>
          </div>
          <Link
            href="/docs"
            className="font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
          >
            View External API Docs →
          </Link>
        </div>
      )}
    </div>
  );
}
