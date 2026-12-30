import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  roundDecimal,
  toFiniteNumber,
} from "@/lib/billing/money";
import {
  calculateTariffCost,
  type TariffCalculationResult,
} from "@/lib/tariffs/tariff-calculator";
import {
  listTariffProfiles,
  type TariffProfileWithSlabs,
} from "@/lib/tariffs/tariff-service";
import type { BillRow, Database, Json } from "@/types/database";

export const FORECAST_METHOD = "weighted_daily_moving_average_v1";
export const FORECAST_ALGORITHM_VERSION = "1.0.0";
export const MIN_BILLS_FOR_FORECAST = 3;
export const MAX_FORECAST_HISTORY_POINTS = 6;
export const DEFAULT_FORECAST_TARGET_DAYS = 30;

export type ForecastComputation =
  | {
      ready: false;
      reasonCode: "INSUFFICIENT_HISTORY";
      message: string;
      verifiedBillCount: number;
      requiredBillCount: number;
      limitations: string[];
    }
  | {
      ready: true;
      isEstimate: true;
      targetPeriodStart: string;
      targetPeriodEnd: string;
      targetDays: number;
      predictedDailyKwh: number;
      predictedKwh: number;
      lowerBoundKwh: number;
      upperBoundKwh: number;
      method: string;
      algorithmVersion: string;
      inputWindowStart: string;
      inputWindowEnd: string;
      dataPointsUsed: number;
      limitations: string[];
    };

export interface ForecastWithCostResponse {
  forecast: ForecastComputation;
  selectedTariff: TariffProfileWithSlabs | null;
  availableTariffs: TariffProfileWithSlabs[];
  estimatedCost: {
    predicted: TariffCalculationResult;
    lower: TariffCalculationResult;
    upper: TariffCalculationResult;
  } | null;
  persistedForecastId: string | null;
}

