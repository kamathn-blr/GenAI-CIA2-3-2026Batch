"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, FileUp, Loader2, Sparkles } from "lucide-react";
import { useDataset } from "./DatasetContext";

interface EmptyDatasetStateProps {
  title: string;
  description: string;
  redirectTo?: string;
}

export function EmptyDatasetState({
  title,
  description,
  redirectTo,
}: EmptyDatasetStateProps) {
  const router = useRouter();
  const { loadSampleDataset, loadingSample } = useDataset();

  const handleSample = async () => {
    const ok = await loadSampleDataset("ecommerce");
    if (ok && redirectTo) {
      router.push(redirectTo);
    }
  };

  return (
    <div className="xeno-card rounded-2xl border border-dashed border-cyan-400/30 bg-white px-6 py-14 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
        <FileSpreadsheet className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/upload"
          className="xeno-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
        >
          <FileUp className="h-4 w-4" />
          Upload Dataset
        </Link>
        <button
          type="button"
          onClick={handleSample}
          disabled={loadingSample}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors"
        >
          {loadingSample ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4 text-indigo-600" />
          )}
          {loadingSample ? "Loading Sample..." : "Try Sample Dataset"}
        </button>
      </div>
    </div>
  );
}
