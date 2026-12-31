import { apiError, apiSuccess } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const auth = await authenticateExternalApi(
    req,
    "datasets:read",
    "/api/v1/datasets"
  );
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from("datasets")
    .select(
      "id, name, source, row_count, column_count, quality_score, missing_cells, duplicate_rows, ai_enriched, created_at, updated_at"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint: "/api/v1/datasets",
      method: "GET",
      statusCode: 500,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("DB_ERROR", error.message, 500);
  }

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint: "/api/v1/datasets",
    method: "GET",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  return apiSuccess({
    count: data?.length ?? 0,
    datasets: data ?? [],
  });
}
