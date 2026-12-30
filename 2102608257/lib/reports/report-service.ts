import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIProvider } from "@/lib/ai/provider";
import {
  getUserAnalyticsReport,
  type AnalyticsServiceResponse,
} from "@/lib/analytics/analytics-service";
import {
  listAnomalies,
  type ParsedAnomalyEvent,
} from "@/lib/analytics/anomaly-service";
import type { AnomalySufficiency } from "@/lib/analytics/anomaly-detection";
import {
  generateEnergyRecommendations,
  type EnergyRecommendation,
} from "@/lib/analytics/recommendations";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { listAllUserBills } from "@/lib/billing/bill-service";
import { formatCurrency, formatKwh } from "@/lib/billing/money";
import { getConfiguredAIProvider } from "@/lib/extraction/ai-fallback";
import {
  getAndPersistUserForecast,
  type ForecastWithCostResponse,
} from "@/lib/forecasting/forecast-service";
import { PdfDocumentBuilder } from "@/lib/reports/pdf-writer";
import {
  reportQuerySchema,
  type ReportQueryInput,
  type ReportSection,
} from "@/lib/validation/reports";
import type { Database } from "@/types/database";

export class ReportValidationError extends Error {
  details: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    details: Array<{ field: string; message: string }> = [],
  ) {
    super(message);
    this.name = "ReportValidationError";
    this.details = details;
  }
}

export interface AiCommentarySection {
  requested: boolean;
  generatedByAi: true;
  label: string;
  status: "included" | "unavailable" | "error";
  summary: string;
  caveats: string[];
  model?: string;
}

export interface EnergyReportPayload {
  generatedAtIso: string;
  accountDisplayName: string;
  preferredCurrency: string;
  timezone: string;
  rangeLabel: string;
  appliedRange: AnalyticsServiceResponse["appliedRange"];
  sections: ReportSection[];
  analytics: AnalyticsServiceResponse["report"];
  anomalies: {
    items: ParsedAnomalyEvent[];
    openCount: number;
    sufficiency: AnomalySufficiency;
  };
  forecast: ForecastWithCostResponse;
  recommendations: EnergyRecommendation[];
  aiCommentary: AiCommentarySection | null;
}

function formatDateStamp(isoString: string): string {
  return isoString.slice(0, 10);
}

function filterAnomaliesForRange(
  anomalies: readonly ParsedAnomalyEvent[],
  from?: string,
  to?: string,
): ParsedAnomalyEvent[] {
  if (!from && !to) {
    return [...anomalies];
  }

  return anomalies.filter((item) => {
    const start = item.evidence?.billPeriodStart;
    const end = item.evidence?.billPeriodEnd;
    if (!start || !end) return true;
    if (from && end < from) return false;
    if (to && start > to) return false;
    return true;
  });
}

