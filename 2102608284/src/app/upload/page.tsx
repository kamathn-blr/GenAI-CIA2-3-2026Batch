"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Info,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { UploadZone } from "@/components/UploadZone";
import { DataPreviewTable } from "@/components/DataPreviewTable";
import { useDataset } from "@/components/DatasetContext";

export default function UploadPage() {
  const {
    loadCsvText,
    error,
    setError,
    profile,
    previewRows,
    parseMeta,
    isSampleData,
    resetDataset,
  } = useDataset();

  const handleLoaded = (csvText: string, fileName: string, isSample = false) => {
    loadCsvText(csvText, fileName, isSample);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleError = (msg: string) => {
    setError(msg);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 flex items-start justify-between gap-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">Could not upload CSV file</div>
              <p className="text-xs sm:text-sm leading-relaxed">{error}</p>
              {profile && (
                <p className="text-xs text-red-700">
                  Your previously loaded dataset (<span className="font-mono">{profile.datasetName}</span>) was kept unchanged.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss upload error"
            onClick={() => setError(null)}
            className="rounded p-1 text-red-500 hover:bg-red-100 hover:text-red-800 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {profile && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-emerald-950">
                    CSV Parsed Successfully:
                  </span>
                  <code className="font-mono text-xs bg-white border border-emerald-200 px-2 py-0.5 rounded text-emerald-900">
                    {profile.datasetName}
                  </code>
                  {isSampleData && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                      Sample Data
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-800 mt-1">
                  <strong>{profile.rowCount}</strong> data rows •{" "}
                  <strong>{profile.columnCount}</strong> columns •{" "}
                  <strong>{profile.missingCells}</strong> missing cell(s) •{" "}
                  <strong>{profile.duplicateRowCount}</strong> duplicate row(s) •
                  Quality Score{" "}
                  <strong>
                    {profile.quality.overallScore}/100 ({profile.quality.grade})
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                View Dataset Profile
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/dictionary"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100/50"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Data Dictionary
              </Link>
              <button
                type="button"
                onClick={resetDataset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paginated real data preview right after parsing */}
      {profile && previewRows.length > 0 && (
        <DataPreviewTable
          datasetName={profile.datasetName}
          columns={profile.columns.map((c) => c.name)}
          rows={previewRows}
          parseMeta={parseMeta}
        />
      )}

      <UploadZone onCsvLoaded={handleLoaded} onError={handleError} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Info className="h-4 w-4 text-indigo-600" />
            Supported CSV Rules &amp; Validation
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <li>• First row must be non-empty column headers.</li>
            <li>• Rejects non-CSV, binary, empty, header-only, and oversized files.</li>
            <li>• Properly parses quoted text, commas inside quotes, escaped quotes (<code className="font-mono">&quot;&quot;</code>), and Windows/Mac/Linux line endings.</li>
            <li>• Reports the exact row number for unclosed quotes or mismatched column counts.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Real Results Only
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <li>• Every preview row, count, missing cell, and duplicate is computed directly from your uploaded CSV.</li>
            <li>• Zero hardcoded or fake statistics are ever used for uploaded files.</li>
            <li>• Missing tokens detected: blank, <code className="font-mono">null</code>, <code className="font-mono">N/A</code>, <code className="font-mono">NA</code>, <code className="font-mono">none</code>, <code className="font-mono">-</code>.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
