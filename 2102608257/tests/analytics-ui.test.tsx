import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import type { BillRow } from "@/types/database";

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 600, height: 240 }}>{children}</div>
    ),
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_BILLS: BillRow[] = [
  {
    id: "b1",
    user_id: "user-1",
    provider_name: "BESCOM",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-30",
    units_consumed_kwh: 300,
    total_amount: 2100,
    currency: "INR",
    previous_meter_reading: null,
    current_meter_reading: null,
    due_date: null,
    source_type: "manual",
    verification_status: "verified",
    source_file_path: null,
    notes: null,
    created_at: "2026-01-31T00:00:00Z",
    updated_at: "2026-01-31T00:00:00Z",
  },
  {
    id: "b2",
    user_id: "user-1",
    provider_name: "BESCOM",
    billing_period_start: "2026-02-01",
    billing_period_end: "2026-03-02",
    units_consumed_kwh: 360,
    total_amount: 2520,
    currency: "INR",
    previous_meter_reading: null,
    current_meter_reading: null,
    due_date: null,
    source_type: "upload",
    verification_status: "verified",
    source_file_path: "user-1/bills/feb.pdf",
    notes: null,
    created_at: "2026-03-03T00:00:00Z",
    updated_at: "2026-03-03T00:00:00Z",
  },
];

describe("AnalyticsWorkspace UI", () => {
  it("renders reconciled summary cards, charts, insights, and fetches on preset selection", async () => {
    const initialReport = calculateAnalyticsReport(SAMPLE_BILLS, {
      preferredCurrency: "INR",
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          report: initialReport,
          rangeLabel: "Last 3 months",
          appliedRange: { preset: "3m" },
        }),
        { status: 200 },
      ),
    );

    render(
      <AnalyticsWorkspace
        initialData={{
          report: initialReport,
          rangeLabel: "All verified periods",
          appliedRange: { preset: "all" },
        }}
      />,
    );

    expect(screen.getByText("660")).toBeInTheDocument();
    expect(screen.getByText("11")).toBeInTheDocument();
    expect(screen.getByText("Verified period breakdown")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("10 kWh/day")).toBeInTheDocument();
    expect(within(table).getByText("12 kWh/day")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Total kWh" }));
    expect(
      screen.getAllByText(/plotted as total kWh/i).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Last 3 months" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/analytics?preset=3m&currency=INR",
      );
    });
  });

  it("highlights anomalies in distinct severity colors and supports click-to-inspect controls", () => {
    const initialReport = calculateAnalyticsReport(SAMPLE_BILLS, {
      preferredCurrency: "INR",
    });

    render(
      <AnalyticsWorkspace
        initialData={{
          report: initialReport,
          rangeLabel: "All verified periods",
          appliedRange: { preset: "all" },
        }}
        initialAnomalies={[
          {
            bill_id: "b2",
            severity: "high",
            deviation_percent: 78.4,
            evidence: {
              explanation: "Daily average spiked 78.4% above historical baseline.",
            },
          },
        ]}
      />,
    );

    const anomalyButtons = screen.getAllByTestId("anomaly-jump-button");
    expect(anomalyButtons).toHaveLength(2);
    expect(anomalyButtons[0]).toHaveTextContent("1 Anomaly flagged");

    fireEvent.click(anomalyButtons[0]);

    const inspector = screen.getByTestId("chart-period-inspector");
    expect(inspector).toHaveTextContent("High anomaly (+78.4%)");
    expect(
      within(inspector).getByRole("link", { name: "Inspect alert" }),
    ).toHaveAttribute("href", "/anomalies");

    fireEvent.click(
      within(inspector).getByRole("button", { name: "Clear pinned period" }),
    );
    expect(
      screen.queryByTestId("chart-period-inspector"),
    ).not.toBeInTheDocument();
  });
});
