import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createApiKeySchema,
  type ApiKeyScope,
  type CreateApiKeyInput,
} from "@/lib/validation/api-keys";
import type { ApiKeyRow, Database } from "@/types/database";

export const API_KEY_TOKEN_PREFIX = "ww_live_";
export const EXTERNAL_API_KEY_RATE_LIMIT = 60;
export const EXTERNAL_API_KEY_WINDOW_MS = 60_000;

export type SanitizedApiKey = Omit<ApiKeyRow, "key_hash">;

export interface CreateApiKeyResult {
  apiKey: SanitizedApiKey;
  rawKey: string;
}

export type VerifyApiKeyResult =
  | {
      ok: true;
      userId: string;
      apiKeyId: string;
      keyPrefix: string;
      scopes: string[];
    }
  | {
      ok: false;
      code:
        | "INVALID_API_KEY"
        | "API_KEY_REVOKED"
        | "API_KEY_EXPIRED"
        | "INSUFFICIENT_SCOPE"
        | "RATE_LIMITED";
      message: string;
      status: 401 | 403 | 429;
      retryAfterSeconds?: number;
    };

export class ApiKeyValidationError extends Error {
  details: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    details: Array<{ field: string; message: string }> = [],
  ) {
    super(message);
    this.name = "ApiKeyValidationError";
    this.details = details;
  }
}

export class ApiKeyNotFoundError extends Error {
  constructor(message = "API key not found") {
    super(message);
    this.name = "ApiKeyNotFoundError";
  }
}

export class ApiKeyConfigError extends Error {
  constructor(
    message = "API_KEY_PEPPER must be configured on the server (minimum 16 characters).",
  ) {
    super(message);
    this.name = "ApiKeyConfigError";
  }
}

export function resolveApiKeyPepper(explicitPepper?: string): string {
  const pepper = explicitPepper ?? getServerEnv().API_KEY_PEPPER;
  if (!pepper || pepper.trim().length < 16) {
    throw new ApiKeyConfigError();
  }
  return pepper.trim();
}

/**
 * Generates a high-entropy 192-bit random secret prefixed with `ww_live_`.
 */
export function generateRawApiKey(): { rawKey: string; keyPrefix: string } {
  const secretPart = crypto.randomBytes(24).toString("base64url");
  const rawKey = `${API_KEY_TOKEN_PREFIX}${secretPart}`;
  const keyPrefix = rawKey.slice(0, 14);
  return { rawKey, keyPrefix };
}

/**
 * Computes a server-peppered SHA-256 HMAC hex digest of a raw API key.
 */
export function hashApiKeyWithPepper(rawKey: string, pepper: string): string {
  return crypto.createHmac("sha256", pepper).update(rawKey).digest("hex");
}

function constantTimeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(a, "utf8"),
    Buffer.from(b, "utf8"),
  );
}

export function sanitizeApiKeyRow(
  row: Pick<
    ApiKeyRow,
    | "id"
    | "user_id"
    | "name"
    | "key_prefix"
    | "scopes"
    | "last_used_at"
    | "expires_at"
    | "revoked_at"
    | "created_at"
  >,
): SanitizedApiKey {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    key_prefix: row.key_prefix,
    scopes: [...row.scopes],
    last_used_at: row.last_used_at,
    expires_at: row.expires_at,
    revoked_at: row.revoked_at,
    created_at: row.created_at,
  };
}

