import { describe, expect, it } from "vitest";
import {
  ANOMALY_ALGORITHM_VERSION,
  detectAnomalies,
  RULE_HISTORICAL_BASELINE,
  RULE_PERIOD_OVER_PERIOD,
} from "@/lib/analytics/anomaly-detection";
import type { BillRow } from "@/types/database";

function makeBill(overrides: Partial<BillRow>): BillRow {
  return {
    id: crypto.randomUUID(),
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
    ...overrides,
  };
}

describe("deterministic anomaly detection engine", () => {
  it("handles insufficient data honestly and excludes unverified bills", () => {
    const oneVerifiedPlusDraft = [
      makeBill({ id: "b1", units_consumed_kwh: 300 }),
      makeBill({
        id: "b2",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 900,
        verification_status: "needs_review",
      }),
    ];

    const res = detectAnomalies(oneVerifiedPlusDraft);
    expect(res.findings).toHaveLength(0);
    expect(res.sufficiency.verifiedBillCount).toBe(1);
    expect(res.sufficiency.periodComparisonReady).toBe(false);
    expect(res.sufficiency.historicalBaselineReady).toBe(false);
    expect(res.sufficiency.notes.length).toBeGreaterThanOrEqual(2);
  });

  it("normalizes across billing period lengths so longer steady bills do not false-alarm", () => {
    const steady = [
      // 30 days, 300 kWh = 10 kWh/day
      makeBill({
        id: "b1",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300,
      }),
      // 60 days, 600 kWh = 10 kWh/day
      makeBill({
        id: "b2",
        billing_period_start: "2026-01-31",
        billing_period_end: "2026-03-31",
        units_consumed_kwh: 600,
      }),
    ];

    const res = detectAnomalies(steady);
    expect(res.findings).toHaveLength(0);
    expect(res.sufficiency.periodComparisonReady).toBe(true);
    expect(res.sufficiency.historicalBaselineReady).toBe(false);
  });

  it("detects period-over-period and historical mean/stddev spikes reproducibly", () => {
    const bills = [
      makeBill({
        id: "b1",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300, // 10 kWh/day
      }),
      makeBill({
        id: "b2",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 315, // 10.5 kWh/day
      }),
      makeBill({
        id: "b3",
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        units_consumed_kwh: 285, // 9.5 kWh/day
      }),
      makeBill({
        id: "b4",
        billing_period_start: "2026-05-01",
        billing_period_end: "2026-05-30",
        units_consumed_kwh: 600, // 20 kWh/day (huge spike + >7d gap)
      }),
    ];

    const run1 = detectAnomalies(bills);
    const run2 = detectAnomalies(bills);

    expect(run1).toEqual(run2);
    expect(run1.algorithmVersion).toBe(ANOMALY_ALGORITHM_VERSION);
    expect(run1.sufficiency.historicalBaselineReady).toBe(true);

    const pop = run1.findings.find(
      (f) => f.billId === "b4" && f.ruleId === RULE_PERIOD_OVER_PERIOD,
    );
    expect(pop).toBeDefined();
    expect(pop?.severity).toBe("high");
    expect(pop?.evidence.gapDaysFromPrior).toBeGreaterThan(7);

    const hist = run1.findings.find(
      (f) => f.billId === "b4" && f.ruleId === RULE_HISTORICAL_BASELINE,
    );
    expect(hist).toBeDefined();
    expect(hist?.severity).toBe("high");
    expect(hist?.evidence.sampleCount).toBe(3);
    expect(hist?.evidence.zScore).toBeGreaterThan(2.5);
  });

  it("guards zero-consumption baselines without NaN or Infinity", () => {
    const bills = [
      makeBill({
        id: "b1",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 0,
      }),
      makeBill({
        id: "b2",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 300,
      }),
    ];

    const res = detectAnomalies(bills);
    expect(res.findings).toHaveLength(0);
  });
});
