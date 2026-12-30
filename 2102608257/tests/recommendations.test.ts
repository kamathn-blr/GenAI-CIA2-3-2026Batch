import { describe, expect, it } from "vitest";
import type { ParsedAnomalyEvent } from "@/lib/analytics/anomaly-service";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import type { TariffProfileWithSlabs } from "@/lib/tariffs/tariff-service";
import type { BillRow } from "@/types/database";

const SAMPLE_BILLS: BillRow[] = [
  {
    id: "b1",
    user_id: "user-1",
    provider_name: "BESCOM",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-30",
    units_consumed_kwh: 300,
    total_amount: 1700,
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
    units_consumed_kwh: 600,
    total_amount: 3900,
    currency: "INR",
    previous_meter_reading: null,
    current_meter_reading: null,
    due_date: null,
    source_type: "manual",
    verification_status: "verified",
    source_file_path: null,
    notes: null,
    created_at: "2026-03-03T00:00:00Z",
    updated_at: "2026-03-03T00:00:00Z",
  },
];

const SAMPLE_ANOMALY: ParsedAnomalyEvent = {
  id: "a1",
  user_id: "user-1",
  bill_id: "b2",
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
    explanation: "Daily average doubled.",
  },
  created_at: "2026-03-03T00:00:00Z",
  updated_at: "2026-03-03T00:00:00Z",
};

const SAMPLE_TARIFF: TariffProfileWithSlabs = {
  id: "t1",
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
      tariff_profile_id: "t1",
      min_kwh: 0,
      max_kwh: 100,
      rate_per_kwh: 4,
      sort_order: 0,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "s2",
      tariff_profile_id: "t1",
      min_kwh: 100,
      max_kwh: null,
      rate_per_kwh: 6,
      sort_order: 1,
      created_at: "2026-01-01T00:00:00Z",
    },
  ],
};

describe("energy recommendations engine", () => {
  it("computes savings estimates only when tariff and baseline data exist and avoids appliance-level claims", () => {
    const analytics = calculateAnalyticsReport(SAMPLE_BILLS, {
      preferredCurrency: "INR",
    });

    const withoutTariff = generateEnergyRecommendations({
      analytics,
      anomalies: [SAMPLE_ANOMALY],
      activeTariff: null,
    });
    expect(withoutTariff[0]?.category).toBe("data_informed");
    expect(withoutTariff[0]?.savingsEstimate).toBeNull();

    const withTariff = generateEnergyRecommendations({
      analytics,
      anomalies: [SAMPLE_ANOMALY],
      activeTariff: SAMPLE_TARIFF,
    });
    expect(withTariff[0]?.savingsEstimate).not.toBeNull();
    // 600 kWh cost (100*4 + 500*6 + 100 = 3500) - 300 kWh cost (100*4 + 200*6 + 100 = 1700) = 1800 INR
    expect(withTariff[0]?.savingsEstimate?.estimatedSavingsAmount).toBe(1800);
    expect(withTariff[0]?.savingsEstimate?.currency).toBe("INR");
    expect(withTariff[0]?.savingsEstimate?.assumptions).toContain("Home LT-2");

    const allText = JSON.stringify(withTariff).toLowerCase();
    expect(allText).not.toContain("appliance fault");
    expect(allText).toContain("without dedicated circuit or appliance sensors");
  });
});
