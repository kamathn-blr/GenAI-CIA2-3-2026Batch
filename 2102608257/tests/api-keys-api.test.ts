// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getOpenApiSpecification } from "@/lib/api/openapi";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";

describe("External API authentication, key endpoints, and OpenAPI spec", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    resetRateLimitsForTests();
  });

  it("rejects query-parameter API keys and blocks API keys from key management endpoints", async () => {
    vi.doMock("@/lib/supabase/config", () => ({
      isSupabaseConfigured: () => true,
      getSupabaseServiceConfig: () => ({
        url: "https://example.supabase.co",
        serviceRoleKey: "service-role-key",
      }),
    }));

    const billsRoute = await import("@/app/api/v1/bills/route");
    const keysRoute = await import("@/app/api/v1/api-keys/route");

    const queryTokenRes = await billsRoute.GET(
      new NextRequest(
        "http://localhost:3000/api/v1/bills?api_key=ww_live_secret1234567890",
      ),
    );
    expect(queryTokenRes.status).toBe(401);
    const queryJson = await queryTokenRes.json();
    expect(queryJson.error.code).toBe("QUERY_AUTH_FORBIDDEN");

    const bearerOnKeysRes = await keysRoute.GET(
      new NextRequest("http://localhost:3000/api/v1/api-keys", {
        headers: {
          Authorization: "Bearer ww_live_secret1234567890",
        },
      }),
    );
    expect(bearerOnKeysRes.status).toBe(403);
    const bearerJson = await bearerOnKeysRes.json();
    expect(bearerJson.error.code).toBe("SESSION_REQUIRED");
  });

  it("authenticates external REST requests via Bearer token with scope checks and user scoping", async () => {
    const mockListBills = vi.fn().mockResolvedValue({
      bills: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    });

    vi.doMock("@/lib/supabase/config", () => ({
      isSupabaseConfigured: () => true,
      getSupabaseServiceConfig: () => ({
        url: "https://example.supabase.co",
        serviceRoleKey: "service-role-key",
      }),
    }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: vi.fn(),
      createServiceRoleSupabaseClient: () => ({}),
    }));
    vi.doMock("@/lib/security/api-key-service", async () => {
      const actual = await vi.importActual<
        typeof import("@/lib/security/api-key-service")
      >("@/lib/security/api-key-service");
      return {
        ...actual,
        verifyBearerApiKey: vi.fn(
          async (_sb: unknown, rawKey: string, opts?: { requiredScope?: string }) => {
            if (rawKey !== "ww_live_valid_token_1234567890") {
              return {
                ok: false as const,
                code: "INVALID_API_KEY" as const,
                message: "Invalid API key.",
                status: 401 as const,
              };
            }
            if (opts?.requiredScope === "bills:write") {
              return {
                ok: false as const,
                code: "INSUFFICIENT_SCOPE" as const,
                message: "API key lacks required scope: bills:write.",
                status: 403 as const,
              };
            }
            return {
              ok: true as const,
              userId: "user-ext-1",
              apiKeyId: "key-1",
              keyPrefix: "ww_live_valid_",
              scopes: ["bills:read"],
            };
          },
        ),
      };
    });
    vi.doMock("@/lib/billing/bill-service", async () => {
      const actual = await vi.importActual<
        typeof import("@/lib/billing/bill-service")
      >("@/lib/billing/bill-service");
      return {
        ...actual,
        listBills: mockListBills,
      };
    });

    const billsRoute = await import("@/app/api/v1/bills/route");

    const okRes = await billsRoute.GET(
      new NextRequest("http://localhost:3000/api/v1/bills?page=2&pageSize=10", {
        headers: {
          Authorization: "Bearer ww_live_valid_token_1234567890",
        },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(mockListBills).toHaveBeenCalledWith(
      expect.anything(),
      "user-ext-1",
      expect.objectContaining({ page: 2, pageSize: 10 }),
    );

    const forbiddenRes = await billsRoute.POST(
      new NextRequest("http://localhost:3000/api/v1/bills", {
        method: "POST",
        headers: {
          Authorization: "Bearer ww_live_valid_token_1234567890",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(forbiddenRes.status).toBe(403);
    const forbiddenJson = await forbiddenRes.json();
    expect(forbiddenJson.error.code).toBe("INSUFFICIENT_SCOPE");
  });

  it("serves OpenAPI 3.0.3 JSON matching all documented public /api/v1 paths", async () => {
    const openapiRoute = await import("@/app/api/v1/openapi.json/route");
    const res = await openapiRoute.GET();
    expect(res.status).toBe(200);

    const doc = (await res.json()) as ReturnType<typeof getOpenApiSpecification> & {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(doc.openapi).toBe("3.0.3");
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining([
        "/api/v1/bills",
        "/api/v1/bills/{id}",
        "/api/v1/analytics",
        "/api/v1/anomalies",
        "/api/v1/forecast",
        "/api/v1/assistant/chat",
        "/api/v1/reports",
        "/api/v1/api-keys",
        "/api/v1/api-keys/{id}",
      ]),
    );
  });
});
