import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnomaliesWorkspace } from "@/components/anomalies/anomalies-workspace";
import { ToastProvider } from "@/components/ui/toast";
import type { AnomalyListResult } from "@/lib/analytics/anomaly-service";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_RESULT: AnomalyListResult = {
  anomalies: [
    {
      id: "550e8400-e29b-41d4-a716-446655440000",
      user_id: "user-1",
      bill_id: "bill-2",
      metric: "daily_kwh",
      observed_value: 20,
      baseline_value: 10,
      deviation_percent: 100,
      severity: "high",
      rule_id: "period_over_period_daily_spike_v1",
      algorithm_version: "1.0.0",
      status: "open",
      evidence: {
        billPeriodStart: "2026-02-01",
        billPeriodEnd: "2026-03-02",
        billDays: 30,
        providerName: "BESCOM",
        totalKwh: 600,
        dailyAvgKwh: 20,
        baselineMethod: "prior_period_daily",
        sampleCount: 1,
        explanation:
          "Unusual increase detected: daily average usage of 20 kWh/day is 100% higher than the prior period (10 kWh/day).",
      },
      created_at: "2026-03-03T00:00:00Z",
      updated_at: "2026-03-03T00:00:00Z",
    },
  ],
  pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
  openCount: 1,
  sufficiency: {
    verifiedBillCount: 2,
    periodComparisonReady: true,
    historicalBaselineReady: false,
    notes: [
      "Need at least 4 verified bills (3+ prior baselines) to run historical mean/standard-deviation anomaly checks (currently 2).",
    ],
  },
};

describe("AnomaliesWorkspace UI", () => {
  it("renders anomaly severity, deterministic evidence, and supports acknowledge action", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            anomaly: { ...SAMPLE_RESULT.anomalies[0], status: "acknowledged" },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...SAMPLE_RESULT,
            anomalies: [{ ...SAMPLE_RESULT.anomalies[0], status: "acknowledged" }],
            openCount: 0,
          }),
          { status: 200 },
        ),
      );

    render(
      <ToastProvider>
        <AnomaliesWorkspace initialResult={SAMPLE_RESULT} />
      </ToastProvider>,
    );

    expect(screen.getAllByText("High severity").length).toBeGreaterThan(0);
    expect(screen.getByText("20 kWh/day")).toBeInTheDocument();
    expect(screen.getByText("10 kWh/day")).toBeInTheDocument();
    expect(screen.getByText("+100%")).toBeInTheDocument();
    expect(
      screen.getByText(/not proof of an appliance fault/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /acknowledge/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/anomalies/${SAMPLE_RESULT.anomalies[0].id}`,
        expect.objectContaining({ method: "PATCH" }),
      );
    });
  });
});
