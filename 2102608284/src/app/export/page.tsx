"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  Sparkles,
  Wand2,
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
import {
  cleanDatasetRows,
  generatePandasSnippet,
  generateSqlSchema,
  type CleaningOptions,
} from "@/lib/export/transformers";
import { CodeOutput } from "@/components/CodeOutput";

type PreviewFormat =
  | "report_md"
  | "profile_json"
  | "dict_csv"
  | "dict_json"
  | "sql_ddl"
  | "pandas_py";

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

function slugForFile(datasetName: string): string {
  const base = datasetName.replace(/\.[^.]+$/, "");
  return (
    base
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "dataset"
  );
}

export default function ExportReportsPage() {
  const router = useRouter();
  const { profile, dictionary, previewRows, loadCsvText } = useDataset();
  const [previewFormat, setPreviewFormat] = useState<PreviewFormat>("report_md");
  const [copied, setCopied] = useState(false);
  const [lastDownloaded, setLastDownloaded] = useState<string | null>(null);
  const [cleanOpts, setCleanOpts] = useState<CleaningOptions>({
    trimWhitespace: true,
    standardizeMissing: true,
    removeDuplicates: true,
    normalizeHeaders: false,
  });

  const bundle = useMemo(() => {
    if (!profile || !dictionary) return null;
    const now = new Date();
    const isoDate = now.toISOString().slice(0, 10);
    const slug = slugForFile(profile.datasetName);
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
      sql_ddl: {
        content: generateSqlSchema(profile, dictionary),
        filename: `${slug}-schema-${isoDate}.sql`,
        mime: "text/sql;charset=utf-8",
      },
      pandas_py: {
        content: generatePandasSnippet(profile),
        filename: `${slug}-loader-${isoDate}.py`,
        mime: "text/x-python;charset=utf-8",
      },
    };
  }, [profile, dictionary]);

  const cleanedResult = useMemo(() => {
    if (!profile) return null;
    const headers = profile.columns.map((c) => c.name);
    return cleanDatasetRows(previewRows, headers, cleanOpts);
  }, [profile, previewRows, cleanOpts]);

  if (!profile || !dictionary || !bundle || !cleanedResult) {
    return (
      <EmptyDatasetState
        title="Nothing Ready to Export Yet"
        description="Upload a CSV file or load a sample dataset to preview and download reports, SQL/Python schemas, and cleaned CSV exports."
      />
    );
  }

  const handleDownload = (key: PreviewFormat) => {
    const file = bundle[key];
    triggerDownload(file.content, file.filename, file.mime);
    setLastDownloaded(file.filename);
    setPreviewFormat(key);
  };

  const handleDownloadCleaned = () => {
    const isoDate = new Date().toISOString().slice(0, 10);
    const filename = `${slugForFile(profile.datasetName)}-cleaned-${isoDate}.csv`;
    triggerDownload(cleanedResult.csv, filename, "text/csv;charset=utf-8");
    setLastDownloaded(filename);
  };

  const handleCleanAndReprofile = () => {
    const cleanName = `${slugForFile(profile.datasetName)}_cleaned.csv`;
    const ok = loadCsvText(cleanedResult.csv, cleanName, false);
    if (ok) {
      router.push("/profile");
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(bundle[previewFormat].content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const totalChanges =
    cleanedResult.duplicatesRemoved +
    cleanedResult.cellsTrimmed +
    cleanedResult.missingStandardized +
    cleanedResult.headersRenamed;

  const formatCards: {
    key: PreviewFormat;
    title: string;
    desc: string;
    sizeLabel: string;
    cta: string;
    icon: React.ComponentType<{ className?: string }>;
    accentBg: string;
    accentText: string;
  }[] = [
    {
      key: "profile_json",
      title: "1. Dataset Profile (JSON)",
      desc: "Full stats, quality score, and warnings",
      sizeLabel: `${(bundle.profile_json.content.length / 1024).toFixed(1)} KB`,
      cta: "Download JSON",
      icon: FileJson,
      accentBg: "bg-indigo-50",
      accentText: "text-indigo-600",
    },
    {
      key: "dict_csv",
      title: "2. Data Dictionary (CSV)",
      desc: "Excel-ready UTF-8 CSV with BOM & escaping",
      sizeLabel: `${(bundle.dict_csv.content.length / 1024).toFixed(1)} KB`,
      cta: "Download CSV",
      icon: FileSpreadsheet,
      accentBg: "bg-emerald-50",
      accentText: "text-emerald-700",
    },
    {
      key: "dict_json",
      title: "3. Data Dictionary (JSON)",
      desc: "Entries, ID flags, sources & observations",
      sizeLabel: `${(bundle.dict_json.content.length / 1024).toFixed(1)} KB`,
      cta: "Download JSON",
      icon: FileJson,
      accentBg: "bg-sky-50",
      accentText: "text-sky-700",
    },
    {
      key: "report_md",
      title: "4. Profiling Report (MD)",
      desc: "Readable report with summary, dictionary & AI",
      sizeLabel: `${(bundle.report_md.content.length / 1024).toFixed(1)} KB`,
      cta: "Download .md",
      icon: FileText,
      accentBg: "bg-slate-100",
      accentText: "text-slate-700",
    },
    {
      key: "sql_ddl",
      title: "5. PostgreSQL Schema (.sql)",
      desc: "CREATE TABLE with types, NOT NULL, PK & comments",
      sizeLabel: `${(bundle.sql_ddl.content.length / 1024).toFixed(1)} KB`,
      cta: "Download .sql",
      icon: Database,
      accentBg: "bg-violet-50",
      accentText: "text-violet-300",
    },
    {
      key: "pandas_py",
      title: "6. Python pandas (.py)",
      desc: "Typed pd.read_csv() + quality checks for Colab",
      sizeLabel: `${(bundle.pandas_py.content.length / 1024).toFixed(1)} KB`,
      cta: "Download .py",
      icon: Code2,
      accentBg: "bg-amber-50",
      accentText: "text-amber-700",
    },
  ];

  return (
    <div className="space-y-6">
      <ActiveDatasetBanner />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {formatCards.map((card) => {
          const Icon = card.icon;
          const file = bundle[card.key];
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleDownload(card.key)}
              className="xeno-card rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-indigo-300 hover:shadow-sm transition-all flex flex-col justify-between cursor-pointer"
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
                  {card.desc}{" "}
                  <span className="whitespace-nowrap font-mono text-[11px] text-slate-400">
                    ({card.sizeLabel})
                  </span>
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

      {/* Actionable One-Click CSV Cleaner + Live Re-Profile */}
      <section className="no-print xeno-card rounded-xl border border-cyan-400/25 bg-[#07152b]/85 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wand2 className="h-4 w-4 text-cyan-300" />
              One-Click CSV Cleaner &amp; Live Re-Profiler
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                Deterministic
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Preview exact row/cell changes before downloading a cleaned CSV or
              re-profiling it live to verify the improved quality score.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCleaned}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/12 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/20 transition-all cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download Cleaned CSV
            </button>
            <button
              type="button"
              onClick={handleCleanAndReprofile}
              className="xeno-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Clean &amp; Re-Profile
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {(
            [
              {
                key: "removeDuplicates",
                label: "Remove exact duplicate rows",
                stat: `${cleanedResult.duplicatesRemoved} row(s)`,
              },
              {
                key: "trimWhitespace",
                label: "Trim & collapse whitespace",
                stat: `${cleanedResult.cellsTrimmed} cell(s)`,
              },
              {
                key: "standardizeMissing",
                label: "Standardize NA/null tokens",
                stat: `${cleanedResult.missingStandardized} cell(s)`,
              },
              {
                key: "normalizeHeaders",
                label: "Normalize headers to snake_case",
                stat: `${cleanedResult.headersRenamed} header(s)`,
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#040c1b]/80 px-3 py-2.5 cursor-pointer hover:border-cyan-400/40 transition-colors"
            >
              <input
                type="checkbox"
                checked={cleanOpts[item.key]}
                onChange={(e) =>
                  setCleanOpts((prev) => ({
                    ...prev,
                    [item.key]: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded"
              />
              <div className="min-w-0">
                <div className="font-medium text-slate-100 leading-tight">
                  {item.label}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-cyan-300">
                  Affects: {item.stat}
                </div>
              </div>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 border-t border-white/10 pt-3 tabular-nums">
          <span>
            Rows:{" "}
            <strong className="text-white">
              {cleanedResult.originalRowCount} → {cleanedResult.cleanedRowCount}
            </strong>
          </span>
          <span>
            Total fixes:{" "}
            <strong className={totalChanges > 0 ? "text-emerald-300" : "text-slate-400"}>
              {totalChanges}
            </strong>
          </span>
          {cleanedResult.duplicatesRemoved > 0 && (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Uniqueness score will jump to 100% after re-profiling!
            </span>
          )}
        </div>
      </section>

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
              All exports reflect your live loaded dataset, including manual
              dictionary edits and AI insights.
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
              { key: "sql_ddl" as const, label: "SQL Schema (.sql)" },
              { key: "pandas_py" as const, label: "pandas (.py)" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPreviewFormat(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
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
                : previewFormat === "sql_ddl"
                  ? "sql"
                  : previewFormat === "pandas_py"
                    ? "python"
                    : "json"
          }
          className="max-h-[500px] !rounded-none !border-0 !border-l-2 !border-l-cyan-400"
        />
      </div>
    </div>
  );
}
