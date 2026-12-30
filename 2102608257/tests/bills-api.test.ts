import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BillNotFoundError,
  BillValidationError,
} from "@/lib/billing/bill-service";

const mockGetAuthenticatedApiContext = vi.fn();
const mockListBills = vi.fn();
const mockCreateManualBill = vi.fn();
const mockGetBillById = vi.fn();
const mockUpdateBill = vi.fn();
const mockDeleteBill = vi.fn();

describe("bills REST API routes", () => {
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

    const collection = await import("@/app/api/v1/bills/route");
    const item = await import("@/app/api/v1/bills/[id]/route");

    expect(
      (await collection.GET(new NextRequest("http://localhost:3000/api/v1/bills")))
        .status,
    ).toBe(401);
    expect(
      (
        await item.GET(
          new NextRequest("http://localhost:3000/api/v1/bills/id"),
          { params: Promise.resolve({ id: "550e8400-e29b-41d4-a716-446655440000" }) },
        )
      ).status,
    ).toBe(401);
  });

  it("validates UUIDs, creates bills (201), handles 404 and 400 cleanly", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockListBills.mockResolvedValue({
      bills: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    });
    mockCreateManualBill.mockResolvedValue({
      bill: { id: "550e8400-e29b-41d4-a716-446655440000", provider_name: "BESCOM" },
      warnings: [{ existingBillId: "existing-1", reason: "Overlap" }],
    });
    mockGetBillById.mockResolvedValue(null);
    mockUpdateBill.mockRejectedValue(
      new BillValidationError("Invalid merged bill state"),
    );
    mockDeleteBill.mockRejectedValue(new BillNotFoundError());

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/billing/bill-service", () => ({
      BillNotFoundError,
      BillValidationError,
      listBills: mockListBills,
      createManualBill: mockCreateManualBill,
      getBillById: mockGetBillById,
      updateBill: mockUpdateBill,
      deleteBill: mockDeleteBill,
    }));

    const collection = await import("@/app/api/v1/bills/route");
    const item = await import("@/app/api/v1/bills/[id]/route");

    const listRes = await collection.GET(
      new NextRequest("http://localhost:3000/api/v1/bills?page=1&status=verified"),
    );
    expect(listRes.status).toBe(200);
    expect(mockListBills).toHaveBeenCalledWith(
      fakeSupabase,
      "user-1",
      expect.objectContaining({ page: 1, status: "verified" }),
    );

    const postRes = await collection.POST(
      new NextRequest("http://localhost:3000/api/v1/bills", {
        method: "POST",
        body: JSON.stringify({ provider_name: "BESCOM" }),
      }),
    );
    expect(postRes.status).toBe(201);
    const postJson = await postRes.json();
    expect(postJson.warnings).toHaveLength(1);

    const badIdRes = await item.GET(
      new NextRequest("http://localhost:3000/api/v1/bills/bad-id"),
      { params: Promise.resolve({ id: "bad-id" }) },
    );
    expect(badIdRes.status).toBe(400);

    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const missingRes = await item.GET(
      new NextRequest(`http://localhost:3000/api/v1/bills/${validId}`),
      { params: Promise.resolve({ id: validId }) },
    );
    expect(missingRes.status).toBe(404);

    const badPatchRes = await item.PATCH(
      new NextRequest(`http://localhost:3000/api/v1/bills/${validId}`, {
        method: "PATCH",
        body: JSON.stringify({ billing_period_end: "2020-01-01" }),
      }),
      { params: Promise.resolve({ id: validId }) },
    );
    expect(badPatchRes.status).toBe(400);

    const deleteMissingRes = await item.DELETE(
      new NextRequest(`http://localhost:3000/api/v1/bills/${validId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: validId }) },
    );
    expect(deleteMissingRes.status).toBe(404);
  });
});
