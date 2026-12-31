"use client";

import { useRef, useState } from "react";
import { Download, FileUp, Loader2, Sparkles, TableProperties } from "lucide-react";
import {
  DEFAULT_MAX_CSV_SIZE_MB,
  MAX_CSV_SIZE_OPTIONS_MB,
  validateCsvFile,
} from "@/lib/profiler/profiler";

interface UploadZoneProps {
  onCsvLoaded: (csvText: string, fileName: string, isSample?: boolean) => void;
  onError: (message: string) => void;
  initialMaxSizeMb?: number;
}

const SAMPLE_DATASETS = [
  {
    name: "ecommerce_sales.csv",
    label: "E-Commerce Sales",
    hint: "20 rows • 11 columns • quoted commas, missing emails, duplicates, invalid email",
    path: "/samples/ecommerce_sales.csv",
  },
  {
    name: "student_records.csv",
    label: "Student Records",
    hint: "16 rows • 10 columns • GPA stats, booleans, missing grades, duplicate row",
    path: "/samples/student_records.csv",
  },
];

export function UploadZone({
  onCsvLoaded,
  onError,
  initialMaxSizeMb = DEFAULT_MAX_CSV_SIZE_MB,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);
  const [maxSizeMb, setMaxSizeMb] = useState<number>(initialMaxSizeMb);

  const handleFile = (file: File | undefined) => {
    if (!file) return;

    const validationError = validateCsvFile(
      file.name,
      file.type,
      file.size,
      maxSizeMb
    );
    if (validationError) {
      onError(validationError);
      return;
    }

    setReadingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      setReadingFile(false);
      onCsvLoaded(String(reader.result ?? ""), file.name, false);
    };
    reader.onerror = () => {
      setReadingFile(false);
      onError(`Could not read "${file.name}". Please check file permissions and try again.`);
    };
    reader.readAsText(file, "UTF-8");
  };

  const loadSample = async (sample: (typeof SAMPLE_DATASETS)[number]) => {
    setLoadingSample(sample.name);
    try {
      const res = await fetch(sample.path);
      if (!res.ok) throw new Error("Failed to load sample CSV file.");
      const text = await res.text();
      onCsvLoaded(text, sample.name, true);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : "Could not load sample dataset."
      );
    } finally {
      setLoadingSample(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configurable file size limit bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
        <span>
          Accepts UTF-8 <strong>.csv</strong> files (supports quoted fields,
          commas inside values, CRLF/LF/CR line endings).
        </span>
        <label className="inline-flex items-center gap-2 shrink-0">
          <span className="font-medium text-slate-700">Max file size:</span>
          <select
            value={maxSizeMb}
            onChange={(e) => setMaxSizeMb(Number(e.target.value))}
            aria-label="Maximum CSV file size limit"
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            {MAX_CSV_SIZE_OPTIONS_MB.map((mb) => (
              <option key={mb} value={mb}>
                {mb} MB
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Drop zone */}
      <div
        role="button"
        tabIndex={0}
        aria-label="Upload CSV dataset by dragging and dropping or pressing Enter to choose a file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`xeno-card cursor-pointer rounded-3xl border-2 border-dashed p-10 sm:p-12 text-center transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-cyan-400 ${
          dragging
            ? "border-cyan-300 bg-cyan-500/15 shadow-[0_0_48px_rgba(34,211,238,0.28)] scale-[1.005]"
            : "border-cyan-400/30 bg-[#071123]/80 hover:border-cyan-300/70 hover:shadow-[0_0_38px_rgba(34,211,238,0.16)]"
        }`}
      >
        <div className="hero-grid pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 via-indigo-600 to-violet-600 text-white shadow-[0_0_30px_rgba(34,211,238,0.38)]">
          {readingFile ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : (
            <FileUp className="h-7 w-7" />
          )}
        </div>
        <h2 className="relative text-lg sm:text-xl font-bold tracking-tight text-slate-100">
          {readingFile
            ? "Scanning and parsing CSV telemetry..."
            : dragging
              ? "Release to beam CSV into analyzer"
              : "Drop your CSV dataset here, or click to browse"}
        </h2>
        <p className="relative mt-1.5 text-sm text-slate-400 max-w-md mx-auto">
          Parsed locally in your browser with real statistics and instant row
          preview. Current limit: <strong className="text-cyan-300">{maxSizeMb} MB</strong>.
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
          className="xeno-btn-primary relative mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          <FileUp className="h-4 w-4" />
          Choose CSV File
        </button>
      </div>

      {/* Built-in downloadable & clickable sample CSVs */}
      <div>
        <div className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          Sample datasets (load in 1 click or download to test uploading)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SAMPLE_DATASETS.map((sample) => (
            <div
              key={sample.name}
              className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <TableProperties className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-900 text-sm">
                      {sample.label}
                    </span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      Sample Data
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{sample.hint}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={loadingSample === sample.name}
                  onClick={() => loadSample(sample)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 transition-colors"
                >
                  {loadingSample === sample.name ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {loadingSample === sample.name ? "Loading..." : "Load Sample"}
                </button>
                <a
                  href={sample.path}
                  download={sample.name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
