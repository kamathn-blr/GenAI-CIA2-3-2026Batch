import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ForecastWorkspace } from "@/components/forecast/forecast-workspace";
import { TariffsWorkspace } from "@/components/tariffs/tariffs-workspace";
import { ToastProvider } from "@/components/ui/toast";
import { calculateTariffCost } from "@/lib/tariffs/tariff-calculator";
import type { TariffProfileWithSlabs } from "@/lib/tariffs/tariff-service";

afterEach(() => {
  cleanup();
});

const SAMPLE_TARIFF: TariffProfileWithSlabs = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  user_id: "user-1",
  name: "Home LT-2",
  currency: "INR",
  fixed_charge: 100,
  additional_charge_flat: 0,
  additional_charge_percent: 0,
  slab_mode: "progressive",
  effective_from: null,
  effective_to: null,
  is_default: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  slabs: [
    {
      id: "s1",
      tariff_profile_id: "550e8400-e29b-41d4-a716-446655440000",
      min_kwh: 0,
      max_kwh: 100,
      rate_per_kwh: 4,
      sort_order: 0,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "s2",
      tariff_profile_id: "550e8400-e29b-41d4-a716-446655440000",
      min_kwh: 100,
      max_kwh: null,
      rate_per_kwh: 6,
      sort_order: 1,
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
};

describe("TariffsWorkspace and ForecastWorkspace UI", () => {
  it("renders live tariff calculation preview and reacts to sample kWh changes", () => {
    render(
      <ToastProvider>
        <TariffsWorkspace preferredCurrency="INR" initialTariffs={[]} />
      </ToastProvider>,
    );

    expect(screen.getByText(/live cost estimate preview/i)).toBeInTheDocument();
    const sampleInput = screen.getByLabelText(/sample consumption/i);
    fireEvent.change(sampleInput, { target: { value: "0" } });
    // Default fixed=0, flat=0 -> ₹0.00
    expect(screen.getAllByText(/0\.00/).length).toBeGreaterThan(0);
  });

  it("renders insufficient-history state and labeled estimate state on ForecastWorkspace", () => {
    render(
      <ForecastWorkspace
        initialData={{
          forecast: {
            ready: false,
            reasonCode: "INSUFFICIENT_HISTORY",
            message: "At least 3 verified bills required.",
            verifiedBillCount: 1,
            requiredBillCount: 3,
            limitations: [],
          },
          selectedTariff: null,
          availableTariffs: [],
          estimatedCost: null,
          persistedForecastId: null,
        }}
      />,
    );

    expect(
      screen.getByText(/insufficient verified history for forecasting/i),
    ).toBeInTheDocument();

    cleanup();

    render(
      <ForecastWorkspace
        initialData={{
          forecast: {
            ready: true,
            isEstimate: true,
            targetPeriodStart: "2026-04-02",
            targetPeriodEnd: "2026-05-01",
            targetDays: 30,
            predictedDailyKwh: 10,
            predictedKwh: 300,
            lowerBoundKwh: 270,
            upperBoundKwh: 330,
            method: "weighted_daily_moving_average_v1",
            algorithmVersion: "1.0.0",
            inputWindowStart: "2026-01-01",
            inputWindowEnd: "2026-04-01",
            dataPointsUsed: 3,
            limitations: ["This projection is an estimate."],
          },
          selectedTariff: SAMPLE_TARIFF,
          availableTariffs: [SAMPLE_TARIFF],
          estimatedCost: {
            predicted: calculateTariffCost(SAMPLE_TARIFF, 300),
            lower: calculateTariffCost(SAMPLE_TARIFF, 270),
            upper: calculateTariffCost(SAMPLE_TARIFF, 330),
          },
          persistedForecastId: null,
        }}
      />,
    );

    expect(screen.getByText("300")).toBeInTheDocument();
    expect(screen.getByText(/1,700\.00/)).toBeInTheDocument();
    expect(screen.getAllByText(/estimate/i).length).toBeGreaterThan(0);
  });
});
