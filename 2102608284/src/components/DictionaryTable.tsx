"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  KeyRound,
  Pencil,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import type { DataDictionaryEntry } from "@/lib/profiler/types";

interface DictionaryTableProps {
  entries: DataDictionaryEntry[];
  onUpdateEntry?: (columnName: string, updates: Partial<DataDictionaryEntry>) => void;
  readOnly?: boolean;
}

type SortKey = "columnName" | "dataType" | "missingPct" | "uniqueCount" | "identifier";
type SortDir = "asc" | "desc";

const PII_BADGE: Record<string, string> = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-amber-500/15 text-amber-200 border-amber-400/35",
  none: "bg-slate-50 text-slate-500 border-slate-200",
};

const SOURCE_BADGE: Record<
  DataDictionaryEntry["descriptionSource"],
  { label: string; className: string }
> = {
  deterministic: {
    label: "Inferred (Rule-based)",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
  gemini_ai: {
    label: "Inferred (Gemini AI)",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  user_edited: {
    label: "User Edited",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export function DictionaryTable({
  entries,
  onUpdateEntry,
  readOnly = false,
}: DictionaryTableProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [onlyIdentifiers, setOnlyIdentifiers] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("columnName");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const [editingCol, setEditingCol] = useState<string | null>(null);
  const [draftReadableName, setDraftReadableName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");

  const availableTypes = useMemo(() => {
    return Array.from(new Set(entries.map((e) => e.dataType))).sort();
  }, [entries]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "missingPct" || key === "uniqueCount" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600" />
    );
  };

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (typeFilter !== "all" && e.dataType !== typeFilter) return false;
      if (onlyIssues && e.missingPct === 0 && e.piiSensitivity === "none") {
        return false;
      }
      if (onlyIdentifiers && !e.isIdentifierCandidate) return false;
      if (!q) return true;
      return (
        e.columnName.toLowerCase().includes(q) ||
        e.readableName.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.identifierReason.toLowerCase().includes(q) ||
        e.validationObservations.some((o) => o.toLowerCase().includes(q)) ||
        e.businessTags.some((t) => t.toLowerCase().includes(q))
      );
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case "dataType":
          return a.dataType.localeCompare(b.dataType) * dir;
        case "missingPct":
          return (a.missingPct - b.missingPct) * dir;
        case "uniqueCount":
          return (a.uniqueCount - b.uniqueCount) * dir;
        case "identifier":
          return (
            (Number(a.isIdentifierCandidate) - Number(b.isIdentifierCandidate)) *
            dir
          );
        case "columnName":
        default:
          return a.columnName.localeCompare(b.columnName) * dir;
      }
    });
  }, [entries, query, typeFilter, onlyIssues, onlyIdentifiers, sortKey, sortDir]);

  const startEdit = (entry: DataDictionaryEntry) => {
    setEditingCol(entry.columnName);
    setDraftReadableName(entry.readableName);
    setDraftDescription(entry.description);
  };

  const commitEdit = (columnName: string) => {
    if (onUpdateEntry && (draftDescription.trim() || draftReadableName.trim())) {
      onUpdateEntry(columnName, {
        readableName: draftReadableName.trim() || columnName,
        description: draftDescription.trim(),
        descriptionSource: "user_edited",
        userEdited: true,
      });
    }
    setEditingCol(null);
  };

  return (
    <div className="xeno-card print-card rounded-2xl border border-cyan-400/20 bg-white overflow-hidden">
      {/* Legend clearly distinguishing measured facts from inferred descriptions */}
      <div className="border-b border-slate-200 bg-indigo-50/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="rounded bg-white border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
              Measured Fact
            </span>
            <span>Exact counts, missing %, unique count, ID check &amp; observations</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
              Inferred
            </span>
            <span>Suggested field name &amp; description (editable anytime)</span>
          </span>
        </div>
        <span className="text-[11px] text-slate-500">
          Works 100% offline without AI
        </span>
      </div>

      {/* Search & filter toolbar */}
      <div className="no-print border-b border-slate-200 p-4 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between bg-slate-50/70">
        <div className="flex-1 max-w-sm space-y-1.5">
          <div className="relative">
            <Search
              className={`h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
                query.trim() ? "text-cyan-300" : "text-slate-400"
              }`}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Scan column, field name, description, notes..."
              aria-label="Search data dictionary"
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-20 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {query.trim() && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <span className="rounded-full bg-cyan-500/15 border border-cyan-400/40 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-cyan-300">
                  Scan
                </span>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear dictionary search"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
          {query.trim() && <div className="xeno-scan-bar" aria-hidden="true" />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            aria-label="Filter dictionary by data type"
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All types</option>
            {availableTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-2 py-1 rounded-lg hover:bg-slate-100">
            <input
              type="checkbox"
              checked={onlyIdentifiers}
              onChange={(e) => setOnlyIdentifiers(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Identifiers only
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-2 py-1 rounded-lg hover:bg-slate-100">
            <input
              type="checkbox"
              checked={onlyIssues}
              onChange={(e) => setOnlyIssues(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Missing or PII only
          </label>
          <span className="text-xs text-slate-500">
            Showing {filteredAndSorted.length}/{entries.length}
          </span>
        </div>
      </div>

      {/* Sortable table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-3 py-3 w-[155px]">
                <button
                  type="button"
                  onClick={() => toggleSort("columnName")}
                  className="inline-flex items-center gap-1 text-left hover:text-slate-900"
                >
                  Original &amp; Suggested
                  {renderSortIcon("columnName")}
                </button>
              </th>
              <th className="px-3 py-3 w-[140px]">
                <button
                  type="button"
                  onClick={() => toggleSort("dataType")}
                  className="inline-flex items-center gap-1 text-left hover:text-slate-900"
                >
                  Type &amp; Examples
                  {renderSortIcon("dataType")}
                </button>
              </th>
              <th className="px-3 py-3 whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSort("missingPct")}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    Missing %
                    {renderSortIcon("missingPct")}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSort("uniqueCount")}
                    className="inline-flex items-center gap-1 text-[10px] hover:text-slate-900"
                  >
                    Unique
                    {renderSortIcon("uniqueCount")}
                  </button>
                </div>
              </th>
              <th className="px-3 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("identifier")}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  ID
                  {renderSortIcon("identifier")}
                </button>
              </th>
              <th className="px-3 py-3 min-w-[230px]">
                Inferred Description &amp; Observations
              </th>
              <th className="px-3 py-3 whitespace-nowrap">PII</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filteredAndSorted.map((entry) => {
              const isEditing = editingCol === entry.columnName;
              const srcMeta =
                SOURCE_BADGE[entry.descriptionSource] ??
                SOURCE_BADGE.deterministic;

              return (
                <tr
                  key={entry.columnName}
                  className="hover:bg-slate-50/70 align-top"
                >
                  {/* Original & Suggested Field Name */}
                  <td className="px-3 py-3 min-w-[140px] max-w-[165px]">
                    <div className="font-mono font-semibold text-slate-900 text-xs sm:text-sm">
                      {entry.columnName}
                    </div>
                    {isEditing ? (
                      <div className="mt-1.5">
                        <label className="block text-[10px] font-medium uppercase text-slate-500 mb-0.5">
                          Suggested Field Name
                        </label>
                        <input
                          type="text"
                          value={draftReadableName}
                          onChange={(e) => setDraftReadableName(e.target.value)}
                          className="w-full rounded-md border border-indigo-400 px-2 py-1 text-xs focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="mt-0.5 text-xs text-slate-600">
                        <span className="text-[10px] uppercase text-slate-400 mr-1">
                          Suggested:
                        </span>
                        <span className="font-medium text-slate-800">
                          {entry.readableName}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Type & Examples (Measured Facts) */}
                  <td className="px-3 py-3 min-w-[130px] max-w-[160px]">
                    <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800 font-mono">
                      {entry.dataType}
                    </span>
                    <div className="mt-1 text-[11px] text-slate-500 capitalize">
                      Role: {entry.semanticRole.replace("_", " ")}
                    </div>
                    <div className="mt-1.5 text-[11px] text-slate-500 break-all max-w-[190px]">
                      {entry.sampleValues.length > 0 ? (
                        <>e.g. {entry.sampleValues.slice(0, 3).join(", ")}</>
                      ) : (
                        <span className="italic text-slate-400">
                          None (empty column)
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Measured Stats */}
                  <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap space-y-1">
                    <div
                      className={
                        entry.missingPct > 0
                          ? "text-amber-700 font-semibold"
                          : "text-emerald-700 font-medium"
                      }
                    >
                      {entry.missingPct}% missing
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">
                        {entry.uniqueCount}
                      </span>{" "}
                      unique
                    </div>
                    <div className="text-slate-500">
                      {entry.nullable ? "Nullable" : "Required"}
                    </div>
                  </td>

                  {/* Identifier Candidate (Measured) */}
                  <td className="px-3 py-3 text-xs min-w-[100px] max-w-[130px]">
                    {entry.isIdentifierCandidate ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        <KeyRound className="h-3 w-3" />
                        Yes
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        No
                      </span>
                    )}
                    <div className="mt-1 text-[11px] text-slate-500 leading-snug">
                      {entry.identifierReason}
                    </div>
                  </td>

                  {/* Inferred Description + Measured Observations */}
                  <td className="px-3 py-3 text-xs sm:text-sm text-slate-700 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${srcMeta.className}`}
                      >
                        {entry.descriptionSource === "gemini_ai" && (
                          <Sparkles className="h-2.5 w-2.5" />
                        )}
                        {srcMeta.label}
                      </span>
                      {!readOnly && onUpdateEntry && !isEditing && (
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          title="Edit suggested field name and description"
                          className="no-print inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-indigo-600 transition"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={draftDescription}
                          onChange={(e) => setDraftDescription(e.target.value)}
                          rows={3}
                          aria-label={`Edit description for ${entry.columnName}`}
                          className="w-full rounded-lg border border-indigo-400 p-2 text-xs sm:text-sm focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => commitEdit(entry.columnName)}
                            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCol(null)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="leading-relaxed text-slate-800">
                        {entry.description}
                      </p>
                    )}

                    {/* Measured Validation Observations */}
                    <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Validation Observations (Measured)
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-slate-600">
                        {entry.validationObservations.map((obs, idx) => (
                          <li key={idx}>• {obs}</li>
                        ))}
                      </ul>
                    </div>

                    {entry.businessTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {entry.businessTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>

                  {/* PII */}
                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                        PII_BADGE[entry.piiSensitivity] ?? PII_BADGE.none
                      }`}
                    >
                      {entry.piiSensitivity === "high" && (
                        <ShieldAlert className="h-3 w-3" />
                      )}
                      {entry.piiSensitivity}
                    </span>
                  </td>
                </tr>
              );
            })}
            {filteredAndSorted.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  No dictionary entries match your search or filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
