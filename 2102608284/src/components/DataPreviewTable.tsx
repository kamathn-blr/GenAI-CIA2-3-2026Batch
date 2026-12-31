"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { isMissingValue } from "@/lib/profiler/profiler";
import type { CsvParseMetadata } from "@/lib/profiler/types";

interface DataPreviewTableProps {
  datasetName: string;
  columns: string[];
  rows: Record<string, string>[];
  parseMeta?: CsvParseMetadata | null;
}

const PAGE_SIZES = [10, 25, 50] as const;

export function DataPreviewTable({
  datasetName,
  columns,
  rows,
  parseMeta,
}: DataPreviewTableProps) {
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [query, setQuery] = useState("");

  const filteredRows = useMemo(() => {
    const indexed = rows.map((row, i) => ({ rowNumber: i + 1, data: row }));
    const q = query.trim().toLowerCase();
    if (!q) return indexed;
    return indexed.filter(({ data }) =>
      columns.some((col) => String(data[col] ?? "").toLowerCase().includes(q))
    );
  }, [rows, columns, query]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageSlice = filteredRows.slice(startIdx, startIdx + pageSize);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  const handlePageSizeChange = (value: number) => {
    setPageSize(value);
    setPage(1);
  };

  return (
    <div className="xeno-card print-card rounded-2xl border border-cyan-400/20 bg-white overflow-hidden">
      {/* Header metadata bar */}
      <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Parsed Dataset Preview
            </h3>
            <span className="font-mono text-xs rounded bg-white border border-slate-200 px-2 py-0.5 text-slate-700 truncate max-w-[260px]">
              {datasetName}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            <strong>{rows.length}</strong> row(s) • <strong>{columns.length}</strong>{" "}
            column(s)
            {parseMeta && (
              <>
                {" "}
                • {(parseMeta.fileSizeBytes / 1024).toFixed(1)} KB • Line ending:{" "}
                <span className="font-mono">{parseMeta.detectedLineEnding}</span>
                {parseMeta.hadBom ? " • UTF-8 BOM stripped" : ""}
              </>
            )}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="space-y-1">
            <div className="relative">
              <Search
                className={`h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 transition-colors ${
                  query.trim() ? "text-cyan-300" : "text-slate-400"
                }`}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Scan preview rows..."
                aria-label="Search preview rows"
                className="rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-xs focus:border-indigo-500 focus:outline-none w-52"
              />
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => handleQueryChange("")}
                  aria-label="Clear preview search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            {query.trim() && <div className="xeno-scan-bar" aria-hidden="true" />}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>Rows/page:</span>
            <select
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Data table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
              <th className="xeno-sticky-head px-3 py-2.5 font-semibold whitespace-nowrap sticky left-0 bg-slate-50 border-r border-slate-100 z-10">
                #
              </th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="px-3.5 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageSlice.map(({ rowNumber, data }) => (
              <tr key={rowNumber} className="hover:bg-slate-50/80">
                <td className="xeno-sticky-cell px-3 py-2 font-mono text-slate-400 whitespace-nowrap sticky left-0 bg-white border-r border-slate-100 z-10">
                  {rowNumber}
                </td>
                {columns.map((col) => {
                  const val = data[col] ?? "";
                  const missing = isMissingValue(val);
                  return (
                    <td
                      key={col}
                      className="px-3.5 py-2 whitespace-nowrap max-w-[260px] truncate"
                      title={missing ? "Missing value" : val}
                    >
                      {missing ? (
                        <span className="inline-flex rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          {val ? val : "empty"}
                        </span>
                      ) : (
                        <span className="text-slate-800">{val}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {pageSlice.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length + 1}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No rows match your search query.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination footer */}
      <div className="no-print border-t border-slate-200 px-5 py-3 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <div>
          Showing{" "}
          <strong>
            {filteredRows.length === 0 ? 0 : startIdx + 1}–
            {Math.min(startIdx + pageSize, filteredRows.length)}
          </strong>{" "}
          of <strong>{filteredRows.length}</strong> row(s)
          {query.trim() ? ` (filtered from ${rows.length})` : ""}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <span className="px-1 font-medium text-slate-700">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