async function generateAiReportCommentary(
  payload: Omit<EnergyReportPayload, "aiCommentary">,
  provider: AIProvider,
): Promise<AiCommentarySection> {
  if (!provider.isConfigured() || !provider.generateAnswer) {
    return {
      requested: true,
      generatedByAi: true,
      label: "AI-GENERATED COMMENTARY (INFORMATIONAL ONLY)",
      status: "unavailable",
      summary:
        "AI commentary was requested, but the AI provider is not configured. All deterministic analytics, anomalies, and estimates above remain complete.",
      caveats: [
        "Configure GROQ_API_KEY on the server to enable optional AI report commentary.",
      ],
    };
  }

  const minimalContext = {
    rangeLabel: payload.rangeLabel,
    summary: {
      verifiedBillCount: payload.analytics.summary.verifiedBillCount,
      totalKwh: payload.analytics.summary.totalKwh,
      totalDays: payload.analytics.summary.totalDays,
      weightedDailyAverageKwh: payload.analytics.summary.weightedDailyAverageKwh,
      currencyTotals: payload.analytics.summary.currencyTotals,
    },
    comparisonNote: payload.analytics.comparison.note,
    openAnomaliesCount: payload.anomalies.openCount,
    topAnomalies: payload.anomalies.items.slice(0, 3).map((a) => ({
      severity: a.severity,
      observedDailyKwh: a.observed_value,
      baselineDailyKwh: a.baseline_value,
      deviationPercent: a.deviation_percent,
      periodStart: a.evidence.billPeriodStart,
      periodEnd: a.evidence.billPeriodEnd,
    })),
    forecast: payload.forecast.forecast.ready
      ? {
          isEstimate: true,
          targetDays: payload.forecast.forecast.targetDays,
          predictedKwh: payload.forecast.forecast.predictedKwh,
          lowerBoundKwh: payload.forecast.forecast.lowerBoundKwh,
          upperBoundKwh: payload.forecast.forecast.upperBoundKwh,
          estimatedCostTotal:
            payload.forecast.estimatedCost?.predicted.estimatedTotal ?? null,
          estimatedCostCurrency:
            payload.forecast.estimatedCost?.predicted.currency ?? null,
        }
      : { ready: false, reason: payload.forecast.forecast.message },
  };

  try {
    const outcome = await provider.generateAnswer({
      question:
        "Write a concise 3-4 sentence plain-language summary of these verified electricity figures, clearly distinguishing forecasts as estimates and avoiding any appliance-level fault claims.",
      systemPrompt:
        "You summarize WattWise electricity report data strictly from the provided JSON. Output concise factual prose (no markdown headings), label any forecast as an estimate, and never claim specific appliance faults.",
      authorizedContextJson: JSON.stringify(minimalContext),
    });

    if (!outcome.ok) {
      return {
        requested: true,
        generatedByAi: true,
        label: "AI-GENERATED COMMENTARY (INFORMATIONAL ONLY)",
        status: "error",
        summary:
          "AI commentary could not be generated right now. Deterministic figures in this report are unaffected.",
        caveats: [outcome.message],
      };
    }

    return {
      requested: true,
      generatedByAi: true,
      label: "AI-GENERATED COMMENTARY (INFORMATIONAL ONLY)",
      status: "included",
      summary: outcome.answer,
      caveats:
        outcome.caveats.length > 0
          ? outcome.caveats
          : [
              "AI commentary is informational only and derived from your authorized summary metrics.",
            ],
      model: outcome.model,
    };
  } catch {
    return {
      requested: true,
      generatedByAi: true,
      label: "AI-GENERATED COMMENTARY (INFORMATIONAL ONLY)",
      status: "error",
      summary:
        "AI commentary could not be generated right now. Deterministic figures in this report are unaffected.",
      caveats: ["Provider request failed safely without blocking report export."],
    };
  }
}

/**
 * Loads only the authenticated user's authorized records and builds the report payload.
 */
export async function buildUserEnergyReportData(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawQuery: Record<string, unknown> = {},
  options?: {
    aiProvider?: AIProvider;
    nowIso?: string;
  },
): Promise<EnergyReportPayload> {
  const parsed = reportQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ReportValidationError(
      "Invalid report filters.",
      parsed.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })),
    );
  }

  const query: ReportQueryInput = parsed.data;
  let accountDisplayName = "WattWise Account";
  let preferredCurrency = "INR";
  let timezone = "UTC";

  const [profileRes, allBills] = await Promise.all([
    getOwnProfile(supabase, userId).catch(() => null),
    listAllUserBills(supabase, userId).catch(() => undefined),
  ]);

  if (profileRes) {
    accountDisplayName = profileRes.display_name?.trim() || "WattWise Account";
    preferredCurrency = profileRes.preferred_currency || "INR";
    timezone = profileRes.timezone || "UTC";
  }

  const [analyticsRes, anomaliesRes, forecastRes] = await Promise.all([
    getUserAnalyticsReport(
      supabase,
      userId,
      {
        preset: query.preset,
        from: query.from,
        to: query.to,
        currency: query.currency,
      },
      preferredCurrency,
      allBills,
    ),
    listAnomalies(
      supabase,
      userId,
      {
        status: "all",
        severity: "all",
        page: 1,
        pageSize: 50,
      },
      allBills,
    ).catch(() => ({
      anomalies: [] as ParsedAnomalyEvent[],
      pagination: { page: 1, pageSize: 50, total: 0, totalPages: 1 },
      openCount: 0,
      sufficiency: {
        verifiedBillCount: 0,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: ["Anomaly history unavailable."],
      } satisfies AnomalySufficiency,
    })),
    getAndPersistUserForecast({
      supabase,
      userId,
      targetDays: query.targetDays,
      tariffId: query.tariffId,
      persist: false,
      preloadedBills: allBills,
    }).catch(() => ({
      forecast: {
        ready: false as const,
        reasonCode: "INSUFFICIENT_HISTORY" as const,
        message: "Forecast could not be computed for current records.",
        verifiedBillCount: 0,
        requiredBillCount: 3,
        limitations: [],
      },
      selectedTariff: null,
      availableTariffs: [],
      estimatedCost: null,
      persistedForecastId: null,
    })),
  ]);

  const filteredAnomalies = filterAnomaliesForRange(
    anomaliesRes.anomalies,
    analyticsRes.appliedRange.from,
    analyticsRes.appliedRange.to,
  );
  const openCountInRange = filteredAnomalies.filter(
    (a) => a.status === "open",
  ).length;

  const activeTariff =
    forecastRes.selectedTariff ??
    forecastRes.availableTariffs.find((t) => t.is_default) ??
    forecastRes.availableTariffs[0] ??
    null;

  const recommendations = generateEnergyRecommendations({
    analytics: analyticsRes.report,
    anomalies: filteredAnomalies,
    activeTariff,
  });

  const basePayload: Omit<EnergyReportPayload, "aiCommentary"> = {
    generatedAtIso: options?.nowIso ?? new Date().toISOString(),
    accountDisplayName,
    preferredCurrency,
    timezone,
    rangeLabel: analyticsRes.rangeLabel,
    appliedRange: analyticsRes.appliedRange,
    sections: query.sections,
    analytics: analyticsRes.report,
    anomalies: {
      items: filteredAnomalies,
      openCount: openCountInRange,
      sufficiency: anomaliesRes.sufficiency,
    },
    forecast: forecastRes,
    recommendations,
  };

  const includesAi = query.sections.includes("ai_commentary");
  const aiCommentary = includesAi
    ? await generateAiReportCommentary(
        basePayload,
        options?.aiProvider ?? getConfiguredAIProvider(),
      )
    : null;

  return {
    ...basePayload,
    aiCommentary,
  };
}

