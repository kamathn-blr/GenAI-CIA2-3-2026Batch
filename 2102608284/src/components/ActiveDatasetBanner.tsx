"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import { useDataset } from "./DatasetContext";

export function ActiveDatasetBanner() {
  const {
    profile,
    dictionary,
    isSampleData,
    enrichmentSource,
    saving,
    savedId,
    error,
    statusMessage,
    clearNotifications,
    saveToHistory,
    resetDataset,
  } = useDataset();

  if (!profile || !dictionary) return null;

  return (
    <div className="space-y-3">
      <div className="xeno-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-slate-900 break-all">
              {profile.datasetName}
            </span>
            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              Quality {profile.quality.overallScore}/100 ({profile.quality.grade})
            </span>
            {isSampleData && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Sample Dataset
              </span>
            )}
            {enrichmentSource === "gemini" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <Sparkles className="h-3 w-3" />
                Live Gemini AI
              </span>
            )}
            {enrichmentSource === "sample_preview" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                Demo AI Preview
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {profile.rowCount} rows × {profile.columnCount} columns •{" "}
            {(profile.estimatedSizeBytes / 1024).toFixed(1)} KB
          </p>
        </div>

        <div className="no-print flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={saveToHistory}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {savedId ? "Saved" : "Save"}
          </button>
          <button
            type="button"
            onClick={resetDataset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="no-print rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-700 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss error message"
            onClick={clearNotifications}
            className="rounded p-0.5 text-red-500 hover:bg-red-100 hover:text-red-800 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="no-print rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {savedId && (
              <Link
                href={`/datasets/${savedId}`}
                className="text-xs font-semibold underline hover:text-emerald-950"
              >
                Open Saved Link
              </Link>
            )}
            <button
              type="button"
              aria-label="Dismiss status message"
              onClick={clearNotifications}
              className="rounded p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
