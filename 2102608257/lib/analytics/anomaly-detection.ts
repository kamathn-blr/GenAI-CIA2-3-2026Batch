import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  roundDecimal,
} from "@/lib/billing/money";
import type { AnomalySeverity, BillRow } from "@/types/database";

export const ANOMALY_ALGORITHM_VERSION = "1.0.0";
export const RULE_PERIOD_OVER_PERIOD = "period_over_period_daily_spike_v1";
export const RULE_HISTORICAL_BASELINE = "historical_mean_stddev_v1";
export const MIN_BILLS_FOR_PERIOD_COMPARISON = 2;
export const MIN_PRIOR_BILLS_FOR_HISTORICAL_BASELINE = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AnomalyEvidence {
  billPeriodStart: string;
  billPeriodEnd: string;
  billDays: number;
  providerName: string;
  totalKwh: number;
  dailyAvgKwh: number;
  baselineMethod: "prior_period_daily" | "historical_mean_and_median";
  sampleCount: number;
  baselineMean?: number;
  baselineMedian?: number;
  baselineStdDev?: number;
  zScore?: number | null;
  gapDaysFromPrior?: number | null;
  explanation: string;
}

export interface DetectedAnomalyCandidate {
  billId: string;
  metric: "daily_kwh";
  observedValue: number;
  baselineValue: number;
  deviationPercent: number;
  severity: AnomalySeverity;
  ruleId: string;
  algorithmVersion: string;
  evidence: AnomalyEvidence;
}

export interface AnomalySufficiency {
  verifiedBillCount: number;
  periodComparisonReady: boolean;
  historicalBaselineReady: boolean;
  notes: string[];
}

export interface AnomalyDetectionResult {
  algorithmVersion: string;
  findings: DetectedAnomalyCandidate[];
  sufficiency: AnomalySufficiency;
}

interface NormalizedObservation {
  billId: string;
  providerName: string;
  startDate: string;
  endDate: string;
  days: number;
  totalKwh: number;
  dailyAvgKwh: number;
  createdAt: string;
}

function daysBetweenEndAndStart(prevEnd: string, nextStart: string): number {
  const prevMs = Date.parse(`${prevEnd}T00:00:00Z`);
  const nextMs = Date.parse(`${nextStart}T00:00:00Z`);
  if (!Number.isFinite(prevMs) || !Number.isFinite(nextMs)) return 0;
  return Math.round((nextMs - prevMs) / DAY_MS) - 1;
}

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return roundDecimal((sorted[mid - 1] + sorted[mid]) / 2, 3);
}

function computeMean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return roundDecimal(sum / values.length, 3);
}

function computeSampleStdDev(values: readonly number[], mean: number): number {
  if (values.length < 2) return 0;
  const varianceSum = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  return roundDecimal(Math.sqrt(varianceSum / (values.length - 1)), 3);
}

function classifyPeriodSpikeSeverity(deviationPercent: number): AnomalySeverity | null {
  if (deviationPercent >= 75) return "high";
  if (deviationPercent >= 45) return "medium";
  if (deviationPercent >= 25) return "low";
  return null;
}

function classifyHistoricalSeverity(
  deviationPercent: number,
  zScore: number | null,
): AnomalySeverity | null {
  if (zScore !== null) {
    if (zScore >= 2.5 || (zScore >= 1.5 && deviationPercent >= 60)) {
      return "high";
    }
    if (zScore >= 2.0 || (zScore >= 1.5 && deviationPercent >= 40)) {
      return "medium";
    }
    if (zScore >= 1.5 && deviationPercent >= 20) {
      return "low";
    }
    return null;
  }

  // Zero variance in prior history: require strong percentage increase
  if (deviationPercent >= 60) return "high";
  if (deviationPercent >= 40) return "medium";
  if (deviationPercent >= 30) return "low";
  return null;
}

/**
 * Deterministic, versioned anomaly detection engine over verified electricity bills.
 * Reproducible: identical verified inputs and algorithm version always yield identical evidence.
 */
