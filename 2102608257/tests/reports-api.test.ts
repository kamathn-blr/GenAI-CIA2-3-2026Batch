// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";

const mockGetAuthenticatedApiContext = vi.fn();
const mockGenerateUserPdfReport = vi.fn();
const mockBuildUserEnergyReportData = vi.fn();

describe("GET /api/v1/reports", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    resetRateLimitsForTests();
  });

  it("returns 401 when unauthenticated", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: false,
        response: new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED" } }),
          { status: 401 },
        ),
      }),
    }));

    const route = await import("@/app/api/v1/reports/route");
    const res = await route.GET(
      new NextRequest("http://localhost:3000/api/v1/reports"),
    );
    expect(res.status).toBe(401);
  });

  it("validates query parameters and streams secure PDF download headers", async () => {
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: {},
    });
    mockGenerateUserPdfReport.mockResolvedValue({
      pdfBytes: Uint8Array.from(Buffer.from("%PDF-1.4\n%%EOF\n", "latin1")),
      filename: "wattwise-energy-report-all-2026-04-05.pdf",
      payload: {},
    });

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/reports/report-service", async () => {
      const actual = await vi.importActual<
        typeof import("@/lib/reports/report-service")
      >("@/lib/reports/report-service");
      return {
        ...actual,
        generateUserPdfReport: mockGenerateUserPdfReport,
        buildUserEnergyReportData: mockBuildUserEnergyReportData,
      };
    });

    const route = await import("@/app/api/v1/reports/route");

    const invalidRes = await route.GET(
      new NextRequest(
        "http://localhost:3000/api/v1/reports?preset=custom&from=2026-05-10&to=2026-05-01",
      ),
    );
    expect(invalidRes.status).toBe(400);

    const pdfRes = await route.GET(
      new NextRequest(
        "http://localhost:3000/api/v1/reports?preset=all&sections=summary,bills,forecast",
      ),
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get("Content-Type")).toBe("application/pdf");
    expect(pdfRes.headers.get("Content-Disposition")).toContain(
      'attachment; filename="wattwise-energy-report-all-2026-04-05.pdf"',
    );
    expect(pdfRes.headers.get("Cache-Control")).toContain("private");
    expect(pdfRes.headers.get("Cache-Control")).toContain("no-store");
    expect(pdfRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const bytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(bytes).toString("latin1")).toContain("%PDF-1.4");
  });

  it("enforces rate limiting and returns safe 500 error without stack traces", async () => {
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-rate" },
      supabase: {},
    });
    mockGenerateUserPdfReport.mockRejectedValue(
      new Error("Internal database connection string leaked"),
    );

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/reports/report-service", async () => {
      const actual = await vi.importActual<
        typeof import("@/lib/reports/report-service")
      >("@/lib/reports/report-service");
      return {
        ...actual,
        generateUserPdfReport: mockGenerateUserPdfReport,
      };
    });

    const route = await import("@/app/api/v1/reports/route");

    const failRes = await route.GET(
      new NextRequest("http://localhost:3000/api/v1/reports"),
    );
    expect(failRes.status).toBe(500);
    const errBody = await failRes.json();
    expect(errBody.error.code).toBe("REPORT_GENERATION_FAILED");
    expect(JSON.stringify(errBody)).not.toContain("connection string");

    // Exhaust remaining rate limit (19 more requests allowed, 21st blocked)
    for (let i = 0; i < 19; i++) {
      await route.GET(new NextRequest("http://localhost:3000/api/v1/reports"));
    }
    const limitedRes = await route.GET(
      new NextRequest("http://localhost:3000/api/v1/reports"),
    );
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("Retry-After")).toBeTruthy();
  });
});
