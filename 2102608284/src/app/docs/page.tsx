"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Gauge,
  Layers,
  Shield,
} from "lucide-react";
import { ApiSandbox } from "@/components/ApiSandbox";
import { CodeOutput } from "@/components/CodeOutput";

interface EndpointDoc {
  method: "GET" | "POST" | "DELETE";
  path: string;
  scope: string;
  summary: string;
  requestFormat: string;
  curl: string;
  responseExample: string;
}

const ENDPOINTS: EndpointDoc[] = [
  {
    method: "GET",
    path: "/api/v1/health",
    scope: "Public",
    summary:
      "Application health information, submission review checkpoint status, and dependency configuration flags (never exposes secret keys).",
    requestFormat: "No request body or API key required.",
    curl: `curl -s {{BASE}}/api/v1/health`,
    responseExample: `{
  "ok": true,
  "data": {
    "status": "ok",
    "service": "Dataset Profiling and Automatic Data Dictionary Generator API",
    "submissionStatus": "pending_faculty_review",
    "externalAccessCheckpoint": "Structured API key auth/authz must be reviewed and verified with Supabase before enabling external submission access.",
    "dependencies": {
      "gemini": "configured",
      "geminiModel": "gemini-3.5-flash-lite",
      "supabase": "configured"
    }
  },
  "meta": { "version": "1.0.0", "timestamp": "2026-12-31T12:00:00.000Z" }
}`,
  },
  {
    method: "POST",
    path: "/api/v1/profile",
    scope: "profile:create",
    summary:
      "Runs the deterministic profiling engine used by the dashboard. Returns exact statistics, column types, missing/duplicate metrics, baseline dictionary, and parse metadata. Optionally saves to Supabase when `save: true`.",
    requestFormat:
      "Either `Content-Type: text/csv` (raw CSV + optional `x-dataset-name` header) or `application/json` with `{ datasetName?, csvText? | rows?, save? }`.",
    curl: `curl -X POST {{BASE}}/api/v1/profile \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"datasetName":"demo.csv","csvText":"id,email,score\\n1,a@uni.edu,95\\n2,b@uni.edu,88","save":false}'`,
    responseExample: `{
  "ok": true,
  "data": {
    "savedId": null,
    "profile": {
      "datasetName": "demo.csv",
      "rowCount": 2,
      "columnCount": 3,
      "missingCells": 0,
      "duplicateRowCount": 0,
      "quality": { "overallScore": 100, "completenessScore": 100, "uniquenessScore": 100, "consistencyScore": 100, "grade": "A" },
      "columns": [ "..." ]
    },
    "dictionary": { "aiEnriched": false, "entries": [ "..." ] },
    "parseMeta": { "detectedLineEnding": "LF (Unix/Mac)", "delimiter": ",", "hadBom": false, "fileSizeBytes": 42 }
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    method: "POST",
    path: "/api/v1/dictionary",
    scope: "profile:create",
    summary:
      "Dedicated deterministic data dictionary generator (zero AI dependency). Returns readable field names, identifier checks, measured validation observations, and a privacy-redacted summary preview suitable for Gemini enrichment.",
    requestFormat:
      "Either `Content-Type: text/csv` (raw CSV + optional `x-dataset-name` header) or `application/json` with `{ datasetName?, csvText? | rows? }`.",
    curl: `curl -X POST {{BASE}}/api/v1/dictionary \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"datasetName":"orders.csv","csvText":"order_id,order_date,amount\\n101,2026-10-01,50.5\\n102,2026-10-02,75.0"}'`,
    responseExample: `{
  "ok": true,
  "data": {
    "datasetName": "orders.csv",
    "rowCount": 2,
    "columnCount": 3,
    "dictionary": {
      "aiEnriched": false,
      "entries": [
        {
          "columnName": "order_id",
          "readableName": "Order ID",
          "dataType": "integer",
          "isIdentifierCandidate": true,
          "descriptionSource": "deterministic",
          "validationObservations": [ "..." ]
        }
      ]
    },
    "redactedAiSummaryPreview": { "columns": [ "..." ] }
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    method: "POST",
    path: "/api/v1/dictionary/enrich",
    scope: "dictionary:enrich",
    summary:
      "Calls Google Gemini server-side using compact, privacy-redacted column metadata to suggest business-friendly field names, plain-English descriptions, domain summary, cleaning actions, and anomaly explanations.",
    requestFormat:
      "`application/json` matching `enrichRequestSchema`: required `datasetName`, `rowCount`, `columnCount`, `columns[]` (each with `name`, `inferredType`, `nullable`, `missingPct`, `uniqueCount`). Optional `warnings[]`, `redactedForPrivacy`, `sampleValues` (max 5 non-sensitive).",
    curl: `curl -X POST {{BASE}}/api/v1/dictionary/enrich \\
  -H "x-api-key: YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"datasetName":"students.csv","rowCount":16,"columnCount":2,"columns":[{"name":"gpa","inferredType":"float","nullable":true,"missingPct":12.5,"uniqueCount":14,"redactedForPrivacy":false,"sampleValues":["3.82"]},{"name":"email","inferredType":"email","nullable":true,"missingPct":6.3,"uniqueCount":14,"redactedForPrivacy":true,"sampleValues":[]}]}'`,
    responseExample: `{
  "ok": true,
  "data": {
    "modelUsed": "gemini-3.5-flash-lite",
    "enrichedAt": "...",
    "datasetDomain": "Academic Records",
    "datasetSummary": "...",
    "recommendations": [ "..." ],
    "anomalyExplanations": [ { "columnName": "gpa", "anomaly": "...", "explanation": "...", "suggestedFix": "..." } ],
    "columns": [ { "columnName": "gpa", "suggestedFieldName": "Grade Point Average", "description": "...", "semanticRole": "metric", "piiSensitivity": "none", "qualityNotes": "...", "businessTags": [ "..." ] } ]
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    method: "GET",
    path: "/api/v1/datasets",
    scope: "datasets:read",
    summary: "Lists up to 100 saved dataset profiles ordered newest-first from Supabase Postgres.",
    requestFormat: "No request body. Requires `datasets:read` API key scope.",
    curl: `curl -s {{BASE}}/api/v1/datasets \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
    responseExample: `{
  "ok": true,
  "data": {
    "count": 2,
    "datasets": [
      { "id": "uuid", "name": "ecommerce_sales.csv", "source": "api", "row_count": 20, "column_count": 11, "quality_score": 93.4, "missing_cells": 12, "duplicate_rows": 2, "ai_enriched": false }
    ]
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    method: "GET",
    path: "/api/v1/datasets/{id}",
    scope: "datasets:read",
    summary: "Retrieves the full saved dataset record, including `profile_json` and `dictionary_json`.",
    requestFormat: "Path parameter `id` (UUID). Requires `datasets:read` scope.",
    curl: `curl -s {{BASE}}/api/v1/datasets/DATASET_UUID \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
    responseExample: `{
  "ok": true,
  "data": {
    "dataset": { "id": "uuid", "name": "ecommerce_sales.csv", "profile_json": { "..." }, "dictionary_json": { "..." } }
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    method: "GET",
    path: "/api/v1/datasets/{id}/export?format=json|csv|md",
    scope: "reports:export",
    summary: "Downloads a saved dataset report as JSON, CSV dictionary, or Markdown.",
    requestFormat: "Path parameter `id` (UUID) + optional query `format=json|csv|md` (defaults to `json`).",
    curl: `curl -s "{{BASE}}/api/v1/datasets/DATASET_UUID/export?format=csv" \\
  -H "Authorization: Bearer YOUR_API_KEY" -o dictionary.csv`,
    responseExample: `HTTP 200 OK
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="ecommerce-sales-dictionary.csv"

Original Column Name,Suggested Readable Name,Inferred Data Type,...`,
  },
  {
    method: "DELETE",
    path: "/api/v1/datasets/{id}",
    scope: "datasets:delete",
    summary: "Permanently deletes a saved dataset profile by UUID.",
    requestFormat: "Path parameter `id` (UUID). Requires `datasets:delete` scope.",
    curl: `curl -X DELETE {{BASE}}/api/v1/datasets/DATASET_UUID \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
    responseExample: `{
  "ok": true,
  "data": { "deleted": true, "id": "DATASET_UUID" },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
];

const ERROR_EXAMPLES = [
  {
    status: "400 BAD_REQUEST",
    desc: "Malformed CSV, empty file, unclosed quotes, mismatched columns, or invalid JSON body.",
    body: `{
  "ok": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Malformed CSV at row 2: expected 3 column(s) to match the header row, but found 4."
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    status: "401 UNAUTHORIZED",
    desc: "Missing, invalid, revoked, or expired API key header.",
    body: `{
  "ok": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Missing API key. Send 'Authorization: Bearer <key>' or 'x-api-key: <key>'."
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    status: "403 FORBIDDEN",
    desc: "Valid API key, but it lacks the scope required for that endpoint.",
    body: `{
  "ok": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Insufficient permissions. This endpoint requires scope \\"dictionary:enrich\\".",
    "details": { "requiredScope": "dictionary:enrich", "grantedScopes": ["datasets:read"] }
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    status: "429 RATE_LIMIT_EXCEEDED",
    desc: "Key exceeded its configured requests-per-minute limit (or Gemini free-tier quota).",
    body: `{
  "ok": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Rate limit exceeded (20 requests per minute). Please retry shortly."
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    status: "503 SERVICE_NOT_CONFIGURED",
    desc: "Returned by live routes when Supabase (or GEMINI_API_KEY) is not yet configured — fails closed securely.",
    body: `{
  "ok": false,
  "error": {
    "code": "SERVICE_NOT_CONFIGURED",
    "message": "External API authentication requires Supabase Postgres (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) plus a reviewed API key setup. See API_CHECKPOINT.md."
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
  {
    status: "504 GEMINI_ERROR (Timeout)",
    desc: "Gemini API exceeded the 20-second timeout budget.",
    body: `{
  "ok": false,
  "error": {
    "code": "GEMINI_ERROR",
    "message": "Gemini API request timed out after 20 seconds. Your deterministic dataset profile and dictionary remain intact — please try again."
  },
  "meta": { "version": "1.0.0", "timestamp": "..." }
}`,
  },
];

const METHOD_BADGE: Record<string, string> = {
  GET: "bg-emerald-50 text-emerald-700 border-emerald-200",
  POST: "bg-indigo-50 text-indigo-700 border-indigo-200",
  DELETE: "bg-rose-50 text-rose-700 border-rose-200",
};

const emptySubscribe = () => () => {};

export default function ApiDocsPage() {
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copySnippet = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <div className="space-y-8">
      {/* Concise Faculty Review Checkpoint */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
        <div className="flex flex-wrap items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span className="font-semibold">Faculty sign-off pending</span>
          <span className="text-amber-900">
            · Scoped keys active (
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">401</code> /{" "}
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">403</code> /{" "}
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">503</code>) ·{" "}
            <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">API_CHECKPOINT.md</code>
          </span>
        </div>
        <Link href="/api-keys" className="font-semibold underline text-amber-200 hover:text-white shrink-0">
          API Keys →
        </Link>
      </div>

      {/* API Overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">
                API Overview (v1.0.0)
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
              REST API exposing deterministic CSV profiling, automatic data
              dictionary generation, privacy-redacted Gemini AI enrichment, saved
              dataset history, and report exports. Every JSON endpoint returns a
              uniform{" "}
              <code className="font-mono text-xs bg-slate-100 px-1 rounded">
                {`{ ok, data | error, meta }`}
              </code>{" "}
              envelope.
            </p>
          </div>
          <a
            href="/api/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            OpenAPI 3.1 JSON
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Base URL
              </div>
              <div className="mt-1 font-mono font-semibold text-slate-900 whitespace-nowrap overflow-x-auto">
                {origin}/api/v1
              </div>
            </div>
            <button
              type="button"
              onClick={() => copySnippet(`${origin}/api/v1`, -1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
            >
              {copiedIdx === -1 ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copiedIdx === -1 ? "Copied" : "Copy URL"}
            </button>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Authentication Header
            </div>
            <div className="mt-1 font-mono text-slate-800">
              Authorization: Bearer dda_live_...
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Alternative Header
            </div>
            <div className="mt-1 font-mono text-slate-800">
              x-api-key: dda_live_...
            </div>
          </div>
        </div>
      </section>

      {/* Live Interactive API Console (4 real presets + latency & status badges) */}
      <ApiSandbox />

      {/* Available Endpoints */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-indigo-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Available Endpoints ({ENDPOINTS.length})
          </h3>
        </div>

        {ENDPOINTS.map((ep, idx) => {
          const snippet = ep.curl.replaceAll("{{BASE}}", origin);
          return (
            <div
              key={`${ep.method} ${ep.path}`}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${
                      METHOD_BADGE[ep.method]
                    }`}
                  >
                    {ep.method}
                  </span>
                  <code className="text-xs sm:text-sm font-mono font-semibold text-slate-900">
                    {ep.path}
                  </code>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-mono text-slate-700">
                  Scope: {ep.scope}
                </span>
              </div>

              <div className="p-5 space-y-3">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {ep.summary}
                </p>
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-700">
                  <strong className="text-slate-900">Request Format:</strong>{" "}
                  {ep.requestFormat}
                </div>

                <div className="relative">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300 mb-1">
                    Request Example (curl)
                  </div>
                  <CodeOutput code={snippet} language="bash" className="pr-12" />
                  <button
                    type="button"
                    onClick={() => copySnippet(snippet, idx)}
                    title="Copy curl command"
                    className="absolute right-2.5 top-7 rounded-md bg-slate-700/80 p-1.5 text-slate-100 hover:bg-slate-600"
                  >
                    {copiedIdx === idx ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300 mb-1">
                    Response Example (200 OK)
                  </div>
                  <CodeOutput code={ep.responseExample} language="auto" />
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Error Response Examples */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-rose-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Error Response Examples
          </h3>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {ERROR_EXAMPLES.map((err) => (
            <div
              key={err.status}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50">
                <div className="font-mono text-xs font-bold text-rose-700">
                  HTTP {err.status}
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">{err.desc}</p>
              </div>
              <CodeOutput
                code={err.body}
                language="json"
                className="!rounded-none !border-0 !border-l-2 !border-l-rose-400"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Data Limits */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <Gauge className="h-4 w-4 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-900">
            Data Limits &amp; Operational Constraints
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-500 uppercase">
                <th className="px-4 py-2.5">Resource</th>
                <th className="px-4 py-2.5">Limit</th>
                <th className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="px-4 py-2.5 font-medium">Browser CSV upload</td>
                <td className="px-4 py-2.5 font-mono">1 / 5 / 10 / 25 MB</td>
                <td className="px-4 py-2.5">
                  Configurable via <code className="font-mono bg-slate-100 px-1 rounded">NEXT_PUBLIC_MAX_CSV_SIZE_MB</code> (default 10 MB)
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">
                  External API CSV body (<code className="font-mono bg-slate-100 px-1 rounded">text/csv</code> or <code className="font-mono bg-slate-100 px-1 rounded">csvText</code>)
                </td>
                <td className="px-4 py-2.5 font-mono">4 MB (4,000,000 bytes)</td>
                <td className="px-4 py-2.5">
                  Aligned with Vercel Hobby serverless request limit; returns <code className="font-mono bg-slate-100 px-1 rounded">413</code> above limit
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">
                  External API JSON <code className="font-mono bg-slate-100 px-1 rounded">rows</code> array
                </td>
                <td className="px-4 py-2.5 font-mono">25,000 rows</td>
                <td className="px-4 py-2.5">
                  Validated via Zod (<code className="font-mono bg-slate-100 px-1 rounded">profileApiJsonSchema</code>)
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">AI Enrichment columns &amp; samples</td>
                <td className="px-4 py-2.5 font-mono">150 cols • ≤5 samples</td>
                <td className="px-4 py-2.5">0 sample values transmitted for sensitive/PII columns</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Gemini API timeout</td>
                <td className="px-4 py-2.5 font-mono">20 seconds</td>
                <td className="px-4 py-2.5">
                  Returns <code className="font-mono bg-slate-100 px-1 rounded">504</code> gracefully without losing deterministic data
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Per-key API rate limit</td>
                <td className="px-4 py-2.5 font-mono">1–300 req/min (default 20)</td>
                <td className="px-4 py-2.5">
                  Sliding 60-second window tracked in <code className="font-mono bg-slate-100 px-1 rounded">api_usage_logs</code>; returns <code className="font-mono bg-slate-100 px-1 rounded">429</code>
                </td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">
                  <code className="font-mono bg-slate-100 px-1 rounded">GET /api/v1/datasets</code> list size
                </td>
                <td className="px-4 py-2.5 font-mono">100 records</td>
                <td className="px-4 py-2.5">
                  Ordered newest-first by <code className="font-mono bg-slate-100 px-1 rounded">created_at</code>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Example Use Cases */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-indigo-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Example Use Cases
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: "1. Automated CI Data Quality Gate",
              desc: "Call POST /api/v1/profile from a GitHub Action or Python script before loading CSVs into a warehouse. Fail the pipeline if quality.overallScore drops below your threshold or duplicateRowCount > 0.",
              scopes: "profile:create",
            },
            {
              title: "2. Research Data Documentation",
              desc: "Send dataset CSVs to POST /api/v1/dictionary to produce deterministic Markdown/CSV data dictionaries for thesis appendices or shared repositories — with zero AI cost.",
              scopes: "profile:create, reports:export",
            },
            {
              title: "3. Privacy-Safe Catalog Enrichment",
              desc: "Generate the redacted summary preview from /api/v1/dictionary and pass it to POST /api/v1/dictionary/enrich so Gemini enriches business descriptions without ever seeing raw customer emails or names.",
              scopes: "profile:create, dictionary:enrich",
            },
          ].map((uc) => (
            <div
              key={uc.title}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 flex flex-col justify-between"
            >
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  {uc.title}
                </h4>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {uc.desc}
                </p>
              </div>
              <div className="pt-2 text-[11px] font-mono text-indigo-700">
                Required scope: {uc.scopes}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
