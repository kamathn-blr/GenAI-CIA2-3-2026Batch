import { apiError, apiSuccess } from "@/lib/api/responses";
import { authenticateExternalApi, logApiUsage } from "@/lib/auth/api-keys";
import {
  enrichDictionaryWithGemini,
  GeminiEnrichmentError,
} from "@/lib/gemini/enrich";
import { enrichRequestSchema } from "@/lib/validation/schemas";

export const maxDuration = 30;

export async function POST(req: Request) {
  const endpoint = "/api/v1/dictionary/enrich";
  const auth = await authenticateExternalApi(
    req,
    "dictionary:enrich",
    endpoint
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "POST",
      statusCode: 400,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("BAD_REQUEST", "Request body must be valid JSON.", 400);
  }

  const parsed = enrichRequestSchema.safeParse(body);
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
      "Invalid column metadata payload.",
      400,
      parsed.error.flatten()
    );
  }

  try {
    const { data, modelUsed } = await enrichDictionaryWithGemini(parsed.data);
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "POST",
      statusCode: 200,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiSuccess({
      modelUsed,
      enrichedAt: new Date().toISOString(),
      ...data,
    });
  } catch (err) {
    const status = err instanceof GeminiEnrichmentError ? err.status : 500;
    const message =
      err instanceof Error ? err.message : "Unexpected Gemini enrichment error.";
    await logApiUsage({
      apiKeyId: auth.key.id,
      endpoint,
      method: "POST",
      statusCode: status,
      durationMs: Date.now() - auth.startedAt,
    });
    return apiError("GEMINI_ERROR", message, status);
  }
}
