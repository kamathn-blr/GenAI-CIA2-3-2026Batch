import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
import { ToastProvider } from "@/components/ui/toast";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import type { EnergyReportPayload } from "@/lib/reports/report-service";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function buildSampleReport(): EnergyReportPayload {
  const analytics = calculateAnalyticsReport(
    [
      {
        id: "bill-1",
        user_id: "user-1",
        provider_name: "BESCOM",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        units_consumed_kwh: 210,
        total_amount: 1700,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        notes: null,
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ],
    { preferredCurrency: "INR" },
  );

  return {
    generatedAtIso: "2026-04-05T10:00:00Z",
    accountDisplayName: "Asha Rao",
    preferredCurrency: "INR",
    timezone: "Asia/Kolkata",
    rangeLabel: "All verified periods",
    appliedRange: { preset: "all" },
    sections: [
      "summary",
      "charts",
      "bills",
      "anomalies",
      "forecast",
      "recommendations",
    ],
    analytics,
    anomalies: {
      items: [],
      openCount: 0,
      sufficiency: {
        verifiedBillCount: 1,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: ["Need at least 2 verified bills."],
      },
    },
    forecast: {
      forecast: {
        ready: false,
        reasonCode: "INSUFFICIENT_HISTORY",
        message: "At least 3 verified electricity bills are required.",
        verifiedBillCount: 1,
        requiredBillCount: 3,
        limitations: [],
      },
      selectedTariff: null,
      availableTariffs: [],
      estimatedCost: null,
      persistedForecastId: null,
    },
    recommendations: generateEnergyRecommendations({
      analytics,
      anomalies: [],
      activeTariff: null,
    }),
    aiCommentary: null,
  };
}

describe("ReportsWorkspace UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders report filters, downloads PDF securely, and displays errors on failure", async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:http://localhost/report");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        blob: async () => new Blob(["%PDF-1.4"], { type: "application/pdf" }),
        headers: new Headers({
          "Content-Disposition":
            'attachment; filename="wattwise-energy-report-all-2026-04-05.pdf"',
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: { message: "Unable to generate PDF report right now." },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ToastProvider>
        <ReportsWorkspace initialReport={buildSampleReport()} />
      </ToastProvider>,
    );

    expect(screen.getByText(/Configure PDF Report/i)).toBeInTheDocument();
    expect(screen.getByText("210 kWh")).toBeInTheDocument();
    expect(screen.getByText(/Trust & Labeling Preview/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Download PDF Report/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Latest exported file:/i)).toBeInTheDocument();
      expect(
        screen.getAllByText(/wattwise-energy-report-all-2026-04-05\.pdf/i)
          .length,
      ).toBeGreaterThanOrEqual(1);
    });

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:http://localhost/report");

    // Second click simulates API failure
    fireEvent.click(
      screen.getByRole("button", { name: /Download PDF Report/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Report configuration or generation issue/i),
      ).toBeInTheDocument();
    });
  });
});
