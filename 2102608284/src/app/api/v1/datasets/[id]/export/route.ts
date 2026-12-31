import { NextResponse } from "next/server";
import { apiError } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import {
  exportAsJson,
  exportAsMarkdown,
  exportDictionaryAsCsv,
} from "@/lib/export/formatters";
import type { DataDictionaryDocument, DatasetProfile } from "@/lib/profiler/types";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const endpoint = `/api/v1/datasets/${id}/export`;
  const auth = await authenticateExternalApi(req, "reports:export", endpoint);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const format = (url.searchParams.get("format") ?? "json").toLowerCase();
  if (!["json", "csv", "md"].includes(format)) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "GET",
      statusCode: 400,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError(
      "BAD_REQUEST",
      "Unsupported format. Use ?format=json, ?format=csv, or ?format=md.",
      400
    );
  }

  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from("datasets")
    .select("name, profile_json, dictionary_json")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    const status = error ? 500 : 404;
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "GET",
      statusCode: status,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError(
      error ? "DB_ERROR" : "NOT_FOUND",
      error ? error.message : "Dataset not found.",
      status
    );
  }

  const safeSlug = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "dataset";

  const profile = data.profile_json as DatasetProfile;
  const dictionary = data.dictionary_json as DataDictionaryDocument;

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint,
    method: "GET",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  if (format === "csv") {
    return new NextResponse(exportDictionaryAsCsv(dictionary), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}-dictionary.csv"`,
      },
    });
  }

  if (format === "md") {
    return new NextResponse(exportAsMarkdown(profile, dictionary), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}-report.md"`,
      },
    });
  }

  return new NextResponse(exportAsJson(profile, dictionary), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug}-report.json"`,
    },
  });
}
