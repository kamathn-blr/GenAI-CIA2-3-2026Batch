"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
} from "lucide-react";
import { ActiveDatasetBanner } from "@/components/ActiveDatasetBanner";
import { useDataset } from "@/components/DatasetContext";
import { EmptyDatasetState } from "@/components/EmptyDatasetState";
import {
  buildExportFilename,
  exportAsMarkdown,
  exportDictionaryAsCsv,
  exportDictionaryAsJson,
  exportProfileAsJson,
} from "@/lib/export/formatters";
import { CodeOutput } from "@/components/CodeOutput";

type PreviewFormat = "report_md" | "profile_json" | "dict_csv" | "dict_json";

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

export default function ExportReportsPage() {
  const { profile, dictionary } = useDataset();
  const [previewFormat, setPreviewFormat] = useState<PreviewFormat>("report_md");
  const [copied, setCopied] = useState(false);
  const [lastDownloaded, setLastDownloaded] = useState<string | null>(null);

  const bundle = useMemo(() => {
    if (!profile || !dictionary) return null;
    const now = new Date();
    return {
      profile_json: {
        content: exportProfileAsJson(profile),
        filename: buildExportFilename(profile.datasetName, "profile", "json", now),
        mime: "application/json;charset=utf-8",
      },
      dict_csv: {
        content: exportDictionaryAsCsv(dictionary),
        filename: buildExportFilename(profile.datasetName, "dictionary", "csv", now),
        mime: "text/csv;charset=utf-8",
      },
      dict_json: {
        content: exportDictionaryAsJson(dictionary),
        filename: buildExportFilename(profile.datasetName, "dictionary", "json", now),
        mime: "application/json;charset=utf-8",
      },
      report_md: {
        content: exportAsMarkdown(profile, dictionary),
        filename: buildExportFilename(profile.datasetName, "report", "md", now),
        mime: "text/markdown;charset=utf-8",
      },
    };
  }, [profile, dictionary]);

  if (!profile || !dictionary || !bundle) {
    return (
      <EmptyDatasetState
        title="Nothing Ready to Export Yet"
        description="Upload a CSV file or load a sample dataset to preview and download the dataset profile JSON, data dictionary CSV/JSON, and full human-readable profiling report."
      />
    );
  }

  const handleDownload = (key: PreviewFormat) => {
    const file = bundle[key];
    triggerDownload(file.content, file.filename, file.mime);
    setLastDownloaded(file.filename);
    setPreviewFormat(key);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(bundle[previewFormat].content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const formatCards: {
    key: PreviewFormat;
    title: string;
    desc: string;
    cta: string;
    icon: React.ComponentType<{ className?: string }>;
    accentBg: string;
    accentText: string;
  }[] = [
    {
      key: "profile_json",
      title: "1. Dataset Profile (JSON)",
      desc: `Full statistical profile, quality scores, column stats, and warnings (${(
        bundle.profile_json.content.length / 1024
      ).toFixed(1)} KB)`,
      cta: "Download Profile JSON",
      icon: FileJson,
      accentBg: "bg-indigo-50",
      accentText: "text-indigo-600",
    },
    {
      key: "dict_csv",
      title: "2. Data Dictionary (CSV)",
      desc: `Excel-ready UTF-8 CSV with BOM, proper comma & quote escaping (${(
        bundle.dict_csv.content.length / 1024
      ).toFixed(1)} KB)`,
      cta: "Download Dictionary CSV",
      icon: FileSpreadsheet,
      accentBg: "bg-emerald-50",
      accentText: "text-emerald-700",
    },
    {
      key: "dict_json",
      title: "3. Data Dictionary (JSON)",
      desc: `Structured dictionary entries, ID flags, sources, and observations (${(
        bundle.dict_json.content.length / 1024
      ).toFixed(1)} KB)`,
      cta: "Download Dictionary JSON",
      icon: FileJson,
      accentBg: "bg-sky-50",
      accentText: "text-sky-700",
    },
    {
      key: "report_md",
      title: "4. Profiling Report (MD)",
      desc: `Human-readable report with title, stats, quality, dictionary, AI insights & date (${(
        bundle.report_md.content.length / 1024
      ).toFixed(1)} KB)`,
      cta: "Download Report (.md)",
      icon: FileText,
      accentBg: "bg-slate-100",
      accentText: "text-slate-700",
    },
  ];

  return (
    <div className="space-y-6">
      <ActiveDatasetBanner />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {formatCards.map((card) => {
          const Icon = card.icon;
          const file = bundle[card.key];
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleDownload(card.key)}
              className="xeno-card rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-indigo-300 hover:shadow-sm transition-all flex flex-col justify-between"
            >
              <div>
                <div
                  className={`h-9 w-9 rounded-lg flex items-center justify-center ${card.accentBg} ${card.accentText}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="mt-3 text-sm font-semibold text-slate-900">
                  {card.title}
                </div>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  {card.desc}
                </p>
                <div
                  className="mt-2 font-mono text-[10px] text-slate-400 truncate"
                  title={file.filename}
                >
                  {file.filename}
                </div>
              </div>
              <div
                className={`mt-4 inline-flex items-center gap-1 text-xs font-semibold ${card.accentText}`}
              >
                <Download className="h-3.5 w-3.5" />
                {card.cta}
              </div>
            </button>
          );
        })}
      </div>

      {/* Print / PDF + Last Download Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="text-slate-600">
          {lastDownloaded ? (
            <span className="text-emerald-700 font-medium">
              Downloaded <code className="font-mono">{lastDownloaded}</code> using
              current analysis results.
            </span>
          ) : (
            <span>
              All exports reflect your live loaded dataset, including any manual
              dictionary edits and AI insights.
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / Save PDF
        </button>
      </div>

      {/* Live Inline Preview */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="no-print border-b border-slate-200 px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { key: "report_md" as const, label: "Report (.md)" },
              { key: "profile_json" as const, label: "Profile (.json)" },
              { key: "dict_csv" as const, label: "Dictionary (.csv)" },
              { key: "dict_json" as const, label: "Dictionary (.json)" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPreviewFormat(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  previewFormat === tab.key
                    ? "bg-white text-indigo-700 border border-slate-200 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied!" : "Copy Content"}
          </button>
        </div>
        <CodeOutput
          code={bundle[previewFormat].content.replace(/^\uFEFF/, "")}
          language={
            previewFormat === "report_md"
              ? "markdown"
              : previewFormat === "dict_csv"
                ? "csv"
                : "json"
          }
          className="max-h-[500px] !rounded-none !border-0 !border-l-2 !border-l-cyan-400"
        />
      </div>
    </div>
  );
}
