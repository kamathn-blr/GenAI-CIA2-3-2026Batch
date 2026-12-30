import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  computeConsumptionForecast,
  FORECAST_ALGORITHM_VERSION,
  FORECAST_METHOD,
  getAndPersistUserForecast,
} from "@/lib/forecasting/forecast-service";
import type { BillRow, Database, TariffProfileRow, TariffSlabRow } from "@/types/database";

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

describe("tariffs/forecasts migration and deterministic forecasting", () => {
  it("enforces RLS on tariff_profiles, child tariff_slabs, and forecasts", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260006_tariffs_and_forecasts.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.tariff_profiles");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.tariff_slabs");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.forecasts");
    expect(sql).toContain("tp.id = tariff_profile_id AND tp.user_id = auth.uid()");
    expect(sql).toContain("REVOKE ALL ON public.tariff_profiles FROM anon");
    expect(sql).toContain("REVOKE ALL ON public.tariff_slabs FROM anon");
    expect(sql).toContain("REVOKE ALL ON public.forecasts FROM anon");
  });

  it("rejects forecasting when verified bill history is insufficient", () => {
    const twoVerifiedPlusDraft = [
      makeBill({ billing_period_start: "2026-01-01", billing_period_end: "2026-01-30" }),
      makeBill({ billing_period_start: "2026-02-01", billing_period_end: "2026-03-02" }),
      makeBill({
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        verification_status: "needs_review",
      }),
    ];

    const res = computeConsumptionForecast(twoVerifiedPlusDraft);
    expect(res.ready).toBe(false);
    if (!res.ready) {
      expect(res.reasonCode).toBe("INSUFFICIENT_HISTORY");
      expect(res.verifiedBillCount).toBe(2);
      expect(res.requiredBillCount).toBe(3);
    }
  });

  it("computes reproducible weighted moving average forecasts and handles zero usage", () => {
    const bills = [
      makeBill({
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300, // 10/day (weight 1)
      }),
      makeBill({
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 360, // 12/day (weight 2)
      }),
      makeBill({
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        units_consumed_kwh: 420, // 14/day (weight 3)
      }),
    ];
    // Weighted daily average = (10*1 + 12*2 + 14*3) / 6 = (10 + 24 + 42) / 6 = 76 / 6 = 12.667
    const res1 = computeConsumptionForecast(bills, { targetDays: 30 });
    const res2 = computeConsumptionForecast(bills, { targetDays: 30 });
    expect(res1).toEqual(res2);

    expect(res1.ready).toBe(true);
    if (res1.ready) {
      expect(res1.isEstimate).toBe(true);
      expect(res1.method).toBe(FORECAST_METHOD);
      expect(res1.algorithmVersion).toBe(FORECAST_ALGORITHM_VERSION);
      expect(res1.dataPointsUsed).toBe(3);
      expect(res1.predictedDailyKwh).toBe(12.667);
      expect(res1.predictedKwh).toBe(380.01);
      expect(res1.lowerBoundKwh).toBeLessThan(res1.predictedKwh);
      expect(res1.upperBoundKwh).toBeGreaterThan(res1.predictedKwh);
      expect(res1.limitations.some((l) => /estimate/i.test(l))).toBe(true);
    }

    // Zero-use edge case
    const zeroBills = [
      makeBill({
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 0,
      }),
      makeBill({
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 0,
      }),
      makeBill({
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        units_consumed_kwh: 0,
      }),
    ];
    const zeroRes = computeConsumptionForecast(zeroBills);
    expect(zeroRes.ready).toBe(true);
    if (zeroRes.ready) {
      expect(zeroRes.predictedKwh).toBe(0);
      expect(
        zeroRes.limitations.some((l) => /0 kWh/i.test(l)),
      ).toBe(true);
    }
  });

  it("persists forecast metadata and calculates separate cost estimate from selected tariff", async () => {
    const bills = [
      makeBill({
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300,
      }),
      makeBill({
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 300,
      }),
      makeBill({
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        units_consumed_kwh: 300,
      }),
    ];

    const tariffProfile: TariffProfileRow = {
      id: "tariff-1",
      user_id: "user-1",
      name: "BESCOM LT-2",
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
    };

    const tariffSlabs: TariffSlabRow[] = [
      {
        id: "s1",
        tariff_profile_id: "tariff-1",
        min_kwh: 0,
        max_kwh: 100,
        rate_per_kwh: 4,
        sort_order: 0,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "s2",
        tariff_profile_id: "tariff-1",
        min_kwh: 100,
        max_kwh: null,
        rate_per_kwh: 6,
        sort_order: 1,
        created_at: "2026-01-01T00:00:00Z",
      },
    ];

    const persistedRows: unknown[] = [];
    const mockSupabase = {
      from(table: string) {
        if (table === "bills") {
          return {
            select() {
              return {
                eq() {
                  return Promise.resolve({ data: bills, error: null });
                },
              };
            },
          };
        }
        if (table === "tariff_profiles") {
          return {
            select() {
              return {
                eq() {
                  return {
                    order() {
                      return {
                        order() {
                          return Promise.resolve({
                            data: [tariffProfile],
                            error: null,
                          });
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        }
        if (table === "tariff_slabs") {
          return {
            select() {
              return {
                in() {
                  return {
                    order() {
                      return Promise.resolve({
                        data: tariffSlabs,
                        error: null,
                      });
                    },
                  };
                },
              };
            },
          };
        }
        if (table === "forecasts") {
          return {
            insert(payload: unknown) {
              persistedRows.push(payload);
              return {
                select() {
                  return {
                    single() {
                      return Promise.resolve({
                        data: { id: "forecast-1" },
                        error: null,
                      });
                    },
                  };
                },
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const result = await getAndPersistUserForecast({
      supabase: mockSupabase,
      userId: "user-1",
      targetDays: 30,
      persist: true,
    });

    expect(result.persistedForecastId).toBe("forecast-1");
    expect(persistedRows).toHaveLength(1);
    expect(result.forecast.ready).toBe(true);
    // 300 kWh: 100*4 + 200*6 + 100 fixed = 1700 INR
    expect(result.estimatedCost?.predicted.estimatedTotal).toBe(1700);
    expect(result.estimatedCost?.predicted.currency).toBe("INR");
  });
});