export function detectAnomalies(
  bills: readonly BillRow[],
): AnomalyDetectionResult {
  const verified = bills.filter((b) => b.verification_status === "verified");
  const sorted = [...verified].sort((a, b) => {
    if (a.billing_period_end !== b.billing_period_end) {
      return a.billing_period_end.localeCompare(b.billing_period_end);
    }
    if (a.billing_period_start !== b.billing_period_start) {
      return a.billing_period_start.localeCompare(b.billing_period_start);
    }
    return a.created_at.localeCompare(b.created_at);
  });

  const observations: NormalizedObservation[] = sorted.map((bill) => ({
    billId: bill.id,
    providerName: bill.provider_name,
    startDate: bill.billing_period_start,
    endDate: bill.billing_period_end,
    days: calculateBillingDays(
      bill.billing_period_start,
      bill.billing_period_end,
    ),
    totalKwh: roundDecimal(bill.units_consumed_kwh, 3),
    dailyAvgKwh: calculateDailyAverageKwh(
      bill.units_consumed_kwh,
      bill.billing_period_start,
      bill.billing_period_end,
    ),
    createdAt: bill.created_at,
  }));

  const notes: string[] = [];
  const periodComparisonReady =
    observations.length >= MIN_BILLS_FOR_PERIOD_COMPARISON;
  const historicalBaselineReady =
    observations.length >= MIN_PRIOR_BILLS_FOR_HISTORICAL_BASELINE + 1;

  if (!periodComparisonReady) {
    notes.push(
      `Need at least ${MIN_BILLS_FOR_PERIOD_COMPARISON} verified bills to run period-over-period comparisons (currently ${observations.length}).`,
    );
  }
  if (!historicalBaselineReady) {
    notes.push(
      `Need at least ${MIN_PRIOR_BILLS_FOR_HISTORICAL_BASELINE + 1} verified bills (3+ prior baselines) to run historical mean/standard-deviation anomaly checks (currently ${observations.length}).`,
    );
  }

  const findings: DetectedAnomalyCandidate[] = [];

  for (let i = 1; i < observations.length; i++) {
    const current = observations[i];
    const prior = observations[i - 1];
    const gapDays = daysBetweenEndAndStart(prior.endDate, current.startDate);

    // Rule 1: Period-over-period normalized daily consumption spike
    if (prior.dailyAvgKwh > 0 && current.dailyAvgKwh > prior.dailyAvgKwh) {
      const deviationPercent = roundDecimal(
        ((current.dailyAvgKwh - prior.dailyAvgKwh) / prior.dailyAvgKwh) * 100,
        2,
      );
      const severity = classifyPeriodSpikeSeverity(deviationPercent);
      if (severity) {
        const gapClause =
          gapDays > 7
            ? ` Note: there was a ${gapDays}-day gap between billing periods.`
            : "";
        findings.push({
          billId: current.billId,
          metric: "daily_kwh",
          observedValue: current.dailyAvgKwh,
          baselineValue: prior.dailyAvgKwh,
          deviationPercent,
          severity,
          ruleId: RULE_PERIOD_OVER_PERIOD,
          algorithmVersion: ANOMALY_ALGORITHM_VERSION,
          evidence: {
            billPeriodStart: current.startDate,
            billPeriodEnd: current.endDate,
            billDays: current.days,
            providerName: current.providerName,
            totalKwh: current.totalKwh,
            dailyAvgKwh: current.dailyAvgKwh,
            baselineMethod: "prior_period_daily",
            sampleCount: 1,
            gapDaysFromPrior: gapDays > 0 ? gapDays : 0,
            explanation: `Unusual increase detected: daily average usage of ${current.dailyAvgKwh} kWh/day is ${deviationPercent}% higher than the prior period (${prior.dailyAvgKwh} kWh/day).${gapClause}`,
          },
        });
      }
    }

    // Rule 2: Historical baseline & standard deviation check (requires >= 3 prior verified bills)
    if (i >= MIN_PRIOR_BILLS_FOR_HISTORICAL_BASELINE) {
      const priorWindow = observations.slice(0, i).map((o) => o.dailyAvgKwh);
      const positiveWindow = priorWindow.filter((v) => v >= 0);
      const mean = computeMean(positiveWindow);
      const median = computeMedian(positiveWindow);
      const stdDev = computeSampleStdDev(positiveWindow, mean);

      // Guard zero baseline; use median if single outlier inflated mean, or mean for z-score
      const referenceBaseline = median > 0 ? median : mean;
      if (referenceBaseline > 0 && current.dailyAvgKwh > mean) {
        const deviationPercent = roundDecimal(
          ((current.dailyAvgKwh - referenceBaseline) / referenceBaseline) * 100,
          2,
        );
        const zScore =
          stdDev > 0
            ? roundDecimal((current.dailyAvgKwh - mean) / stdDev, 2)
            : null;
        const severity = classifyHistoricalSeverity(deviationPercent, zScore);

        if (severity) {
          findings.push({
            billId: current.billId,
            metric: "daily_kwh",
            observedValue: current.dailyAvgKwh,
            baselineValue: referenceBaseline,
            deviationPercent,
            severity,
            ruleId: RULE_HISTORICAL_BASELINE,
            algorithmVersion: ANOMALY_ALGORITHM_VERSION,
            evidence: {
              billPeriodStart: current.startDate,
              billPeriodEnd: current.endDate,
              billDays: current.days,
              providerName: current.providerName,
              totalKwh: current.totalKwh,
              dailyAvgKwh: current.dailyAvgKwh,
              baselineMethod: "historical_mean_and_median",
              sampleCount: positiveWindow.length,
              baselineMean: mean,
              baselineMedian: median,
              baselineStdDev: stdDev,
              zScore,
              gapDaysFromPrior: gapDays > 0 ? gapDays : 0,
              explanation: `Unusual increase detected relative to your ${positiveWindow.length}-bill baseline: ${current.dailyAvgKwh} kWh/day exceeds historical median (${median} kWh/day) by ${deviationPercent}%${
                zScore !== null ? ` (${zScore} standard deviations above mean ${mean} kWh/day)` : ""
              }.`,
            },
          });
        }
      }
    }
  }

  return {
    algorithmVersion: ANOMALY_ALGORITHM_VERSION,
    findings,
    sufficiency: {
      verifiedBillCount: observations.length,
      periodComparisonReady,
      historicalBaselineReady,
      notes,
    },
  };
}
