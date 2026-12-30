import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BillForm } from "@/components/bills/bill-form";
import { ApiKeysManager } from "@/components/settings/api-keys-manager";
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form";
import { TariffsWorkspace } from "@/components/tariffs/tariffs-workspace";
import { ToastProvider } from "@/components/ui/toast";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Sample presets and demo seed workflow", () => {
  it("fills sample entries across BillForm, TariffsWorkspace, ApiKeysManager, and ProfileSettingsForm", () => {
    render(
      <ToastProvider>
        <BillForm mode="create" defaultCurrency="INR" />
      </ToastProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Sample 3: High Spike \(415 kWh\)/i }),
    );
    expect(screen.getByPlaceholderText(/BESCOM/i)).toHaveValue(
      "BESCOM Demo Utility",
    );
    expect(screen.getByDisplayValue("415")).toBeInTheDocument();
    expect(screen.getByDisplayValue("3620")).toBeInTheDocument();
    cleanup();

    render(
      <ToastProvider>
        <TariffsWorkspace preferredCurrency="INR" initialTariffs={[]} />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Sample 2: Flat Tier Plan \(INR\)/i }),
    );
    expect(
      screen.getByDisplayValue("Sample Flat Tier Utility Plan (INR)"),
    ).toBeInTheDocument();
    expect(
      (screen.getByLabelText(/Slab calculation mode/i) as HTMLSelectElement)
        .value,
    ).toBe("flat");
    expect(screen.getByDisplayValue("5.25")).toBeInTheDocument();
    cleanup();

    render(
      <ToastProvider>
        <ApiKeysManager initialKeys={[]} />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Sample 2: Bill Importer/i }),
    );
    expect(
      screen.getByDisplayValue("Automated Bill Sync"),
    ).toBeInTheDocument();
    cleanup();

    render(
      <ToastProvider>
        <ProfileSettingsForm
          email="user@example.com"
          initialProfile={{
            id: "user-1",
            display_name: null,
            preferred_currency: "INR",
            timezone: "UTC",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          }}
        />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Sample 2: US \(USD/i }),
    );
    expect(screen.getByDisplayValue("Alex Morgan")).toBeInTheDocument();
    expect(screen.getByDisplayValue("USD")).toBeInTheDocument();
    expect(
      (screen.getByLabelText(/Timezone/i) as HTMLSelectElement).value,
    ).toBe("America/New_York");
  });

  it("seeds 4 sample bills and 1 tariff once and skips duplicates on retry", async () => {
    vi.resetModules();

    const mockCreateManualBill = vi.fn().mockResolvedValue({ bill: {}, warnings: [] });
    const mockRecompute = vi.fn().mockResolvedValue({});
    const mockCreateTariff = vi.fn().mockResolvedValue({});

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: true,
        authMethod: "session",
        user: { id: "user-seed-1" },
        supabase: {},
      }),
    }));
    vi.doMock("@/lib/billing/bill-service", () => ({
      listBills: vi
        .fn()
        .mockResolvedValueOnce({
          bills: [],
          pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 },
        })
        .mockResolvedValueOnce({
          bills: [
            {
              provider_name: "BESCOM Demo Utility",
              billing_period_start: "2026-08-01",
              billing_period_end: "2026-08-31",
            },
            {
              provider_name: "BESCOM Demo Utility",
              billing_period_start: "2026-09-01",
              billing_period_end: "2026-09-30",
            },
            {
              provider_name: "BESCOM Demo Utility",
              billing_period_start: "2026-10-01",
              billing_period_end: "2026-10-31",
            },
            {
              provider_name: "BESCOM Demo Utility",
              billing_period_start: "2026-11-01",
              billing_period_end: "2026-11-30",
            },
          ],
          pagination: { page: 1, pageSize: 100, total: 4, totalPages: 1 },
        }),
      createManualBill: mockCreateManualBill,
    }));
    vi.doMock("@/lib/analytics/anomaly-service", () => ({
      recomputeAnomaliesForUser: mockRecompute,
    }));
    vi.doMock("@/lib/tariffs/tariff-service", () => ({
      listTariffProfiles: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: "t-1" }]),
      createTariffProfile: mockCreateTariff,
    }));

    const route = await import("@/app/api/v1/demo-seed/route");

    const firstRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/demo-seed", {
        method: "POST",
      }),
    );
    expect(firstRes.status).toBe(201);
    const firstJson = await firstRes.json();
    expect(firstJson.billsInserted).toBe(4);
    expect(firstJson.tariffCreated).toBe(true);
    expect(mockCreateManualBill).toHaveBeenCalledTimes(4);
    expect(mockCreateTariff).toHaveBeenCalledTimes(1);

    const secondRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/demo-seed", {
        method: "POST",
      }),
    );
    expect(secondRes.status).toBe(201);
    const secondJson = await secondRes.json();
    expect(secondJson.billsInserted).toBe(0);
    expect(secondJson.tariffCreated).toBe(false);

    await waitFor(() => {
      expect(mockRecompute).toHaveBeenCalledTimes(1);
    });
  });
});
