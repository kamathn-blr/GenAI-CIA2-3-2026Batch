import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateAnalyticsReport,
  type AnalyticsReport,
} from "@/lib/analytics/consumption";
import { toFiniteNumber } from "@/lib/billing/money";
import {
  analyticsQuerySchema,
  resolveDateRangeFromPreset,
  type AnalyticsQueryInput,
} from "@/lib/validation/analytics";
import type { BillRow, Database } from "@/types/database";

export interface AnalyticsServiceResponse {
  report: AnalyticsReport;
  rangeLabel: string;
  appliedRange: {
    preset: AnalyticsQueryInput["preset"];
    from?: string;
    to?: string;
  };
}

function normalizeRow(row: BillRow): BillRow {
  return {
    ...row,
    units_consumed_kwh: toFiniteNumber(row.units_consumed_kwh),
    total_amount: toFiniteNumber(row.total_amount),
    previous_meter_reading:
      row.previous_meter_reading === null
        ? null
        : toFiniteNumber(row.previous_meter_reading),
    current_meter_reading:
      row.current_meter_reading === null
        ? null
        : toFiniteNumber(row.current_meter_reading),
  };
}

/**
 * Queries user-owned bills inside the requested date range and computes deterministic analytics.
 * When `preloadedBills` is supplied, filters in memory to avoid duplicate table queries.
 */
export async function getUserAnalyticsReport(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawQuery: Partial<AnalyticsQueryInput> = {},
  preferredCurrency?: string | null,
  preloadedBills?: readonly BillRow[],
): Promise<AnalyticsServiceResponse> {
  const parsed = analyticsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new Error(
      parsed.error.issues.map((i) => i.message).join("; "),
    );
  }

  const { preset, from, to, currency } = parsed.data;
  const resolved = resolveDateRangeFromPreset(preset, from, to);

  let rows: BillRow[];
  if (preloadedBills) {
    rows = preloadedBills
      .filter((bill) => {
        if (resolved.from && bill.billing_period_end < resolved.from) {
          return false;
        }
        if (resolved.to && bill.billing_period_start > resolved.to) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const endCmp = a.billing_period_end.localeCompare(b.billing_period_end);
        if (endCmp !== 0) return endCmp;
        return a.created_at.localeCompare(b.created_at);
      });
  } else {
    let query = supabase.from("bills").select("*").eq("user_id", userId);

    if (resolved.from) {
      query = query.gte("billing_period_end", resolved.from);
    }
    if (resolved.to) {
      query = query.lte("billing_period_start", resolved.to);
    }

    const { data, error } = await query
      .order("billing_period_end", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch analytics data: ${error.message}`);
    }
    rows = data ?? [];
  }

  const normalized = rows.map(normalizeRow);
  const report = calculateAnalyticsReport(normalized, {
    preferredCurrency,
    selectedCurrency: currency,
  });

  return {
    report,
    rangeLabel: resolved.label,
    appliedRange: {
      preset,
      from: resolved.from,
      to: resolved.to,
    },
  };
}
