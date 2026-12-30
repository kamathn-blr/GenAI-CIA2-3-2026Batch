// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import {
  API_KEY_TOKEN_PREFIX,
  ApiKeyNotFoundError,
  createUserApiKey,
  hashApiKeyWithPepper,
  listUserApiKeys,
  revokeUserApiKey,
  verifyBearerApiKey,
} from "@/lib/security/api-key-service";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";
import type { Database } from "@/types/database";

const TEST_PEPPER = "test-pepper-at-least-32-chars-long-1234";

function createInMemoryApiKeySupabase() {
  const apiKeys: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];
  let seq = 1;

  const from = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const applyRows = () => {
      if (table === "audit_logs" && pendingInsert) {
        const entry = {
          id: `audit-${seq++}`,
          created_at: new Date().toISOString(),
          ...pendingInsert,
        };
        auditLogs.push(entry);
        return [entry];
      }

      if (table === "api_keys" && pendingInsert) {
        const row = {
          id: `550e8400-e29b-41d4-a716-44665544000${seq++}`,
          last_used_at: null,
          revoked_at: null,
          created_at: new Date().toISOString(),
          ...pendingInsert,
        };
        apiKeys.push(row);
        return [row];
      }

      const matched = apiKeys.filter((row) => filters.every((fn) => fn(row)));
      if (table === "api_keys" && pendingUpdate) {
        for (const row of matched) {
          Object.assign(row, pendingUpdate);
        }
      }
      return matched;
    };

    const builder = {
      select: () => builder,
      insert: (payload: Record<string, unknown>) => {
        pendingInsert = payload;
        return builder;
      },
      update: (patch: Record<string, unknown>) => {
        pendingUpdate = patch;
        return builder;
      },
      eq: (col: string, val: unknown) => {
        filters.push((row) => row[col] === val);
        return builder;
      },
      order: () => builder,
      single: () => {
        const rows = applyRows();
        return Promise.resolve({
          data: rows[0] ?? null,
          error: rows[0] ? null : { message: "Not found" },
        });
      },
      maybeSingle: () => {
        const rows = applyRows();
        return Promise.resolve({
          data: rows[0] ?? null,
          error: null,
        });
      },
      then: (resolve: (val: unknown) => void) => {
        const rows = applyRows();
        return Promise.resolve({ data: rows, error: null }).then(resolve);
      },
    };

    return builder;
  };

  return {
    supabase: { from } as unknown as SupabaseClient<Database>,
    apiKeys,
    auditLogs,
  };
}

describe("API key lifecycle and HMAC verification", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it("creates high-entropy key, stores only HMAC hash & prefix, and enforces scopes/expiry/revocation/rate-limits", async () => {
    const { supabase, apiKeys, auditLogs } = createInMemoryApiKeySupabase();

    const created = await createUserApiKey(
      supabase,
      "user-a",
      {
        name: "Analytics Script",
        scopes: ["bills:read", "analytics:read"],
        expiresInDays: 30,
      },
      { pepper: TEST_PEPPER, now: new Date("2026-04-01T00:00:00Z") },
    );

    expect(created.rawKey.startsWith(API_KEY_TOKEN_PREFIX)).toBe(true);
    expect(created.rawKey.length).toBeGreaterThanOrEqual(36);
    expect(created.apiKey.key_prefix).toBe(created.rawKey.slice(0, 14));
    expect("key_hash" in created.apiKey).toBe(false);

    // Stored DB row contains HMAC hash, never raw key
    expect(apiKeys[0]?.key_hash).toBe(
      hashApiKeyWithPepper(created.rawKey, TEST_PEPPER),
    );
    expect(JSON.stringify(apiKeys)).not.toContain(created.rawKey);

    // Cross-user isolation on list & revoke
    const bobKeys = await listUserApiKeys(supabase, "user-b");
    expect(bobKeys).toHaveLength(0);
    await expect(
      revokeUserApiKey(supabase, "user-b", created.apiKey.id),
    ).rejects.toBeInstanceOf(ApiKeyNotFoundError);

    // Active key succeeds with required scope
    const ok = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "bills:read",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-04-02T00:00:00Z"),
      rateLimit: 2,
      rateWindowMs: 60_000,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.userId).toBe("user-a");
    }

    // Wrong scope returns 403 INSUFFICIENT_SCOPE
    const wrongScope = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "bills:write",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-04-02T00:00:00Z"),
    });
    expect(wrongScope.ok).toBe(false);
    if (!wrongScope.ok) {
      expect(wrongScope.code).toBe("INSUFFICIENT_SCOPE");
      expect(wrongScope.status).toBe(403);
    }

    // Exhaust rate limit (2nd allowed call succeeds, 3rd returns 429)
    const secondOk = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "analytics:read",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-04-02T00:00:10Z"),
      rateLimit: 2,
      rateWindowMs: 60_000,
    });
    expect(secondOk.ok).toBe(true);

    const rateLimited = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "analytics:read",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-04-02T00:00:20Z"),
      rateLimit: 2,
      rateWindowMs: 60_000,
    });
    expect(rateLimited.ok).toBe(false);
    if (!rateLimited.ok) {
      expect(rateLimited.code).toBe("RATE_LIMITED");
      expect(rateLimited.status).toBe(429);
    }

    // Expired check fails with 401 API_KEY_EXPIRED
    const expired = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "bills:read",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-06-01T00:00:00Z"),
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.code).toBe("API_KEY_EXPIRED");
      expect(expired.status).toBe(401);
    }

    // Revoked key fails with 401 API_KEY_REVOKED
    const revoked = await revokeUserApiKey(
      supabase,
      "user-a",
      created.apiKey.id,
      { now: new Date("2026-04-03T00:00:00Z") },
    );
    expect(revoked.revoked_at).toBe("2026-04-03T00:00:00.000Z");

    const afterRevoke = await verifyBearerApiKey(supabase, created.rawKey, {
      requiredScope: "bills:read",
      pepper: TEST_PEPPER,
      nowMs: Date.parse("2026-04-04T00:00:00Z"),
    });
    expect(afterRevoke.ok).toBe(false);
    if (!afterRevoke.ok) {
      expect(afterRevoke.code).toBe("API_KEY_REVOKED");
      expect(afterRevoke.status).toBe(401);
    }

    // Audit logs never contain raw keys
    expect(auditLogs.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(auditLogs)).not.toContain(created.rawKey);
  });
});
