import { apiError, apiSuccess } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import {
  buildEnrichmentRequestPayload,
  profileCsvText,
  profileRows,
} from "@/lib/profiler/profiler";
import { profileApiJsonSchema } from "@/lib/validation/schemas";

const MAX_CSV_BYTES = 4_000_000;

/**
 * Dedicated deterministic Data Dictionary generation endpoint.
 * Reuses the exact same profiling engine used by the dashboard (zero AI dependency).
 */
export async function POST(req: Request) {
  const endpoint = "/api/v1/dictionary";
  const auth = await authenticateExternalApi(req, "profile:create", endpoint);
  if (!auth.ok) return auth.response;

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  let result;

  try {
    if (contentType.includes("text/csv") || contentType.includes("text/plain")) {
      const csvText = await req.text();
      if (new TextEncoder().encode(csvText).length > MAX_CSV_BYTES) {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint,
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
      const datasetName =
        req.headers.get("x-dataset-name")?.trim() || "api_dataset.csv";
      result = profileCsvText(csvText, datasetName);
    } else {
      const body = await req.json();
      const parsed = profileApiJsonSchema.safeParse(body);
      if (!parsed.success) {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint,
          method: "POST",
          statusCode: 400,
          durationMs: Date.now() - auth.startedAt,
        });
        return apiError(
          "VALIDATION_ERROR",
          "Provide either 'csvText' or 'rows' array in JSON body.",
          400,
          parsed.error.flatten()
        );
      }

      if (parsed.data.csvText) {
        result = profileCsvText(parsed.data.csvText, parsed.data.datasetName);
      } else if (parsed.data.rows) {
        result = profileRows(
          parsed.data.rows,
          undefined,
          parsed.data.datasetName
        );
      } else {
        await logApiUsage({
          apiKeyId: auth.key.id,
          endpoint,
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
      err instanceof Error ? err.message : "Could not generate data dictionary.";
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "POST",
      statusCode: 400,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("BAD_REQUEST", message, 400);
  }

  await logApiUsage({
    apiKeyId: auth.key.id,
    endpoint,
    method: "POST",
    statusCode: 200,
    durationMs: Date.now() - auth.startedAt,
  });

  return apiSuccess({
    datasetName: result.profile.datasetName,
    rowCount: result.profile.rowCount,
    columnCount: result.profile.columnCount,
    dictionary: result.dictionary,
    redactedAiSummaryPreview: buildEnrichmentRequestPayload(result.profile),
  });
}
