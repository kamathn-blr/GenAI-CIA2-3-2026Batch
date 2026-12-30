import { describe, expect, it } from "vitest";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import {
  analyticsQuerySchema,
  resolveDateRangeFromPreset,
} from "@/lib/validation/analytics";
import type { BillRow } from "@/types/database";

function makeBill(overrides: Partial<BillRow>): BillRow {
  return {
    id: crypto.randomUUID(),
    user_id: "user-1",
    provider_name: "BESCOM",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-30",
    units_consumed_kwh: 300,
    total_amount: 2400,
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

describe("analytics aggregation and normalization", () => {
  it("reconciles totals and normalizes daily kWh across varying period lengths", () => {
    const bills: BillRow[] = [
      // 30 days, 300 kWh = 10 kWh/day
      makeBill({
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300,
        total_amount: 2100.25,
        currency: "INR",
      }),
      // 60 days (Jan 31..Mar 31 in 2026: 1 + 28 + 31 = 60 days), 600 kWh = 10 kWh/day
      makeBill({
        billing_period_start: "2026-01-31",
        billing_period_end: "2026-03-31",
        units_consumed_kwh: 600,
        total_amount: 4200.5,
        currency: "INR",
      }),
      // Unverified draft should be excluded from primary totals
      makeBill({
        billing_period_start: "2026-04-01",
        billing_period_end: "2026-04-30",
        units_consumed_kwh: 9999,
        total_amount: 99999,
        currency: "INR",
        verification_status: "needs_review",
      }),
    ];

    const report = calculateAnalyticsReport(bills, { preferredCurrency: "INR" });

    expect(report.summary.verifiedBillCount).toBe(2);
    expect(report.summary.excludedUnverifiedCount).toBe(1);
    expect(report.summary.totalKwh).toBe(900);
    expect(report.summary.totalDays).toBe(90);
    expect(report.summary.weightedDailyAverageKwh).toBe(10);
    expect(report.summary.currencyTotals).toEqual([
      {
        currency: "INR",
        billCount: 2,
        totalAmount: 6300.75,
        averageAmount: 3150.38,
      },
    ]);

    // Total kWh doubled (+100%), but daily normalized usage remained 0% change!
    expect(report.comparison.hasComparison).toBe(true);
    expect(report.comparison.kwhChangePercent).toBe(100);
    expect(report.comparison.dailyKwhDelta).toBe(0);
    expect(report.comparison.dailyKwhChangePercent).toBe(0);
  });

  it("keeps distinct currencies separate and guards zero-usage baselines", () => {
    const bills: BillRow[] = [
      makeBill({
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 0,
        total_amount: 150,
        currency: "INR",
      }),
      makeBill({
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-02-28",
        units_consumed_kwh: 140,
        total_amount: 45,
        currency: "USD",
      }),
    ];

    const report = calculateAnalyticsReport(bills);

    expect(report.summary.currencyTotals).toHaveLength(2);
    expect(report.summary.currencyTotals.find((c) => c.currency === "INR")?.totalAmount).toBe(150);
    expect(report.summary.currencyTotals.find((c) => c.currency === "USD")?.totalAmount).toBe(45);
    expect(report.comparison.kwhChangePercent).toBeNull();
    expect(report.comparison.dailyKwhChangePercent).toBeNull();
    expect(report.insights.some((line) => line.includes("kept separate per currency"))).toBe(true);
  });

  it("resolves date presets and validates custom ranges", () => {
    const ref = new Date("2026-06-15T10:00:00Z");
    expect(resolveDateRangeFromPreset("3m", undefined, undefined, ref)).toEqual({
      from: "2026-03-15",
      to: "2026-06-15",
      label: "Last 3 months",
    });

    expect(
      analyticsQuerySchema.safeParse({
        preset: "custom",
        from: "2026-05-01",
        to: "2026-04-01",
      }).success,
    ).toBe(false);

    expect(
      analyticsQuerySchema.safeParse({
        preset: "6m",
        currency: "usd",
      }).success,
    ).toBe(true);
  });
});