/**
 * Renders a deterministic, readable multi-page PDF document from authorized report payload.
 */
export function renderEnergyReportPdf(payload: EnergyReportPayload): Uint8Array {
  const generatedDate = formatDateStamp(payload.generatedAtIso);
  const generatedUtc = payload.generatedAtIso.replace("T", " ").slice(0, 16);
  const pdf = new PdfDocumentBuilder(
    `WattWise Energy Report | Authorized Account Data Only | Generated ${generatedUtc} UTC`,
  );

  pdf.addHeaderBanner({
    title: "WattWise Electricity Analysis Report",
    subtitle: "Verified consumption, deterministic anomalies, estimates, and recommendations",
    metadataLines: [
      `Account: ${payload.accountDisplayName} | Period: ${payload.rangeLabel}`,
      `Generated: ${generatedUtc} UTC (${payload.timezone}) | Sections: ${payload.sections.join(", ")}`,
    ],
  });

  const sectionSet = new Set<ReportSection>(payload.sections);

  if (sectionSet.has("summary")) {
    pdf.addSectionHeading(
      "Executive Summary (Verified Bills)",
      `Scope: ${payload.rangeLabel} | Unverified uploads excluded: ${payload.analytics.summary.excludedUnverifiedCount}`,
    );

    const primaryCurrency = payload.analytics.summary.currencyTotals[0];
    const expenseValue =
      payload.analytics.summary.currencyTotals.length === 0
        ? "No billed amount"
        : payload.analytics.summary.currencyTotals
            .map((c) => formatCurrency(c.totalAmount, c.currency))
            .join(" | ");

    pdf.addKeyValueCards([
      {
        label: "Verified Bills",
        value: String(payload.analytics.summary.verifiedBillCount),
        note: `${payload.analytics.summary.totalDays} billing days covered`,
      },
      {
        label: "Total Consumption",
        value: formatKwh(payload.analytics.summary.totalKwh),
        note:
          payload.analytics.summary.weightedDailyAverageKwh !== null
            ? `${payload.analytics.summary.weightedDailyAverageKwh} kWh/day weighted avg`
            : "Insufficient days for daily average",
      },
      {
        label: "Actual Billed Total",
        value: expenseValue,
        note: primaryCurrency
          ? `${primaryCurrency.billCount} verified bills in ${primaryCurrency.currency}`
          : "Actual billed amounts only",
      },
    ]);

    pdf.addParagraph(payload.analytics.comparison.note, {
      fontSize: 9.5,
      spacingAfter: 6,
    });

    for (const insight of payload.analytics.insights) {
      pdf.addParagraph(`* ${insight}`, {
        fontSize: 8.5,
        indent: 8,
        spacingAfter: 3,
      });
    }
    pdf.advance(4);
  }

  if (sectionSet.has("charts")) {
    pdf.addSectionHeading(
      "Consumption Trend Chart",
      "Chronological verified electricity usage across billing periods",
    );

    if (payload.analytics.series.length === 0) {
      pdf.addCalloutBox({
        badge: "EMPTY DATA",
        title: "No verified bills available for charting",
        lines: [
          "No verified billing periods fall within the selected report range. Add or verify bills to render consumption charts.",
        ],
        tone: "info",
      });
    } else {
      const bars = payload.analytics.series.map((point) => ({
        label: point.startDate,
        value: point.totalKwh,
        valueLabel: `${Math.round(point.totalKwh)}`,
      }));
      pdf.addBarChart({
        title: "Verified Consumption per Billing Period",
        unitLabel: "kWh",
        bars,
        summaryText: `Chart covers ${payload.analytics.series.length} verified period(s) from ${payload.analytics.series[0].startDate} to ${payload.analytics.series[payload.analytics.series.length - 1].endDate}, totaling ${formatKwh(payload.analytics.summary.totalKwh)}.`,
      });
    }
  }

  if (sectionSet.has("bills")) {
    pdf.addSectionHeading(
      "Verified Bills Breakdown",
      "Actual utility bill records normalized with billing-period days and daily kWh",
    );

    if (payload.analytics.series.length === 0) {
      pdf.addParagraph("No verified bills found in the selected period.", {
        fontSize: 9,
        spacingAfter: 10,
      });
    } else {
      pdf.addTable(
        [
          { label: "Period", width: 132 },
          { label: "Provider", width: 118 },
          { label: "Days", width: 38 },
          { label: "kWh", width: 70 },
          { label: "kWh/day", width: 62 },
          { label: "Billed Amount", width: 91 },
        ],
        payload.analytics.series.map((b) => [
          `${b.startDate} to ${b.endDate}`,
          b.providerName,
          String(b.days),
          formatKwh(b.totalKwh),
          String(b.dailyAvgKwh),
          formatCurrency(b.totalAmount, b.currency),
        ]),
      );
    }
  }

  if (sectionSet.has("anomalies")) {
    pdf.addSectionHeading(
      "Anomaly Detection Findings",
      `Deterministic rules (${payload.anomalies.openCount} open in range; verified history count: ${payload.anomalies.sufficiency.verifiedBillCount})`,
    );

    if (payload.anomalies.items.length === 0) {
      pdf.addCalloutBox({
        badge: "ANOMALIES",
        title: "No anomaly events in selected period",
        lines:
          payload.anomalies.sufficiency.notes.length > 0
            ? payload.anomalies.sufficiency.notes
            : [
                "No deterministic threshold deviations were recorded for verified bills in this range.",
              ],
        tone: "info",
      });
    } else {
      pdf.addTable(
        [
          { label: "Severity / Status", width: 110 },
          { label: "Period", width: 126 },
          { label: "Observed vs Base", width: 128 },
          { label: "Delta", width: 55 },
          { label: "Rule ID", width: 92 },
        ],
        payload.anomalies.items.map((a) => [
          `[${a.severity.toUpperCase()}] ${a.status}`,
          `${a.evidence.billPeriodStart} to ${a.evidence.billPeriodEnd}`,
          `${a.observed_value} vs ${a.baseline_value} kWh/d`,
          `${a.deviation_percent > 0 ? "+" : ""}${a.deviation_percent}%`,
          a.rule_id,
        ]),
      );

      for (const item of payload.anomalies.items.slice(0, 5)) {
        pdf.addParagraph(
          `* [${item.severity.toUpperCase()}] ${item.evidence.providerName} (${item.evidence.billPeriodStart} to ${item.evidence.billPeriodEnd}): ${item.evidence.explanation} (Note: statistical observation only, not proof of an appliance fault.)`,
          { fontSize: 8.5, indent: 6, spacingAfter: 4 },
        );
      }
      pdf.advance(4);
    }
  }

  if (sectionSet.has("forecast")) {
    pdf.addSectionHeading(
      "Usage & Cost Forecast (Estimate)",
      "Projected values are statistical estimates separate from actual billed amounts",
    );

    const fc = payload.forecast.forecast;
    if (!fc.ready) {
      pdf.addCalloutBox({
        badge: "ESTIMATE UNAVAILABLE",
        title: "Insufficient verified history for forecasting",
        lines: [fc.message, ...fc.limitations],
        tone: "warning",
      });
    } else {
      const lines = [
        `Target Window: ${fc.targetPeriodStart} to ${fc.targetPeriodEnd} (${fc.targetDays} days)`,
        `Estimated Consumption: ${formatKwh(fc.predictedKwh)} (Range: ${formatKwh(fc.lowerBoundKwh)} to ${formatKwh(fc.upperBoundKwh)} at ${fc.predictedDailyKwh} kWh/day)`,
        `Method: ${fc.method} v${fc.algorithmVersion} | Input Window: ${fc.inputWindowStart} to ${fc.inputWindowEnd} (${fc.dataPointsUsed} verified bills)`,
      ];

      if (payload.forecast.estimatedCost && payload.forecast.selectedTariff) {
        const ec = payload.forecast.estimatedCost;
        lines.push(
          `Estimated Tariff Cost (${payload.forecast.selectedTariff.name} - ${payload.forecast.selectedTariff.slab_mode}): ${formatCurrency(ec.predicted.estimatedTotal, ec.predicted.currency)} (Range: ${formatCurrency(ec.lower.estimatedTotal, ec.lower.currency)} to ${formatCurrency(ec.upper.estimatedTotal, ec.upper.currency)})`,
        );
      } else {
        lines.push(
          "Estimated Tariff Cost: Not calculated (no user tariff profile configured; WattWise never assumes an official utility rate).",
        );
      }

      for (const limit of fc.limitations) {
        lines.push(`Limitation: ${limit}`);
      }

      pdf.addCalloutBox({
        badge: "ESTIMATE",
        title: "Consumption & Tariff Cost Forecast (Not an Actual Bill)",
        lines,
        tone: "estimate",
      });
    }
  }

  if (sectionSet.has("recommendations")) {
    pdf.addSectionHeading(
      "Energy Recommendations",
      "Whole-home data-informed actions and general tips (no appliance-level measurement claims)",
    );

    for (const rec of payload.recommendations) {
      const lines = [rec.description, `Basis: ${rec.basis}`];
      if (rec.savingsEstimate) {
        lines.push(
          `[ESTIMATE] Potential 30-day savings: ${formatCurrency(rec.savingsEstimate.estimatedSavingsAmount, rec.savingsEstimate.currency)} (~${formatKwh(rec.savingsEstimate.estimatedKwhSaved)}). ${rec.savingsEstimate.assumptions}`,
        );
      }
      pdf.addCalloutBox({
        badge: rec.savingsEstimate ? "RECOMMENDATION + ESTIMATE" : "RECOMMENDATION",
        title: rec.title,
        lines,
        tone: rec.savingsEstimate ? "estimate" : "info",
      });
    }
  }

  if (sectionSet.has("ai_commentary") && payload.aiCommentary) {
    pdf.addSectionHeading(
      "AI-Generated Summary Commentary",
      "Informational narrative generated from authorized aggregate metrics; verify against deterministic figures",
    );

    pdf.addCalloutBox({
      badge: "AI-GENERATED COMMENTARY",
      title: payload.aiCommentary.model
        ? `Informational Overview (Model: ${payload.aiCommentary.model})`
        : "Informational Overview (Non-Authoritative)",
      lines: [
        payload.aiCommentary.summary,
        ...payload.aiCommentary.caveats.map((c) => `Caveat: ${c}`),
      ],
      tone: payload.aiCommentary.status === "included" ? "ai" : "warning",
    });
  }

  // Ensure exact generated date is clean and traceable
  if (!generatedDate) {
    throw new Error("Invalid report generation timestamp");
  }

  return pdf.build();
}

export async function generateUserPdfReport(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawQuery: Record<string, unknown> = {},
  options?: {
    aiProvider?: AIProvider;
    nowIso?: string;
  },
): Promise<{
  pdfBytes: Uint8Array;
  filename: string;
  payload: EnergyReportPayload;
}> {
  const payload = await buildUserEnergyReportData(
    supabase,
    userId,
    rawQuery,
    options,
  );
  const pdfBytes = renderEnergyReportPdf(payload);
  const dateStamp = formatDateStamp(payload.generatedAtIso);
  const presetSlug = payload.appliedRange.preset;
  const filename = `wattwise-energy-report-${presetSlug}-${dateStamp}.pdf`;

  return {
    pdfBytes,
    filename,
    payload,
  };
}
