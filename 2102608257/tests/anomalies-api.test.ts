// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedApiContext = vi.fn();
const mockListAnomalies = vi.fn();
const mockGetAnomalyById = vi.fn();
const mockUpdateAnomalyStatus = vi.fn();
const mockRecomputeAnomaliesForUser = vi.fn();

describe("anomalies REST API routes", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("blocks unauthenticated requests with 401", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: false,
        response: new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED" } }),
          { status: 401 },
        ),
      }),
    }));

    const listRoute = await import("@/app/api/v1/anomalies/route");
    const recomputeRoute = await import("@/app/api/v1/anomalies/recompute/route");
    expect(
      (
        await listRoute.GET(
          new NextRequest("http://localhost:3000/api/v1/anomalies"),
        )
      ).status,
    ).toBe(401);
    expect((await recomputeRoute.POST()).status).toBe(401);
  });

  it("lists anomalies, updates status, and triggers recomputation", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockListAnomalies.mockResolvedValue({
      anomalies: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
      openCount: 0,
      sufficiency: {
        verifiedBillCount: 0,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: [],
      },
    });
    mockUpdateAnomalyStatus.mockResolvedValue({
      id: "550e8400-e29b-41d4-a716-446655440000",
      status: "acknowledged",
    });
    mockRecomputeAnomaliesForUser.mockResolvedValue({
      findingsCount: 1,
      sufficiency: { verifiedBillCount: 2 },
    });

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/analytics/anomaly-service", () => ({
      AnomalyNotFoundError: class extends Error {},
      AnomalyValidationError: class extends Error {},
      listAnomalies: mockListAnomalies,
      getAnomalyById: mockGetAnomalyById,
      updateAnomalyStatus: mockUpdateAnomalyStatus,
      recomputeAnomaliesForUser: mockRecomputeAnomaliesForUser,
    }));

    const listRoute = await import("@/app/api/v1/anomalies/route");
    const itemRoute = await import("@/app/api/v1/anomalies/[id]/route");
    const recomputeRoute = await import("@/app/api/v1/anomalies/recompute/route");

    const listRes = await listRoute.GET(
      new NextRequest("http://localhost:3000/api/v1/anomalies?status=open"),
    );
    expect(listRes.status).toBe(200);

    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const patchRes = await itemRoute.PATCH(
      new NextRequest(`http://localhost:3000/api/v1/anomalies/${validId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "acknowledged" }),
      }),
      { params: Promise.resolve({ id: validId }) },
    );
    expect(patchRes.status).toBe(200);

    const recRes = await recomputeRoute.POST();
    expect(recRes.status).toBe(200);
    expect(mockRecomputeAnomaliesForUser).toHaveBeenCalledWith(
      fakeSupabase,
      "user-1",
    );
  });
});
