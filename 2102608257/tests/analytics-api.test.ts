// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedApiContext = vi.fn();
const mockGetOwnProfile = vi.fn();
const mockGetUserAnalyticsReport = vi.fn();

describe("GET /api/v1/analytics", () => {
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

    const { GET } = await import("@/app/api/v1/analytics/route");
    const res = await GET(
      new NextRequest("http://localhost:3000/api/v1/analytics"),
    );
    expect(res.status).toBe(401);
  });

  it("validates query params and returns scoped analytics report", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockGetOwnProfile.mockResolvedValue({ preferred_currency: "INR" });
    mockGetUserAnalyticsReport.mockResolvedValue({
      report: { summary: { verifiedBillCount: 2 } },
      rangeLabel: "Last 3 months",
      appliedRange: { preset: "3m" },
    });

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/auth/profile-service", () => ({
      getOwnProfile: mockGetOwnProfile,
    }));
    vi.doMock("@/lib/analytics/analytics-service", () => ({
      getUserAnalyticsReport: mockGetUserAnalyticsReport,
    }));

    const { GET } = await import("@/app/api/v1/analytics/route");

    const badRes = await GET(
      new NextRequest(
        "http://localhost:3000/api/v1/analytics?preset=custom&from=2026-06-01&to=2026-05-01",
      ),
    );
    expect(badRes.status).toBe(400);

    const okRes = await GET(
      new NextRequest("http://localhost:3000/api/v1/analytics?preset=3m"),
    );
    expect(okRes.status).toBe(200);
    expect(mockGetUserAnalyticsReport).toHaveBeenCalledWith(
      fakeSupabase,
      "user-1",
      expect.objectContaining({ preset: "3m" }),
      "INR",
    );
  });
});
