"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { ActiveDatasetBanner } from "@/components/ActiveDatasetBanner";
import { useDataset } from "@/components/DatasetContext";
import { EmptyDatasetState } from "@/components/EmptyDatasetState";
import { buildEnrichmentRequestPayload } from "@/lib/profiler/profiler";
import { CodeOutput } from "@/components/CodeOutput";

export default function AiInsightsPage() {
  const {
    profile,
    dictionary,
    enrichmentSource,
    enriching,
    enrichWithGemini,
    applySampleAiPreview,
  } = useDataset();

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [geminiModel, setGeminiModel] = useState<string>("gemini-3.5-flash-lite");
  const [showPayloadPreview, setShowPayloadPreview] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/internal/auth/status");
        const json = await res.json();
        if (!active) return;
        setGeminiConfigured(Boolean(json.config?.geminiConfigured));
        if (json.config?.geminiModel) {
          setGeminiModel(json.config.geminiModel);
        }
      } catch {
        // Keep unknown gracefully
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const redactedPayload = useMemo(() => {
    if (!profile) return null;
    return buildEnrichmentRequestPayload(profile);
  }, [profile]);

  if (!profile || !dictionary) {
    return (
      <EmptyDatasetState
        title="No Dataset Ready for AI Insights"
        description="Upload a CSV dataset or load a sample dataset first, then click Generate AI Insights to enrich descriptions, suggest business-friendly field names, summarize quality, and explain anomalies in plain language."
      />
    );
  }

  const redactedColumns =
    redactedPayload?.columns.filter((c) => c.redactedForPrivacy) ?? [];
  const redactedSet = new Set(redactedColumns.map((c) => c.name));
  // Unify dictionary-flagged PII columns with privacy-redacted columns so KPI & heading count always match
  const piiColumns = dictionary.entries.filter(
    (e) => e.piiSensitivity !== "none" || redactedSet.has(e.columnName)
  );
  const nullableColumns = dictionary.entries.filter((e) => e.nullable);
  const summary = dictionary.enrichmentSummary;

  return (
    <div className="space-y-6">
      <ActiveDatasetBanner />

      {/* Beginner-friendly setup banner when GEMINI_API_KEY is missing */}
      {geminiConfigured === false && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-2.5 text-amber-950">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <KeyRound className="h-4 w-4 text-amber-700" />
            Live Gemini API Not Connected Yet (Free Setup Takes ~2 Minutes)
          </div>
          <ol className="text-xs sm:text-sm space-y-1 list-decimal list-inside text-amber-900 leading-relaxed">
            <li>
              Sign in at <strong>aistudio.google.com/apikey</strong> (no credit card
              needed for the free tier).
            </li>
            <li>Click <strong>Create API Key</strong> and copy it.</li>
            <li>
              In the project folder, copy{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">.env.example</code>{" "}
              to{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code>{" "}
              and paste your key next to{" "}
              <code className="font-mono bg-amber-100 px-1 rounded">
                GEMINI_API_KEY=
              </code>
              .
            </li>
            <li>
              Restart <code className="font-mono bg-amber-100 px-1 rounded">npm run dev</code>{" "}
              and click <strong>Generate AI Insights</strong> below.
            </li>
          </ol>
          <p className="text-xs text-amber-800">
            Your core CSV profiling, charts, and deterministic data dictionary keep
            working normally even without Gemini configured.
          </p>
        </div>
      )}

      {/* Primary Action Card */}
      <div className="xeno-card rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Gemini AI Metadata &amp; Anomaly Analysis
              </h2>
              <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                {geminiModel}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              Uses your measured profiling statistics to suggest clearer field names,
              write column descriptions, summarize quality findings, recommend cleaning
              actions, and explain potential anomalies in plain language.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={enriching}
              onClick={enrichWithGemini}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
            >
              {enriching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {enriching ? "Generating..." : "Generate AI Insights"}
            </button>
            <button
              type="button"
              onClick={applySampleAiPreview}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-4 w-4 text-slate-500" />
              Local Demo Preview
            </button>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
          <span>
            <strong>Source status:</strong>{" "}
            {enrichmentSource === "gemini"
              ? `Showing LIVE Gemini AI suggestions (${summary?.modelUsed}). Calculated numbers remain unchanged.`
              : enrichmentSource === "sample_preview"
                ? "Showing a clearly labeled LOCAL DEMO PREVIEW (NOT live Gemini AI output). Add GEMINI_API_KEY in .env.local to run live Gemini."
                : "No AI suggestions generated yet. Measured profiling facts are available on Dataset Profile and Data Dictionary."}
          </span>
        </div>

        {/* Collapsible Privacy Payload Preview */}
        {redactedPayload && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPayloadPreview((p) => !p)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-emerald-950 hover:bg-emerald-50"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-emerald-700" />
                Privacy Protection: Only redacted summaries sent to Gemini (
                {redactedColumns.length} sensitive column(s) have sample values removed)
              </span>
              {showPayloadPreview ? (
                <ChevronUp className="h-4 w-4 text-emerald-700" />
              ) : (
                <ChevronDown className="h-4 w-4 text-emerald-700" />
              )}
            </button>
            {showPayloadPreview && (
              <div className="border-t border-emerald-400/25">
                <CodeOutput
                  code={JSON.stringify(redactedPayload, null, 2)}
                  language="json"
                  className="max-h-72 !rounded-none !border-0 !border-l-2 !border-l-emerald-400"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Summary, Recommendations & Anomaly Explanations */}
      {summary ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-indigo-950">
                    {summary.datasetDomain}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase border ${
                      enrichmentSource === "gemini"
                        ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                        : "bg-slate-100 text-slate-700 border-slate-300"
                    }`}
                  >
                    {enrichmentSource === "gemini"
                      ? "AI Suggestion"
                      : "Demo Preview (Not AI)"}
                  </span>
                </div>
                <span className="rounded bg-white border border-indigo-200 px-2 py-0.5 font-mono text-[11px] text-indigo-700">
                  {summary.modelUsed}
                </span>
              </div>
              <p className="text-sm text-indigo-950 leading-relaxed">
                {summary.datasetSummary}
              </p>
              <div className="pt-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-indigo-800 mb-2">
                  Suggested Data-Cleaning Actions
                </div>
                <ul className="space-y-2">
                  {summary.recommendations.map((rec, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-lg bg-white/85 border border-indigo-100 px-3 py-2 text-xs sm:text-sm text-slate-800"
                    >
                      <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Measured Facts Baseline
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Computed deterministically (not by AI)
                </p>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-600 text-xs">Total Columns</span>
                  <span className="font-semibold text-slate-900">
                    {profile.columnCount}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-600 text-xs">Nullable Columns</span>
                  <span className="font-semibold text-amber-700">
                    {nullableColumns.length}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-600 text-xs">Flagged PII Columns</span>
                  <span className="font-semibold text-rose-700">
                    {piiColumns.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 text-xs">Duplicate Rows</span>
                  <span className="font-semibold text-slate-900">
                    {profile.duplicateRowCount}
                  </span>
                </div>
              </div>
              <Link
                href="/dictionary"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Review Updated Dictionary
              </Link>
            </div>
          </div>

          {/* Plain-language Anomaly Explanations */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Plain-Language Anomaly Explanations (
                  {summary.anomalyExplanations.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500">
                {enrichmentSource === "gemini"
                  ? "Generated by Gemini from measured warnings"
                  : "Local demo preview (not live Gemini)"}
              </span>
            </div>
            {summary.anomalyExplanations.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No anomalies flagged in this run.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.anomalyExplanations.map((item, idx) => (
                  <div key={idx} className="p-5 space-y-1.5 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                        {item.columnName}
                      </code>
                      <span className="font-semibold text-amber-800">
                        {item.anomaly}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {item.explanation}
                    </p>
                    <p className="text-xs text-emerald-800">
                      <strong>Suggested fix:</strong> {item.suggestedFix}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-semibold text-slate-900">
            Immediate Measured Baseline (Available Without AI)
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Computed deterministically before calling Gemini AI:
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="text-slate-500">Measured Warnings</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {profile.warnings.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="text-slate-500">Nullable Columns</div>
              <div className="mt-1 text-xl font-bold text-amber-600">
                {nullableColumns.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="text-slate-500">Redacted PII Columns</div>
              <div className="mt-1 text-xl font-bold text-rose-600">
                {redactedColumns.length}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Privacy & PII Risk Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 bg-slate-50 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Sensitive / PII Column Review ({piiColumns.length})
          </h3>
        </div>
        {piiColumns.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No columns are currently flagged as PII. Click Generate AI Insights or
            Local Demo Preview to review column sensitivity.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {piiColumns.map((col) => (
              <div
                key={col.columnName}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-mono text-sm font-semibold text-slate-900">
                    {col.columnName}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {col.description}
                  </p>
                </div>
                <span
                  className={`inline-flex self-start sm:self-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                    col.piiSensitivity === "high" || redactedSet.has(col.columnName)
                      ? "bg-red-50 text-red-700 border-red-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  {col.piiSensitivity !== "none"
                    ? `${col.piiSensitivity} sensitivity`
                    : "Redacted before AI"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
