import type { ParsedAnomalyEvent } from "@/lib/analytics/anomaly-service";
import type { AnalyticsReport } from "@/lib/analytics/consumption";
import { formatCurrency, roundDecimal } from "@/lib/billing/money";
import { calculateTariffCost } from "@/lib/tariffs/tariff-calculator";
import type { TariffProfileWithSlabs } from "@/lib/tariffs/tariff-service";

export interface EnergyRecommendation {
  id: string;
  category: "data_informed" | "survey_tailored" | "general";
  title: string;
  description: string;
  basis: string;
  savingsEstimate: {
    estimatedSavingsAmount: number;
    currency: string;
    estimatedKwhSaved: number;
    assumptions: string;
  } | null;
}

/**
 * Generates grounded data-informed and general energy recommendations.
 * Never makes unsupported appliance-level measurement claims and only computes
 * savings estimates when both verified baseline data and a user tariff exist.
 */
export function generateEnergyRecommendations(input: {
  analytics: AnalyticsReport;
  anomalies: readonly ParsedAnomalyEvent[];
  activeTariff?: TariffProfileWithSlabs | null;
}): EnergyRecommendation[] {
  const { analytics, anomalies, activeTariff } = input;
  const recommendations: EnergyRecommendation[] = [];

  const openAnomalies = anomalies.filter((a) => a.status === "open");
  const topAnomaly = openAnomalies[0];

  if (topAnomaly) {
    const dailyExcessKwh = Math.max(
      0,
      roundDecimal(topAnomaly.observed_value - topAnomaly.baseline_value, 3),
    );
    const thirtyDayExcessKwh = roundDecimal(dailyExcessKwh * 30, 3);

    let savingsEstimate: EnergyRecommendation["savingsEstimate"] = null;
    if (
      activeTariff &&
      activeTariff.slabs.length > 0 &&
      thirtyDayExcessKwh > 0
    ) {
      const costAtObserved = calculateTariffCost(
        activeTariff,
        roundDecimal(topAnomaly.observed_value * 30, 3),
      );
      const costAtBaseline = calculateTariffCost(
        activeTariff,
        roundDecimal(topAnomaly.baseline_value * 30, 3),
      );
      const diff = roundDecimal(
        Math.max(0, costAtObserved.estimatedTotal - costAtBaseline.estimatedTotal),
        2,
      );
      if (diff > 0) {
        savingsEstimate = {
          estimatedSavingsAmount: diff,
          currency: activeTariff.currency,
          estimatedKwhSaved: thirtyDayExcessKwh,
          assumptions: `Assumes daily usage returns from ${topAnomaly.observed_value} kWh/day to your baseline ${topAnomaly.baseline_value} kWh/day over 30 days under tariff "${activeTariff.name}" (${formatCurrency(diff, activeTariff.currency)}).`,
        };
      }
    }

    recommendations.push({
      id: `rec-anomaly-${topAnomaly.id}`,
      category: "data_informed",
      title: `Review unusual increase in ${topAnomaly.evidence.providerName} (${topAnomaly.evidence.billPeriodStart} → ${topAnomaly.evidence.billPeriodEnd})`,
      description:
        "Whole-home daily usage rose noticeably compared to your prior baseline. Verify the meter reading on the bill and check whether seasonal weather, extended occupancy, or longer runtime of existing household equipment coincided with this period.",
      basis: `Based on ${topAnomaly.rule_id} (${topAnomaly.observed_value} vs ${topAnomaly.baseline_value} kWh/day, +${topAnomaly.deviation_percent}%).`,
      savingsEstimate,
    });
  }

  if (
    analytics.comparison.hasComparison &&
    analytics.comparison.dailyKwhChangePercent !== null &&
    analytics.comparison.dailyKwhChangePercent >= 10 &&
    !topAnomaly
  ) {
    recommendations.push({
      id: "rec-rising-trend",
      category: "data_informed",
      title: "Track your recent upward daily consumption trend",
      description:
        "Your latest verified billing period used more energy per day than the preceding period. Comparing upcoming meter readings mid-cycle can help confirm whether usage stays elevated.",
      basis: analytics.comparison.note,
      savingsEstimate: null,
    });
  }

  if (analytics.summary.verifiedBillCount < 3) {
    recommendations.push({
      id: "rec-more-history",
      category: "general",
      title: "Add at least 3 verified bills to strengthen baselines",
      description:
        "Historical anomaly baselines and consumption forecasts require 3 or more verified billing periods. Adding past statements improves trend comparisons without guessing.",
      basis: `Currently ${analytics.summary.verifiedBillCount} verified ${
        analytics.summary.verifiedBillCount === 1 ? "bill" : "bills"
      } recorded.`,
      savingsEstimate: null,
    });
  }

  if (!activeTariff) {
    recommendations.push({
      id: "rec-configure-tariff",
      category: "general",
      title: "Configure a tariff profile for cost-aware estimates",
      description:
        "WattWise never assumes an official utility tariff. Adding your slab rates and fixed charges enables estimated savings calculations alongside kWh metrics.",
      basis: "No user-configured tariff profile selected yet.",
      savingsEstimate: null,
    });
  }

  // General non-appliance-measurement practices
  recommendations.push({
    id: "rec-general-standby-and-meter",
    category: "general",
    title: "Monitor standby loads and periodic meter readings",
    description:
      "Without dedicated circuit or appliance sensors, bills only measure total household energy. Logging periodic meter snapshots and switching off unused standby electronics can help identify when whole-home baseline usage shifts.",
    basis: "General whole-household energy tracking guidance.",
    savingsEstimate: null,
  });

  recommendations.push({
    id: "rec-general-cooling-heating",
    category: "general",
    title: "Align climate-control schedules with occupancy",
    description:
      "Raising cooling setpoints slightly or using timers when rooms are unoccupied is a common way households moderate seasonal kWh spikes.",
    basis: "General household energy conservation guidance.",
    savingsEstimate: null,
  });

  return recommendations;
}
