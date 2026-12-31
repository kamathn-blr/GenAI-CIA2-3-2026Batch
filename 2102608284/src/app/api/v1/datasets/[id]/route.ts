import { apiError, apiSuccess } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const endpoint = `/api/v1/datasets/${id}`;
  const auth = await authenticateExternalApi(req, "datasets:read", endpoint);
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from("datasets")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "GET",
      statusCode: 500,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("DB_ERROR", error.message, 500);
  }

  if (!data) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "GET",
      statusCode: 404,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("NOT_FOUND", "Dataset not found.", 404);
  }

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint,
    method: "GET",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  return apiSuccess({ dataset: data });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const endpoint = `/api/v1/datasets/${id}`;
  const auth = await authenticateExternalApi(req, "datasets:delete", endpoint);
  if (!auth.ok) return auth.response;

  const supabase = getSupabaseAdmin()!;
  const { data, error } = await supabase
    .from("datasets")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "DELETE",
      statusCode: 500,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("DB_ERROR", error.message, 500);
  }

  if (!data) {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "DELETE",
      statusCode: 404,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("NOT_FOUND", "Dataset not found.", 404);
  }

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint,
    method: "DELETE",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  return apiSuccess({ deleted: true, id: data.id });
}
