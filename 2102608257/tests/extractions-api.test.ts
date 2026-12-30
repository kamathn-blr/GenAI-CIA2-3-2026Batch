// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";

const mockGetAuthenticatedApiContext = vi.fn();
const mockGetOwnProfile = vi.fn();
const mockUploadAndExtractBill = vi.fn();
const mockListExtractions = vi.fn();
const mockConfirmExtraction = vi.fn();

describe("extractions REST API routes", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    resetRateLimitsForTests();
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

    const route = await import("@/app/api/v1/extractions/route");
    expect((await route.GET()).status).toBe(401);
    expect(
      (
        await route.POST(
          new NextRequest("http://localhost:3000/api/v1/extractions", {
            method: "POST",
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("validates uploads, handles UploadValidationError status codes, and confirms extractions", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockGetOwnProfile.mockResolvedValue({ preferred_currency: "INR" });
    mockListExtractions.mockResolvedValue([]);

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/auth/profile-service", () => ({
      getOwnProfile: mockGetOwnProfile,
    }));
    vi.doMock("@/lib/extraction/extraction-service", () => ({
      listExtractions: mockListExtractions,
      uploadAndExtractBill: mockUploadAndExtractBill,
      confirmExtraction: mockConfirmExtraction,
      ExtractionNotFoundError: class extends Error {},
      ExtractionStateError: class extends Error {},
    }));

    const { UploadValidationError } = await import(
      "@/lib/extraction/upload-validation"
    );
    const route = await import("@/app/api/v1/extractions/route");
    const confirmRoute = await import(
      "@/app/api/v1/extractions/[id]/confirm/route"
    );

    mockUploadAndExtractBill.mockRejectedValueOnce(
      new UploadValidationError(
        "UNSUPPORTED_FILE_TYPE",
        "Unsupported file",
        415,
      ),
    );

    const fdBad = new FormData();
    fdBad.append("file", new File(["hello"], "bad.txt", { type: "text/plain" }));
    const badRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/extractions", {
        method: "POST",
        body: fdBad,
      }),
    );
    expect(badRes.status).toBe(415);

    mockUploadAndExtractBill.mockResolvedValueOnce({
      id: "550e8400-e29b-41d4-a716-446655440000",
      status: "needs_review",
    });
    const fdGood = new FormData();
    fdGood.append(
      "file",
      new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "bill.pdf", {
        type: "application/pdf",
      }),
    );
    const okRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/extractions", {
        method: "POST",
        body: fdGood,
      }),
    );
    expect(okRes.status).toBe(201);

    mockConfirmExtraction.mockResolvedValueOnce({
      bill: { id: "bill-1", verification_status: "verified" },
      extraction: { id: "550e8400-e29b-41d4-a716-446655440000", status: "confirmed" },
      warnings: [],
    });
    const confirmRes = await confirmRoute.POST(
      new NextRequest(
        "http://localhost:3000/api/v1/extractions/550e8400-e29b-41d4-a716-446655440000/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            provider_name: "BESCOM",
            billing_period_start: "2026-01-01",
            billing_period_end: "2026-01-31",
            units_consumed_kwh: 300,
            total_amount: 2100,
            currency: "INR",
          }),
        },
      ),
      {
        params: Promise.resolve({
          id: "550e8400-e29b-41d4-a716-446655440000",
        }),
      },
    );
    expect(confirmRes.status).toBe(201);
  });
});
