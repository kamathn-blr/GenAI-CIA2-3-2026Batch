"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { ProfilerWorkspace } from "@/components/ProfilerWorkspace";
import type { SavedDatasetRecord } from "@/lib/profiler/types";

function SavedDatasetDetailContent() {
  const params = useParams<{ id: string }>();
  const [record, setRecord] = useState<SavedDatasetRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/internal/datasets/${params.id}`);
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.message || "Could not load saved dataset.");
        }
        setRecord(json.dataset);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dataset.");
      } finally {
        setLoading(false);
      }
    };
    if (params.id) load();
  }, [params.id]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading dataset profile...
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error ?? "Dataset not found."}
      </div>
    );
  }

  return (
    <ProfilerWorkspace
      initialProfile={record.profile_json}
      initialDictionary={record.dictionary_json}
      readOnly
    />
  );
}

export default function SavedDatasetDetailPage() {
  return (
    <div className="space-y-6">
      <Link
        href="/datasets"
        className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to History
      </Link>

      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading dataset profile...
          </div>
        }
      >
        <SavedDatasetDetailContent />
      </Suspense>
    </div>
  );
}
