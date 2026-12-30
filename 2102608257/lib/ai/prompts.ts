import type { AnalyticsReport } from "@/lib/analytics/consumption";
import type { ParsedAnomalyEvent } from "@/lib/analytics/anomaly-service";

export interface AuthorizedAssistantContext {
  displayCurrencyPreference: string;
  timezone: string;
  verifiedSummary: {
    verifiedBillCount: number;
    excludedUnverifiedCount: number;
    totalKwh: number;
    totalDays: number;
    weightedDailyAverageKwh: number | null;
    currencyTotals: Array<{
      currency: string;
      billCount: number;
      totalAmount: number;
      averageAmount: number;
    }>;
    periodComparisonNote: string;
  };
  recentVerifiedBills: Array<{
    period: string;
    days: number;
    provider: string;
    totalKwh: number;
    dailyAvgKwh: number;
    totalAmount: number;
    currency: string;
  }>;
  anomalies: Array<{
    period: string;
    provider: string;
    severity: string;
    status: string;
    observedDailyKwh: number;
    baselineDailyKwh: number;
    deviationPercent: number;
    ruleId: string;
    algorithmVersion: string;
    explanation: string;
  }>;
  anomalySufficiency: {
    verifiedBillCount: number;
    periodComparisonReady: boolean;
    historicalBaselineReady: boolean;
    notes: string[];
  };
  dataAvailabilityNotes: string[];
}

export const ASSISTANT_SYSTEM_PROMPT = `You are the WattWise Energy Analytics Assistant.
Rules you MUST follow:
1. Ground every numeric claim, date, currency, bill detail, and anomaly explanation strictly in the AUTHORIZED_USER_CONTEXT JSON provided by the system.
2. Never invent missing bills, meter readings, tariff slabs, forecasts, or causes. If requested data is missing or history is insufficient, state that clearly.
3. Never claim an anomaly proves a physical appliance fault; frame anomalies as statistical usage changes worth reviewing.
4. Keep actual billed amounts distinct from estimates, and keep currencies explicit (never mix currencies).
5. You may share general, practical household energy-saving tips when asked, clearly distinguishing general tips from the user's measured bill data.
6. Return ONLY a JSON object matching:
{
  "answer": "clear, plain, non-alarmist explanation using plain text or simple **bold** emphasis and bullet lines (- ...), no HTML",
  "caveats": ["optional short uncertainty/limitation notes"],
  "referenced_periods": ["optional YYYY-MM-DD to YYYY-MM-DD strings referenced from context"]
}`;

/**
 * Builds the minimum authorized context snapshot for the AI assistant.
 * Excludes PII (email, user IDs), raw storage paths, tokens, and unverified extraction drafts.
 */
export function buildAuthorizedAssistantContext(input: {
  preferredCurrency: string;
  timezone: string;
  analytics: AnalyticsReport;
  anomalies: readonly ParsedAnomalyEvent[];
  anomalySufficiency: {
    verifiedBillCount: number;
    periodComparisonReady: boolean;
    historicalBaselineReady: boolean;
    notes: string[];
  };
}): AuthorizedAssistantContext {
  const {
    preferredCurrency,
    timezone,
    analytics,
    anomalies,
    anomalySufficiency,
  } = input;

  const recentVerifiedBills = analytics.series.slice(-6).map((b) => ({
    period: `${b.startDate} to ${b.endDate}`,
    days: b.days,
    provider: b.providerName,
    totalKwh: b.totalKwh,
    dailyAvgKwh: b.dailyAvgKwh,
    totalAmount: b.totalAmount,
    currency: b.currency,
  }));

  const summarizedAnomalies = anomalies.slice(0, 5).map((a) => ({
    period: `${a.evidence.billPeriodStart} to ${a.evidence.billPeriodEnd}`,
    provider: a.evidence.providerName,
    severity: a.severity,
    status: a.status,
    observedDailyKwh: a.observed_value,
    baselineDailyKwh: a.baseline_value,
    deviationPercent: a.deviation_percent,
    ruleId: a.rule_id,
    algorithmVersion: a.algorithm_version,
    explanation: a.evidence.explanation,
  }));

  const dataAvailabilityNotes: string[] = [];
  if (analytics.summary.verifiedBillCount === 0) {
    dataAvailabilityNotes.push(
      "No verified electricity bills exist in this account yet.",
    );
  }
  if (analytics.summary.excludedUnverifiedCount > 0) {
    dataAvailabilityNotes.push(
      `${analytics.summary.excludedUnverifiedCount} unverified draft(s) are excluded until confirmed by the user.`,
    );
  }
  dataAvailabilityNotes.push(
    "Configured tariff profiles and deterministic forecasts are not enabled yet in this phase.",
  );

  return {
    displayCurrencyPreference: preferredCurrency,
    timezone,
    verifiedSummary: {
      verifiedBillCount: analytics.summary.verifiedBillCount,
      excludedUnverifiedCount: analytics.summary.excludedUnverifiedCount,
      totalKwh: analytics.summary.totalKwh,
      totalDays: analytics.summary.totalDays,
      weightedDailyAverageKwh: analytics.summary.weightedDailyAverageKwh,
      currencyTotals: analytics.summary.currencyTotals,
      periodComparisonNote: analytics.comparison.note,
    },
    recentVerifiedBills,
    anomalies: summarizedAnomalies,
    anomalySufficiency,
    dataAvailabilityNotes,
  };
}