function addDaysIso(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Deterministic, versioned consumption forecast over verified electricity bills.
 * Rejects forecasting when fewer than MIN_BILLS_FOR_FORECAST verified bills exist.
 */
export function computeConsumptionForecast(
  bills: readonly BillRow[],
  options?: {
    targetDays?: number;
    referenceDateIso?: string;
  },
): ForecastComputation {
  const targetDays = Math.min(
    90,
    Math.max(7, Math.round(options?.targetDays ?? DEFAULT_FORECAST_TARGET_DAYS)),
  );

  const verified = bills.filter((b) => b.verification_status === "verified");
  if (verified.length < MIN_BILLS_FOR_FORECAST) {
    return {
      ready: false,
      reasonCode: "INSUFFICIENT_HISTORY",
      message: `At least ${MIN_BILLS_FOR_FORECAST} verified electricity bills are required to generate a baseline forecast (currently ${verified.length}).`,
      verifiedBillCount: verified.length,
      requiredBillCount: MIN_BILLS_FOR_FORECAST,
      limitations: [
        "Forecasting declines to guess when fewer than 3 verified billing periods exist.",
        "Add or confirm more bills to unlock consumption and tariff cost estimates.",
      ],
    };
  }

  const sorted = [...verified].sort((a, b) => {
    if (a.billing_period_end !== b.billing_period_end) {
      return a.billing_period_end.localeCompare(b.billing_period_end);
    }
    if (a.billing_period_start !== b.billing_period_start) {
      return a.billing_period_start.localeCompare(b.billing_period_start);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  const windowBills = sorted.slice(-MAX_FORECAST_HISTORY_POINTS);
  const dailySeries = windowBills.map((bill) =>
    calculateDailyAverageKwh(
      bill.units_consumed_kwh,
      bill.billing_period_start,
      bill.billing_period_end,
    ),
  );

  const n = dailySeries.length;
  const totalWeight = (n * (n + 1)) / 2;
  const weightedDailySum = dailySeries.reduce(
    (acc, val, idx) => acc + val * (idx + 1),
    0,
  );
  const predictedDailyKwh = roundDecimal(weightedDailySum / totalWeight, 3);

  // Sample spread around weighted estimate
  const variance =
    dailySeries.reduce(
      (acc, val) => acc + (val - predictedDailyKwh) ** 2,
      0,
    ) / Math.max(1, n - 1);
  const stdDev = Math.sqrt(variance);
  const minMargin = predictedDailyKwh * 0.1; // Minimum ±10% uncertainty band
  const marginDaily = Math.max(minMargin, 1.28 * stdDev);

  const lowerDailyKwh = Math.max(
    0,
    roundDecimal(predictedDailyKwh - marginDaily, 3),
  );
  const upperDailyKwh = roundDecimal(predictedDailyKwh + marginDaily, 3);

  const predictedKwh = roundDecimal(predictedDailyKwh * targetDays, 3);
  const lowerBoundKwh = roundDecimal(lowerDailyKwh * targetDays, 3);
  const upperBoundKwh = roundDecimal(upperDailyKwh * targetDays, 3);

  const inputWindowStart = windowBills[0].billing_period_start;
  const inputWindowEnd = windowBills[n - 1].billing_period_end;
  const anchorDate =
    options?.referenceDateIso && options.referenceDateIso > inputWindowEnd
      ? options.referenceDateIso
      : inputWindowEnd;
  const targetPeriodStart = addDaysIso(anchorDate, 1);
  const targetPeriodEnd = addDaysIso(targetPeriodStart, targetDays - 1);

  const totalWindowDays = windowBills.reduce(
    (acc, b) =>
      acc + calculateBillingDays(b.billing_period_start, b.billing_period_end),
    0,
  );

  const limitations: string[] = [
    "This projection is an estimate, not a guaranteed future bill.",
    `Based on a linearly weighted average of your ${n} most recent verified bills (${totalWindowDays} billing days from ${inputWindowStart} to ${inputWindowEnd}).`,
  ];
  if (verified.length < 12) {
    limitations.push(
      "Seasonal weather effects are not modeled separately because fewer than 12 verified billing periods are available.",
    );
  }
  if (predictedDailyKwh === 0) {
    limitations.push(
      "Recent verified bills recorded 0 kWh usage; fixed tariff charges may still apply.",
    );
  }

  return {
    ready: true,
    isEstimate: true,
    targetPeriodStart,
    targetPeriodEnd,
    targetDays,
    predictedDailyKwh,
    predictedKwh,
    lowerBoundKwh,
    upperBoundKwh,
    method: FORECAST_METHOD,
    algorithmVersion: FORECAST_ALGORITHM_VERSION,
    inputWindowStart,
    inputWindowEnd,
    dataPointsUsed: n,
    limitations,
  };
}

function normalizeBillRow(row: BillRow): BillRow {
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

export async function getAndPersistUserForecast(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  targetDays?: number;
  tariffId?: string | null;
  persist?: boolean;
  preloadedBills?: readonly BillRow[];
  preloadedTariffs?: TariffProfileWithSlabs[];
}): Promise<ForecastWithCostResponse> {
  const [billRows, availableTariffs] = await Promise.all([
    input.preloadedBills
      ? Promise.resolve([...input.preloadedBills])
      : input.supabase
          .from("bills")
          .select("*")
          .eq("user_id", input.userId)
          .then(({ data, error }) => {
            if (error) {
              throw new Error(
                `Failed to load bills for forecasting: ${error.message}`,
              );
            }
            return data ?? [];
          }),
    input.preloadedTariffs
      ? Promise.resolve(input.preloadedTariffs)
      : listTariffProfiles(input.supabase, input.userId).catch(() => []),
  ]);

  const normalizedBills = billRows.map(normalizeBillRow);
  const forecast = computeConsumptionForecast(normalizedBills, {
    targetDays: input.targetDays,
  });

  const latestVerifiedBill = [...normalizedBills]
    .filter((b) => b.verification_status === "verified")
    .sort((a, b) => b.billing_period_end.localeCompare(a.billing_period_end))[0];

  const selectedTariff =
    (input.tariffId
      ? availableTariffs.find((t) => t.id === input.tariffId)
      : undefined) ??
    (latestVerifiedBill
      ? availableTariffs.find(
          (t) => t.is_default && t.currency === latestVerifiedBill.currency,
        ) ??
        availableTariffs.find(
          (t) => t.currency === latestVerifiedBill.currency,
        )
      : undefined) ??
    availableTariffs.find((t) => t.is_default) ??
    availableTariffs[0] ??
    null;

  if (
    forecast.ready &&
    selectedTariff &&
    latestVerifiedBill &&
    selectedTariff.currency !== latestVerifiedBill.currency
  ) {
    forecast.limitations.push(
      `Selected tariff currency (${selectedTariff.currency}) differs from your latest verified bill currency (${latestVerifiedBill.currency}); estimated costs are shown in ${selectedTariff.currency}.`,
    );
  }

  let persistedForecastId: string | null = null;
  if (forecast.ready && input.persist !== false) {
    try {
      const { data: inserted } = await input.supabase
        .from("forecasts")
        .insert({
          user_id: input.userId,
          target_period_start: forecast.targetPeriodStart,
          target_period_end: forecast.targetPeriodEnd,
          target_days: forecast.targetDays,
          predicted_kwh: forecast.predictedKwh,
          lower_bound_kwh: forecast.lowerBoundKwh,
          upper_bound_kwh: forecast.upperBoundKwh,
          method: forecast.method,
          algorithm_version: forecast.algorithmVersion,
          input_window_start: forecast.inputWindowStart,
          input_window_end: forecast.inputWindowEnd,
          data_points_used: forecast.dataPointsUsed,
          limitations: forecast.limitations as unknown as Json,
        })
        .select("id")
        .single();
      persistedForecastId = inserted?.id ?? null;
    } catch {
      persistedForecastId = null;
    }
  }

  const estimatedCost =
    forecast.ready && selectedTariff && selectedTariff.slabs.length > 0
      ? {
          predicted: calculateTariffCost(selectedTariff, forecast.predictedKwh),
          lower: calculateTariffCost(selectedTariff, forecast.lowerBoundKwh),
          upper: calculateTariffCost(selectedTariff, forecast.upperBoundKwh),
        }
      : null;

  return {
    forecast,
    selectedTariff,
    availableTariffs,
    estimatedCost,
    persistedForecastId,
  };
}
