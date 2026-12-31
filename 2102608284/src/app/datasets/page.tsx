"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Database,
  ExternalLink,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";

interface DatasetSummary {
  id: string;
  name: string;
  source: "ui" | "api";
  row_count: number;
  column_count: number;
  quality_score: number;
  missing_cells: number;
  duplicate_rows: number;
  ai_enriched: boolean;
  created_at: string;
}

export default function DatasetsHistoryPage() {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/internal/datasets");
        const json = await res.json();
        if (!active) return;
        if (res.status === 503) {
          setNotConfigured(true);
          setMessage(json.message);
          setDatasets([]);
          return;
        }
        if (!res.ok) {
          throw new Error(json.message || "Could not load saved datasets.");
        }
        setNotConfigured(false);
        setDatasets(json.datasets ?? []);
      } catch (err) {
        if (active) {
          setMessage(
            err instanceof Error ? err.message : "Failed to load history."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete saved profile "${name}"?`)) return;
    const res = await fetch(`/api/internal/datasets/${id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || "Admin login on /api-keys is required to delete.");
      return;
    }
    setDatasets((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Saved Dataset History</h2>
          <p className="text-sm text-slate-600 mt-1">
            Profiles and data dictionaries stored in Supabase Postgres from the UI or{" "}
            <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">
              POST /api/v1/profile
            </code>
            .
          </p>
        </div>
        <Link
          href="/upload"
          className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          + Profile New CSV
        </Link>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading saved datasets...
        </div>
      ) : notConfigured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 space-y-2 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4" />
            Supabase Not Configured Yet
          </div>
          <p className="text-xs sm:text-sm leading-relaxed">{message}</p>
          <p className="text-xs text-amber-800">
            Setup takes ~3 minutes: create a free project at{" "}
            <span className="font-semibold">supabase.com</span>, run{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">
              supabase/schema.sql
            </code>{" "}
            in the SQL Editor, and copy{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_URL</code>{" "}
            and{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">
              SUPABASE_SERVICE_ROLE_KEY
            </code>{" "}
            into <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code>.
          </p>
        </div>
      ) : message ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {message}
        </div>
      ) : datasets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
          <Database className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800">
            No saved datasets yet
          </p>
          <p className="text-xs text-slate-500">
            Upload a CSV on the Profiler page and click <strong>Save</strong> to
            store it here.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="px-4 py-3">Dataset</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Shape</th>
                  <th className="px-4 py-3">Quality</th>
                  <th className="px-4 py-3">Missing / Dupes</th>
                  <th className="px-4 py-3">Saved</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {datasets.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
                        <span>{d.name}</span>
                        {d.ai_enriched && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-sans font-medium text-indigo-700 border border-indigo-200">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {d.id}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs uppercase text-slate-600 font-medium">
                        {d.source}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {d.row_count} × {d.column_count}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-indigo-700">
                      {d.quality_score}/100
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {d.missing_cells} missing • {d.duplicate_rows} dupes
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(d.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <Link
                        href={`/datasets/${d.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(d.id, d.name)}
                        title="Delete (requires admin login)"
                        className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
