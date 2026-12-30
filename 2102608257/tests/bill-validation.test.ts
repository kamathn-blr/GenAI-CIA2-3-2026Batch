import { describe, expect, it } from "vitest";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  formatCurrency,
  formatKwh,
  roundDecimal,
  toMinorUnits,
} from "@/lib/billing/money";
import {
  billInputSchema,
  billListQuerySchema,
  billUpdateSchema,
  uuidSchema,
} from "@/lib/validation/bills";

describe("bill money and period helpers", () => {
  it("rounds decimals and converts to minor units safely", () => {
    expect(roundDecimal(10.005, 2)).toBe(10.01);
    expect(roundDecimal(123.4567, 3)).toBe(123.457);
    expect(toMinorUnits(2450.55)).toBe(245055);
  });

  it("calculates inclusive billing days and daily kWh average", () => {
    expect(calculateBillingDays("2026-01-01", "2026-01-01")).toBe(1);
    expect(calculateBillingDays("2026-01-01", "2026-01-30")).toBe(30);
    expect(calculateDailyAverageKwh(300, "2026-01-01", "2026-01-30")).toBe(10);
  });

  it("formats currency and kWh cleanly", () => {
    expect(formatCurrency(1234.5, "INR")).toContain("1,234.50");
    expect(formatKwh(320.25)).toBe("320.25 kWh");
  });
});

describe("bill validation schemas", () => {
  const validPayload = {
    provider_name: "BESCOM",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-31",
    units_consumed_kwh: "310.5",
    total_amount: "2450.75",
    currency: "inr",
    previous_meter_reading: "1000",
    current_meter_reading: "1310.5",
    due_date: "2026-02-10",
    notes: "January cycle",
  };

  it("parses and normalizes a valid bill input", () => {
    const res = billInputSchema.safeParse(validPayload);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.currency).toBe("INR");
      expect(res.data.units_consumed_kwh).toBe(310.5);
      expect(res.data.total_amount).toBe(2450.75);
      expect(res.data.previous_meter_reading).toBe(1000);
      expect(res.data.current_meter_reading).toBe(1310.5);
    }
  });

  it("rejects negative consumption or amount", () => {
    expect(
      billInputSchema.safeParse({ ...validPayload, units_consumed_kwh: -1 })
        .success,
    ).toBe(false);
    expect(
      billInputSchema.safeParse({ ...validPayload, total_amount: -0.01 })
        .success,
    ).toBe(false);
  });

  it("rejects end date preceding start date and invalid calendar dates", () => {
    expect(
      billInputSchema.safeParse({
        ...validPayload,
        billing_period_start: "2026-02-15",
        billing_period_end: "2026-02-01",
      }).success,
    ).toBe(false);

    expect(
      billInputSchema.safeParse({
        ...validPayload,
        billing_period_end: "2026-02-30",
      }).success,
    ).toBe(false);
  });

  it("rejects current meter reading lower than previous reading", () => {
    expect(
      billInputSchema.safeParse({
        ...validPayload,
        previous_meter_reading: 1500,
        current_meter_reading: 1400,
      }).success,
    ).toBe(false);
  });

  it("validates partial updates, query pagination, and UUIDs", () => {
    expect(billUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      billUpdateSchema.safeParse({ notes: "Updated" }).success,
    ).toBe(true);

    const query = billListQuerySchema.parse({ page: "2", pageSize: "10" });
    expect(query.page).toBe(2);
    expect(query.pageSize).toBe(10);
    expect(query.status).toBe("all");

    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(
      uuidSchema.safeParse("550e8400-e29b-41d4-a716-446655440000").success,
    ).toBe(true);
  });
});
