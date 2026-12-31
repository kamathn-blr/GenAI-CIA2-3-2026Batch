import crypto from "crypto";
import type { NextResponse } from "next/server";
import { apiError } from "../api/responses";
import { getSupabaseAdmin } from "../supabase/server";
import type { ApiScope } from "../validation/schemas";

export interface AuthenticatedApiKey {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit_per_min: number;
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Generates a fresh API key with a clear prefix for easy identification.
 * Only `keyHash` and `keyPrefix` should be stored in the database.
 */
export function generateApiKey() {
  const randomBytes = crypto.randomBytes(24).toString("base64url");
  const rawKey = `dda_live_${randomBytes}`;
  const keyPrefix = rawKey.slice(0, 14);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export function extractApiKeyFromRequest(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const xApiKey = req.headers.get("x-api-key")?.trim();
  if (xApiKey) return xApiKey;
  return null;
}

export async function logApiUsage(params: {
  apiKeyId: string | null;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
}) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase || !params.apiKeyId) return;
    await supabase.from("api_usage_logs").insert({
      api_key_id: params.apiKeyId,
      endpoint: params.endpoint,
      method: params.method,
      status_code: params.statusCode,
      duration_ms: Math.max(0, Math.round(params.durationMs)),
    });
  } catch {
    // Non-blocking audit logging
  }
}

export type AuthCheckResult =
  | { ok: true; key: AuthenticatedApiKey; startedAt: number }
  | { ok: false; response: NextResponse };

/**
 * Authenticates an external API request, verifies required scope, and checks
 * simple per-key sliding 1-minute rate limiting using Supabase logs.
 *
 * NOTE (Faculty Review Checkpoint): External access remains blocked (503/401)
 * until Supabase credentials, live API key records, and faculty-reviewed auth
 * checks are completed and verified.
 */
export async function authenticateExternalApi(
  req: Request,
  requiredScope: ApiScope,
  endpointPath: string
): Promise<AuthCheckResult> {
  const startedAt = Date.now();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return {
      ok: false,
      response: apiError(
        "SERVICE_NOT_CONFIGURED",
        "External API authentication requires Supabase Postgres (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) plus a reviewed API key setup. See API_CHECKPOINT.md.",
        503
      ),
    };
  }

  const rawKey = extractApiKeyFromRequest(req);
  if (!rawKey) {
    return {
      ok: false,
      response: apiError(
        "UNAUTHORIZED",
        "Missing API key. Send 'Authorization: Bearer <key>' or 'x-api-key: <key>'.",
        401
      ),
    };
  }

  const keyHash = hashApiKey(rawKey);
  const { data: keyRow, error } = await supabase
    .from("api_keys")
    .select(
      "id, name, key_prefix, scopes, rate_limit_per_min, is_active, expires_at"
    )
    .eq("key_hash", keyHash)
    .maybeSingle();

  if (error || !keyRow) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Invalid API key.", 401),
    };
  }

  if (!keyRow.is_active) {
    await logApiUsage({
      apiKeyId: keyRow.id,
      endpoint: endpointPath,
      method: req.method,
      statusCode: 401,
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "This API key has been revoked.", 401),
    };
  }

  if (keyRow.expires_at && new Date(keyRow.expires_at).getTime() < Date.now()) {
    await logApiUsage({
      apiKeyId: keyRow.id,
      endpoint: endpointPath,
      method: req.method,
      statusCode: 401,
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "This API key has expired.", 401),
    };
  }

  const scopes: string[] = Array.isArray(keyRow.scopes) ? keyRow.scopes : [];
  if (!scopes.includes(requiredScope)) {
    await logApiUsage({
      apiKeyId: keyRow.id,
      endpoint: endpointPath,
      method: req.method,
      statusCode: 403,
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        `Insufficient permissions. This endpoint requires scope "${requiredScope}".`,
        403,
        { requiredScope, grantedScopes: scopes }
      ),
    };
  }

  // Sliding 60-second rate limit check
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const limit = keyRow.rate_limit_per_min ?? 20;
  const { count } = await supabase
    .from("api_usage_logs")
    .select("id", { count: "exact", head: true })
    .eq("api_key_id", keyRow.id)
    .gte("created_at", oneMinuteAgo);

  if ((count ?? 0) >= limit) {
    await logApiUsage({
      apiKeyId: keyRow.id,
      endpoint: endpointPath,
      method: req.method,
      statusCode: 429,
      durationMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      response: apiError(
        "RATE_LIMIT_EXCEEDED",
        `Rate limit exceeded (${limit} requests per minute). Please retry shortly.`,
        429,
        undefined,
        { "Retry-After": "60" }
      ),
    };
  }

  supabase
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id)
    .then(() => {});

  return {
    ok: true,
    key: {
      id: keyRow.id,
      name: keyRow.name,
      key_prefix: keyRow.key_prefix,
      scopes,
      rate_limit_per_min: limit,
    },
    startedAt,
  };
}
