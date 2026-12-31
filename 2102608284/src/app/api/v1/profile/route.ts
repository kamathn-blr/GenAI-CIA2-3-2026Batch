import { apiError, apiSuccess } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import { profileCsvText, profileRows } from "@/lib/profiler/profiler";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { profileApiJsonSchema } from "@/lib/validation/schemas";

const MAX_CSV_BYTES = 4_000_000;

export async function POST(req: Request) {
  const auth = await authenticateExternalApi(
    req,
    "profile:create",
    "/api/v1/profile"
  );
  if (!auth.ok) return auth.response;

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  let datasetName = "api_dataset.csv";
  let save = false;
  let result;

  try {
    if (contentType.includes("text/csv") || contentType.includes("text/plain")) {
      const csvText = await req.text();
      if (new TextEncoder().encode(csvText).length > MAX_CSV_BYTES) {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint: "/api/v1/profile",
          method: "POST",
          statusCode: 413,
          durationMs: Date.now() - auth.startedAt,
        });
        return apiError(
          "PAYLOAD_TOO_LARGE",
          "CSV body exceeds the 4 MB serverless limit.",
          413
        );
      }
      const headerName = req.headers.get("x-dataset-name")?.trim();
      if (headerName) datasetName = headerName;
      result = profileCsvText(csvText, datasetName);
    } else {
      const body = await req.json();
      const parsed = profileApiJsonSchema.safeParse(body);
      if (!parsed.success) {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint: "/api/v1/profile",
          method: "POST",
          statusCode: 400,
          durationMs: Date.now() - auth.startedAt,
        });
        return apiError(
          "VALIDATION_ERROR",
          "Provide either csvText or rows array in JSON body.",
          400,
          parsed.error.flatten()
        );
      }

      datasetName = parsed.data.datasetName;
      save = parsed.data.save;

      if (parsed.data.csvText) {
        result = profileCsvText(parsed.data.csvText, datasetName);
      } else if (parsed.data.rows) {
        result = profileRows(parsed.data.rows, undefined, datasetName);
      } else {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint: "/api/v1/profile",
          method: "POST",
          statusCode: 400,
          durationMs: Date.now() - auth.startedAt,
        });
        return apiError(
          "BAD_REQUEST",
          "Missing dataset input. Include either 'csvText' or 'rows'.",
          400
        );
      }
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not profile dataset.";
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint: "/api/v1/profile",
      method: "POST",
      statusCode: 400,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("BAD_REQUEST", message, 400);
  }

  let savedId: string | null = null;
  if (save) {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: savedRow } = await supabase
        .from("datasets")
        .insert({
          name: datasetName,
          source: "api",
          row_count: result.profile.rowCount,
          column_count: result.profile.columnCount,
          quality_score: result.profile.quality.overallScore,
          missing_cells: result.profile.missingCells,
          duplicate_rows: result.profile.duplicateRowCount,
          ai_enriched: false,
          profile_json: result.profile,
          dictionary_json: result.dictionary,
        })
        .select("id")
        .single();
      savedId = savedRow?.id ?? null;
    }
  }

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint: "/api/v1/profile",
    method: "POST",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  return apiSuccess({
    savedId,
    profile: result.profile,
    dictionary: result.dictionary,
    parseMeta: result.parseMeta,
  });
}