export async function listUserApiKeys(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<SanitizedApiKey[]> {
  const { data, error } = await supabase
    .from("api_keys")
    .select(
      "id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to list API keys: ${error.message}`);
  }

  return (data ?? []).map((row) => sanitizeApiKeyRow(row));
}

export async function createUserApiKey(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawBody: unknown,
  options?: { pepper?: string; now?: Date },
): Promise<CreateApiKeyResult> {
  const parsed = createApiKeySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new ApiKeyValidationError(
      "Invalid API key configuration.",
      parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const input: CreateApiKeyInput = parsed.data;
  const pepper = resolveApiKeyPepper(options?.pepper);
  const { rawKey, keyPrefix } = generateRawApiKey();
  const keyHash = hashApiKeyWithPepper(rawKey, pepper);

  const now = options?.now ?? new Date();
  const expiresAt =
    input.expiresInDays === null
      ? null
      : new Date(
          now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
        ).toISOString();

  const { data, error } = await supabase
    .from("api_keys")
    .insert({
      user_id: userId,
      name: input.name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: input.scopes,
      expires_at: expiresAt,
    })
    .select(
      "id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at",
    )
    .single();

  if (error || !data) {
    throw new Error(`Failed to create API key: ${error?.message ?? "unknown"}`);
  }

  await recordAuditEvent(supabase, {
    userId,
    actorType: "session",
    action: "api_key.created",
    resourceType: "api_key",
    resourceId: data.id,
    metadata: {
      keyPrefix,
      scopesCount: input.scopes.length,
    },
  });

  return {
    apiKey: sanitizeApiKeyRow(data),
    rawKey,
  };
}

export async function revokeUserApiKey(
  supabase: SupabaseClient<Database>,
  userId: string,
  keyId: string,
  options?: { now?: Date },
): Promise<SanitizedApiKey> {
  const { data: existing, error: fetchError } = await supabase
    .from("api_keys")
    .select(
      "id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at",
    )
    .eq("id", keyId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to look up API key: ${fetchError.message}`);
  }

  if (!existing) {
    throw new ApiKeyNotFoundError();
  }

  if (existing.revoked_at) {
    return sanitizeApiKeyRow(existing);
  }

  const revokedAt = (options?.now ?? new Date()).toISOString();
  const { data: updated, error: updateError } = await supabase
    .from("api_keys")
    .update({ revoked_at: revokedAt })
    .eq("id", keyId)
    .eq("user_id", userId)
    .select(
      "id, user_id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at",
    )
    .single();

  if (updateError || !updated) {
    throw new Error(
      `Failed to revoke API key: ${updateError?.message ?? "unknown"}`,
    );
  }

  await recordAuditEvent(supabase, {
    userId,
    actorType: "session",
    action: "api_key.revoked",
    resourceType: "api_key",
    resourceId: updated.id,
    metadata: { keyPrefix: updated.key_prefix },
  });

  return sanitizeApiKeyRow(updated);
}

/**
 * Verifies a Bearer API key against HMAC hash, revocation, expiry, required scope,
 * and sliding-window rate limits.
 */
export async function verifyBearerApiKey(
  supabase: SupabaseClient<Database>,
  rawKey: string,
  options?: {
    requiredScope?: ApiKeyScope;
    pepper?: string;
    nowMs?: number;
    rateLimit?: number;
    rateWindowMs?: number;
  },
): Promise<VerifyApiKeyResult> {
  const trimmed = rawKey.trim();
  if (
    !trimmed.startsWith(API_KEY_TOKEN_PREFIX) ||
    trimmed.length < API_KEY_TOKEN_PREFIX.length + 16
  ) {
    return {
      ok: false,
      code: "INVALID_API_KEY",
      message: "Invalid API key.",
      status: 401,
    };
  }

  const pepper = resolveApiKeyPepper(options?.pepper);
  const candidateHash = hashApiKeyWithPepper(trimmed, pepper);

  const { data, error } = await supabase
    .from("api_keys")
    .select("*")
    .eq("key_hash", candidateHash)
    .maybeSingle();

  if (error || !data || !constantTimeHexEquals(data.key_hash, candidateHash)) {
    return {
      ok: false,
      code: "INVALID_API_KEY",
      message: "Invalid API key.",
      status: 401,
    };
  }

  if (data.revoked_at !== null) {
    return {
      ok: false,
      code: "API_KEY_REVOKED",
      message: "API key has been revoked.",
      status: 401,
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  if (data.expires_at !== null && Date.parse(data.expires_at) <= nowMs) {
    return {
      ok: false,
      code: "API_KEY_EXPIRED",
      message: "API key has expired.",
      status: 401,
    };
  }

  if (options?.requiredScope && !data.scopes.includes(options.requiredScope)) {
    return {
      ok: false,
      code: "INSUFFICIENT_SCOPE",
      message: `API key lacks required scope: ${options.requiredScope}.`,
      status: 403,
    };
  }

  const rate = checkRateLimit(
    `apikey:${data.id}`,
    options?.rateLimit ?? EXTERNAL_API_KEY_RATE_LIMIT,
    options?.rateWindowMs ?? EXTERNAL_API_KEY_WINDOW_MS,
    nowMs,
  );

  if (!rate.allowed) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message: `API key rate limit exceeded. Retry in ${rate.retryAfterSeconds} seconds.`,
      status: 429,
      retryAfterSeconds: rate.retryAfterSeconds,
    };
  }

  // Update last_used_at best-effort without failing the API call
  try {
    await supabase
      .from("api_keys")
      .update({ last_used_at: new Date(nowMs).toISOString() })
      .eq("id", data.id);
  } catch {
    // Non-fatal
  }

  await recordAuditEvent(supabase, {
    userId: data.user_id,
    actorType: "api_key",
    action: "api_key.authenticated",
    resourceType: "api_key",
    resourceId: data.id,
    metadata: {
      keyPrefix: data.key_prefix,
      scope: options?.requiredScope ?? "none",
    },
  });

  return {
    ok: true,
    userId: data.user_id,
    apiKeyId: data.id,
    keyPrefix: data.key_prefix,
    scopes: [...data.scopes],
  };
}
