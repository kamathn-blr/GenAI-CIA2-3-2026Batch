// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TariffNotFoundError,
  TariffValidationError,
} from "@/lib/tariffs/tariff-service";

const mockGetAuthenticatedApiContext = vi.fn();
const mockListTariffProfiles = vi.fn();
const mockCreateTariffProfile = vi.fn();
const mockDeleteTariffProfile = vi.fn();
const mockGetAndPersistUserForecast = vi.fn();

describe("tariffs and forecast REST API routes", () => {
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

    const tariffsRoute = await import("@/app/api/v1/tariffs/route");
    const forecastRoute = await import("@/app/api/v1/forecast/route");

    expect((await tariffsRoute.GET()).status).toBe(401);
    expect(
      (
        await forecastRoute.GET(
          new NextRequest("http://localhost:3000/api/v1/forecast"),
        )
      ).status,
    ).toBe(401);
  });

  it("handles tariff CRUD validation/404 and forecast parameters", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockListTariffProfiles.mockResolvedValue([]);
    mockCreateTariffProfile.mockResolvedValue({
      id: "550e8400-e29b-41d4-a716-446655440000",
      name: "Home",
    });
    mockDeleteTariffProfile.mockRejectedValue(new TariffNotFoundError());
    mockGetAndPersistUserForecast.mockResolvedValue({
      forecast: { ready: false, reasonCode: "INSUFFICIENT_HISTORY" },
      selectedTariff: null,
      availableTariffs: [],
      estimatedCost: null,
      persistedForecastId: null,
    });

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/tariffs/tariff-service", () => ({
      TariffNotFoundError,
      TariffValidationError,
      listTariffProfiles: mockListTariffProfiles,
      createTariffProfile: mockCreateTariffProfile,
      deleteTariffProfile: mockDeleteTariffProfile,
      getTariffProfileById: vi.fn(),
      updateTariffProfile: vi.fn(),
    }));
    vi.doMock("@/lib/forecasting/forecast-service", () => ({
      getAndPersistUserForecast: mockGetAndPersistUserForecast,
    }));

    const tariffsRoute = await import("@/app/api/v1/tariffs/route");
    const tariffItemRoute = await import("@/app/api/v1/tariffs/[id]/route");
    const forecastRoute = await import("@/app/api/v1/forecast/route");

    const createRes = await tariffsRoute.POST(
      new NextRequest("http://localhost:3000/api/v1/tariffs", {
        method: "POST",
        body: JSON.stringify({ name: "Home" }),
      }),
    );
    expect(createRes.status).toBe(201);

    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const delMissing = await tariffItemRoute.DELETE(
      new NextRequest(`http://localhost:3000/api/v1/tariffs/${validId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: validId }) },
    );
    expect(delMissing.status).toBe(404);

    const badForecast = await forecastRoute.GET(
      new NextRequest("http://localhost:3000/api/v1/forecast?targetDays=2"),
    );
    expect(badForecast.status).toBe(400);

    const okForecast = await forecastRoute.GET(
      new NextRequest("http://localhost:3000/api/v1/forecast?targetDays=30"),
    );
    expect(okForecast.status).toBe(200);
  });
});
