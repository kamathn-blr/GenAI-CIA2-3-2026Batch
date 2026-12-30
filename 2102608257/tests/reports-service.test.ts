// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  buildUserEnergyReportData,
  ReportValidationError,
} from "@/lib/reports/report-service";
import type { Database } from "@/types/database";

function createScopedSupabaseMock(store: {
  profiles: Array<Record<string, unknown>>;
  bills: Array<Record<string, unknown>>;
  anomalies: Array<Record<string, unknown>>;
  tariffs: Array<Record<string, unknown>>;
  slabs: Array<Record<string, unknown>>;
}): SupabaseClient<Database> {
  const from = (table: string) => {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];

    const builder = {
      select: () => builder,
      eq: (col: string, val: unknown) => {
        filters.push((row) => row[col] === val);
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filters.push((row) => vals.includes(row[col]));
        return builder;
      },
      gte: (col: string, val: string) => {
        filters.push((row) => String(row[col]) >= val);
        return builder;
      },
      lte: (col: string, val: string) => {
        filters.push((row) => String(row[col]) <= val);
        return builder;
      },
      order: () => builder,
      range: (start: number, end: number) => {
        const rows = getFilteredRows();
        return Promise.resolve({
          data: rows.slice(start, end + 1),
          error: null,
          count: rows.length,
        });
      },
      single: () => {
        const rows = getFilteredRows();
        return Promise.resolve({
          data: rows[0] ?? null,
          error: rows[0] ? null : { message: "Not found" },
        });
      },
      maybeSingle: () => {
        const rows = getFilteredRows();
        return Promise.resolve({
          data: rows[0] ?? null,
          error: null,
        });
      },
      then: (resolve: (value: unknown) => void) => {
        const rows = getFilteredRows();
        return Promise.resolve({
          data: rows,
          error: null,
          count: rows.length,
        }).then(resolve);
      },
    };

    function getFilteredRows() {
      const source =
        table === "profiles"
          ? store.profiles
          : table === "bills"
            ? store.bills
            : table === "anomaly_events"
              ? store.anomalies
              : table === "tariff_profiles"
                ? store.tariffs
                : table === "tariff_slabs"
                  ? store.slabs
                  : [];
      return source.filter((row) => filters.every((fn) => fn(row)));
    }

    return builder;
  };

  return { from } as unknown as SupabaseClient<Database>;
}

describe("Report service ownership, filters, and AI fallback", () => {
  const store = {
    profiles: [
      {
        id: "user-a",
        display_name: "Alice User",
        preferred_currency: "INR",
        timezone: "Asia/Kolkata",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "user-b",
        display_name: "Secret Bob",
        preferred_currency: "USD",
        timezone: "UTC",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
    ],
    bills: [
      {
        id: "bill-a1",
        user_id: "user-a",
        provider_name: "Alice Utility",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        units_consumed_kwh: 150,
        total_amount: 1200,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
      {
        id: "bill-b1",
        user_id: "user-b",
        provider_name: "Bob Secret Power",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        units_consumed_kwh: 999,
        total_amount: 5555,
        currency: "USD",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ],
    anomalies: [
      {
        id: "anom-b1",
        user_id: "user-b",
        bill_id: "bill-b1",
        metric: "daily_avg_kwh",
        observed_value: 32,
        baseline_value: 10,
        deviation_percent: 220,
        severity: "high",
        rule_id: "spike_v1",
        algorithm_version: "1.0.0",
        evidence: {
          billPeriodStart: "2026-01-01",
          billPeriodEnd: "2026-01-31",
          billDays: 31,
          providerName: "Bob Secret Power",
          totalKwh: 999,
          dailyAvgKwh: 32,
          baselineMethod: "historical_mean_and_median",
          sampleCount: 3,
          explanation: "Secret Bob anomaly",
        },
        status: "open",
        created_at: "2026-02-02T00:00:00Z",
        updated_at: "2026-02-02T00:00:00Z",
      },
    ],
    tariffs: [],
    slabs: [],
  };

  it("includes only the authenticated user's authorized records", async () => {
    const supabase = createScopedSupabaseMock(store);
    const report = await buildUserEnergyReportData(supabase, "user-a", {
      preset: "all",
    });

    expect(report.accountDisplayName).toBe("Alice User");
    expect(report.analytics.series).toHaveLength(1);
    expect(report.analytics.series[0]?.providerName).toBe("Alice Utility");
    expect(report.analytics.summary.totalKwh).toBe(150);
    expect(report.anomalies.items).toHaveLength(0);
  });

  it("rejects invalid date range and invalid section names", async () => {
    const supabase = createScopedSupabaseMock(store);
    await expect(
      buildUserEnergyReportData(supabase, "user-a", {
        preset: "custom",
        from: "2026-05-01",
        to: "2026-04-01",
      }),
    ).rejects.toBeInstanceOf(ReportValidationError);

    await expect(
      buildUserEnergyReportData(supabase, "user-a", {
        sections: "summary,unknown_section",
      }),
    ).rejects.toBeInstanceOf(ReportValidationError);
  });

  it("degrades safely when AI commentary is requested without configured AI provider", async () => {
    const supabase = createScopedSupabaseMock(store);
    const report = await buildUserEnergyReportData(
      supabase,
      "user-a",
      {
        preset: "all",
        sections: "summary,ai_commentary",
      },
      {
        aiProvider: {
          name: "groq",
          isConfigured: () => false,
          supportsVision: () => false,
        },
      },
    );

    expect(report.sections).toEqual(["summary", "ai_commentary"]);
    expect(report.aiCommentary?.status).toBe("unavailable");
    expect(report.aiCommentary?.generatedByAi).toBe(true);
    expect(report.aiCommentary?.label).toContain("AI-GENERATED COMMENTARY");
  });
});
