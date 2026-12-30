import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  formatCurrency,
  formatKwh,
  roundDecimal,
  toMinorUnits,
} from "@/lib/billing/money";
import type { BillRow } from "@/types/database";

export interface AnalyticsSeriesPoint {
  billId: string;
  label: string;
  providerName: string;
  startDate: string;
  endDate: string;
  days: number;
  totalKwh: number;
  dailyAvgKwh: number;
  totalAmount: number;
  dailyAvgAmount: number;
  currency: string;
}

export interface CurrencySummary {
  currency: string;
  billCount: number;
  totalAmount: number;
  averageAmount: number;
}

export interface PeriodComparison {
  hasComparison: boolean;
  currentPeriod: AnalyticsSeriesPoint | null;
  previousPeriod: AnalyticsSeriesPoint | null;
  kwhDelta: number | null;
  kwhChangePercent: number | null;
  dailyKwhDelta: number | null;
  dailyKwhChangePercent: number | null;
  note: string;
}

export interface AnalyticsReport {
  summary: {
    verifiedBillCount: number;
    excludedUnverifiedCount: number;
    totalKwh: number;
    totalDays: number;
    weightedDailyAverageKwh: number | null;
    latestBill: AnalyticsSeriesPoint | null;
    currencyTotals: CurrencySummary[];
    activeCurrency: string | null;
  };
  comparison: PeriodComparison;
  series: AnalyticsSeriesPoint[];
  insights: string[];
}

function formatShortPeriodLabel(startDate: string, endDate: string): string {
  return `${startDate.slice(0, 7)} (${endDate.slice(5, 10)})`;
}

function computePercentChange(current: number, previous: number): number | null {
  if (previous <= 0) {
    return null;
  }
  return roundDecimal(((current - previous) / previous) * 100, 1);
}

/**
 * Pure deterministic analytics computation over verified bill records.
 * Never sums amounts across distinct currencies and always normalizes daily kWh.
 */
