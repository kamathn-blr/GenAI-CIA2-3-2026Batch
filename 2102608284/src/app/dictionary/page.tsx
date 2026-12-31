"use client";

import Link from "next/link";
import { Download, FileJson, FileSpreadsheet, Loader2, Sparkles } from "lucide-react";
import { ActiveDatasetBanner } from "@/components/ActiveDatasetBanner";
import { useDataset } from "@/components/DatasetContext";
import { DictionaryTable } from "@/components/DictionaryTable";
import { EmptyDatasetState } from "@/components/EmptyDatasetState";
import { exportAsJson, exportDictionaryAsCsv } from "@/lib/export/formatters";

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

export default function DataDictionaryPage() {
  const {
    profile,
    dictionary,
    enriching,
    enrichWithGemini,
    updateDictionaryEntry,
  } = useDataset();

  if (!profile || !dictionary) {
    return (
      <EmptyDatasetState
        title="No Data Dictionary Generated Yet"
        description="Upload a CSV file or load a sample dataset to automatically generate a deterministic, searchable, sortable, and editable data dictionary for every column."
      />
    );
  }

  const slug = profile.datasetName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (
    <div className="space-y-6">
      <ActiveDatasetBanner />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Generated deterministically from profiling results (works even without AI).
          Click <strong>Edit</strong> on any column to customize its suggested field
          name and description.
        </p>

        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={enriching}
            onClick={enrichWithGemini}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {enriching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {enriching ? "Enriching..." : "Enrich with Gemini AI"}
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() =>
              triggerDownload(
                exportAsJson(profile, dictionary),
                `${slug}-dictionary.json`,
                "application/json"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileJson className="h-4 w-4 text-indigo-600" />
            Export JSON
          </button>

          <Link
            href="/export"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Download className="h-4 w-4 text-slate-500" />
            More
          </Link>
        </div>
      </div>

      <DictionaryTable
        entries={dictionary.entries}
        onUpdateEntry={updateDictionaryEntry}
      />
    </div>
  );
}