export function calculateAnalyticsReport(
  bills: readonly BillRow[],
  options?: {
    preferredCurrency?: string | null;
    selectedCurrency?: string | null;
  },
): AnalyticsReport {
  const verified = bills.filter((b) => b.verification_status === "verified");
  const excludedUnverifiedCount = bills.length - verified.length;

  // Sort chronologically by period end, then start, then created_at
  const sorted = [...verified].sort((a, b) => {
    if (a.billing_period_end !== b.billing_period_end) {
      return a.billing_period_end.localeCompare(b.billing_period_end);
    }
    if (a.billing_period_start !== b.billing_period_start) {
      return a.billing_period_start.localeCompare(b.billing_period_start);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  const series: AnalyticsSeriesPoint[] = sorted.map((bill) => {
    const days = calculateBillingDays(
      bill.billing_period_start,
      bill.billing_period_end,
    );
    const dailyAvgKwh = calculateDailyAverageKwh(
      bill.units_consumed_kwh,
      bill.billing_period_start,
      bill.billing_period_end,
    );
    const dailyAvgAmount = roundDecimal(bill.total_amount / days, 2);

    return {
      billId: bill.id,
      label: formatShortPeriodLabel(
        bill.billing_period_start,
        bill.billing_period_end,
      ),
      providerName: bill.provider_name,
      startDate: bill.billing_period_start,
      endDate: bill.billing_period_end,
      days,
      totalKwh: roundDecimal(bill.units_consumed_kwh, 3),
      dailyAvgKwh,
      totalAmount: roundDecimal(bill.total_amount, 2),
      dailyAvgAmount,
      currency: bill.currency,
    };
  });

  // Aggregate kWh safely in integer milli-kWh to avoid floating-point drift
  const totalMilliKwh = series.reduce(
    (acc, item) => acc + Math.round((item.totalKwh + Number.EPSILON) * 1000),
    0,
  );
  const totalKwh = roundDecimal(totalMilliKwh / 1000, 3);
  const totalDays = series.reduce((acc, item) => acc + item.days, 0);
  const weightedDailyAverageKwh =
    totalDays > 0 ? roundDecimal(totalKwh / totalDays, 2) : null;

  // Aggregate expenses separately per explicit currency using integer minor units
  const byCurrency = new Map<string, { minorTotal: number; count: number }>();
  for (const item of series) {
    const current = byCurrency.get(item.currency) ?? {
      minorTotal: 0,
      count: 0,
    };
    current.minorTotal += toMinorUnits(item.totalAmount);
    current.count += 1;
    byCurrency.set(item.currency, current);
  }

  const currencyTotals: CurrencySummary[] = Array.from(byCurrency.entries()).map(
    ([currency, agg]) => {
      const totalAmount = roundDecimal(agg.minorTotal / 100, 2);
      return {
        currency,
        billCount: agg.count,
        totalAmount,
        averageAmount: roundDecimal(totalAmount / agg.count, 2),
      };
    },
  );

  const latestBill = series.length > 0 ? series[series.length - 1] : null;
  const previousBill = series.length > 1 ? series[series.length - 2] : null;

  const activeCurrency =
    options?.selectedCurrency &&
    currencyTotals.some((c) => c.currency === options.selectedCurrency)
      ? options.selectedCurrency
      : latestBill?.currency ?? options?.preferredCurrency ?? null;

  let comparison: PeriodComparison;
  if (!latestBill || !previousBill) {
    comparison = {
      hasComparison: false,
      currentPeriod: latestBill,
      previousPeriod: null,
      kwhDelta: null,
      kwhChangePercent: null,
      dailyKwhDelta: null,
      dailyKwhChangePercent: null,
      note:
        series.length === 0
          ? "Add and verify at least two bills to compare periods."
          : "Only one verified bill in range. Add another verified bill for period-over-period comparison.",
    };
  } else {
    const kwhDelta = roundDecimal(latestBill.totalKwh - previousBill.totalKwh, 3);
    const dailyKwhDelta = roundDecimal(
      latestBill.dailyAvgKwh - previousBill.dailyAvgKwh,
      2,
    );
    const kwhChangePercent = computePercentChange(
      latestBill.totalKwh,
      previousBill.totalKwh,
    );
    const dailyKwhChangePercent = computePercentChange(
      latestBill.dailyAvgKwh,
      previousBill.dailyAvgKwh,
    );

    const direction =
      dailyKwhDelta > 0
        ? "higher"
        : dailyKwhDelta < 0
          ? "lower"
          : "equal";

    const note =
      dailyKwhChangePercent !== null
        ? `Latest daily average (${latestBill.dailyAvgKwh} kWh/day over ${latestBill.days} days) is ${Math.abs(dailyKwhChangePercent)}% ${direction} than the prior period (${previousBill.dailyAvgKwh} kWh/day over ${previousBill.days} days).`
        : `Prior period baseline was 0 kWh/day; absolute daily change is ${dailyKwhDelta > 0 ? "+" : ""}${dailyKwhDelta} kWh/day.`;

    comparison = {
      hasComparison: true,
      currentPeriod: latestBill,
      previousPeriod: previousBill,
      kwhDelta,
      kwhChangePercent,
      dailyKwhDelta,
      dailyKwhChangePercent,
      note,
    };
  }

  const insights: string[] = [];
  if (series.length > 0) {
    insights.push(
      `Analyzed ${series.length} verified ${series.length === 1 ? "bill" : "bills"} totaling ${formatKwh(totalKwh)} across ${totalDays} billing days (${weightedDailyAverageKwh ?? 0} kWh/day overall).`,
    );

    if (comparison.hasComparison) {
      insights.push(comparison.note);
    }

    const highestDaily = series.reduce((best, cur) =>
      cur.dailyAvgKwh > best.dailyAvgKwh ? cur : best,
    );
    insights.push(
      `Highest daily usage was ${highestDaily.dailyAvgKwh} kWh/day (${highestDaily.startDate} to ${highestDaily.endDate}, ${highestDaily.providerName}).`,
    );

    if (currencyTotals.length > 1) {
      insights.push(
        `Multiple currencies detected (${currencyTotals.map((c) => `${c.currency}: ${formatCurrency(c.totalAmount, c.currency)}`).join(", ")}); totals are kept separate per currency.`,
      );
    }
  }

  if (excludedUnverifiedCount > 0) {
    insights.push(
      `${excludedUnverifiedCount} unverified ${excludedUnverifiedCount === 1 ? "bill" : "bills"} excluded from primary analytics until verified.`,
    );
  }

  return {
    summary: {
      verifiedBillCount: series.length,
      excludedUnverifiedCount,
      totalKwh,
      totalDays,
      weightedDailyAverageKwh,
      latestBill,
      currencyTotals,
      activeCurrency,
    },
    comparison,
    series,
    insights,
  };
}
