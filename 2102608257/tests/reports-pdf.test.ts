// @vitest-environment node
import { extractText } from "unpdf";
import { describe, expect, it } from "vitest";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import { sanitizePdfText } from "@/lib/reports/pdf-writer";
import {
  renderEnergyReportPdf,
  type EnergyReportPayload,
} from "@/lib/reports/report-service";
import type { BillRow } from "@/types/database";

function makeBill(overrides: Partial<BillRow>): BillRow {
  return {
    id: "bill-1",
    user_id: "user-1",
    provider_name: "BESCOM Power",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-31",
    units_consumed_kwh: 240,
    total_amount: 1920,
    currency: "INR",
    previous_meter_reading: 1000,
    current_meter_reading: 1240,
    due_date: "2026-02-15",
    source_type: "manual",
    verification_status: "verified",
    source_file_path: null,
    notes: null,
    created_at: "2026-02-01T00:00:00Z",
    updated_at: "2026-02-01T00:00:00Z",
    ...overrides,
  };
}

describe("PDF report rendering and formatting", () => {
  it("generates a valid readable multi-section PDF with verified data, chart, anomalies, forecast estimates, and AI labels", async () => {
    const bills = [
      makeBill({
        id: "b1",
        provider_name: "BESCOM (North)",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        units_consumed_kwh: 220,
        total_amount: 1650,
      }),
      makeBill({
        id: "b2",
        provider_name: "BESCOM (North)",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-02-28",
        units_consumed_kwh: 245,
        total_amount: 1840,
      }),
      makeBill({
        id: "b3",
        provider_name: "BESCOM (North)",
        billing_period_start: "2026-03-01",
        billing_period_end: "2026-03-31",
        units_consumed_kwh: 420,
        total_amount: 3450,
      }),
    ];

    const analytics = calculateAnalyticsReport(bills, {
      preferredCurrency: "INR",
    });

    const anomaly = {
      id: "anom-1",
      user_id: "user-1",
      bill_id: "b3",
      metric: "daily_kwh" as const,
      observed_value: 13.55,
      baseline_value: 8.1,
      deviation_percent: 67.3,
      severity: "high" as const,
      rule_id: "historical_median_spike_v1",
      algorithm_version: "1.0.0",
      evidence: {
        billPeriodStart: "2026-03-01",
        billPeriodEnd: "2026-03-31",
        billDays: 31,
        providerName: "BESCOM (North)",
        totalKwh: 420,
        dailyAvgKwh: 13.55,
        baselineMethod: "historical_mean_and_median" as const,
        sampleCount: 2,
        explanation: "Daily usage rose 67.3% above prior baseline.",
      },
      status: "open" as const,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:00:00Z",
    };

    const payload: EnergyReportPayload = {
      generatedAtIso: "2026-04-05T10:15:00Z",
      accountDisplayName: "Asha Rao",
      preferredCurrency: "INR",
      timezone: "Asia/Kolkata",
      rangeLabel: "All verified periods",
      appliedRange: { preset: "all" },
      sections: [
        "summary",
        "charts",
        "bills",
        "anomalies",
        "forecast",
        "recommendations",
        "ai_commentary",
      ],
      analytics,
      anomalies: {
        items: [anomaly],
        openCount: 1,
        sufficiency: {
          verifiedBillCount: 3,
          periodComparisonReady: true,
          historicalBaselineReady: true,
          notes: ["Baseline built from 2 prior verified bills."],
        },
      },
      forecast: {
        forecast: {
          ready: true,
          isEstimate: true,
          targetPeriodStart: "2026-04-01",
          targetPeriodEnd: "2026-04-30",
          targetDays: 30,
          predictedDailyKwh: 10.2,
          predictedKwh: 306,
          lowerBoundKwh: 265,
          upperBoundKwh: 347,
          method: "weighted_daily_moving_average_v1",
          algorithmVersion: "1.0.0",
          inputWindowStart: "2026-01-01",
          inputWindowEnd: "2026-03-31",
          dataPointsUsed: 3,
          limitations: ["This projection is an estimate, not a guaranteed future bill."],
        },
        selectedTariff: null,
        availableTariffs: [],
        estimatedCost: null,
        persistedForecastId: null,
      },
      recommendations: generateEnergyRecommendations({
        analytics,
        anomalies: [anomaly],
        activeTariff: null,
      }),
      aiCommentary: {
        requested: true,
        generatedByAi: true,
        label: "AI-GENERATED COMMENTARY (INFORMATIONAL ONLY)",
        status: "included",
        summary: "Your March 2026 daily usage increased noticeably compared to Jan-Feb 2026.",
        caveats: ["AI commentary is informational only."],
        model: "llama-3.3-70b-versatile",
      },
    };

    const pdfBytes = renderEnergyReportPdf(payload);
    const header = Buffer.from(pdfBytes.slice(0, 8)).toString("latin1");
    expect(header.startsWith("%PDF-1.4")).toBe(true);

    const parsed = await extractText(new Uint8Array(pdfBytes), {
      mergePages: true,
    });
    const text = typeof parsed.text === "string" ? parsed.text : "";

    expect(text).toContain("WattWise Electricity Analysis Report");
    expect(text).toContain("Asha Rao");
    expect(text).toContain("BESCOM (North)");
    expect(text).toContain("885 kWh");
    expect(text).toContain("[HIGH] open");
    expect(text).toContain("historical_median_spike_v1");
    expect(text).toContain("[ESTIMATE]");
    expect(text).toContain("306 kWh");
    expect(text).toContain("[AI-GENERATED COMMENTARY]");
    expect(text).toContain("Informational Overview");
    expect(text).toContain("Page 1 of");
  });

  it("handles empty data and insufficient forecast history honestly", async () => {
    const emptyAnalytics = calculateAnalyticsReport([], {
      preferredCurrency: "INR",
    });

    const payload: EnergyReportPayload = {
      generatedAtIso: "2026-04-05T10:15:00Z",
      accountDisplayName: "Empty User",
      preferredCurrency: "INR",
      timezone: "UTC",
      rangeLabel: "Last 3 months",
      appliedRange: { preset: "3m", from: "2026-01-05", to: "2026-04-05" },
      sections: ["summary", "charts", "forecast"],
      analytics: emptyAnalytics,
      anomalies: {
        items: [],
        openCount: 0,
        sufficiency: {
          verifiedBillCount: 0,
          periodComparisonReady: false,
          historicalBaselineReady: false,
          notes: ["Need at least 2 verified bills."],
        },
      },
      forecast: {
        forecast: {
          ready: false,
          reasonCode: "INSUFFICIENT_HISTORY",
          message: "At least 3 verified electricity bills are required.",
          verifiedBillCount: 0,
          requiredBillCount: 3,
          limitations: ["Add more bills to unlock estimates."],
        },
        selectedTariff: null,
        availableTariffs: [],
        estimatedCost: null,
        persistedForecastId: null,
      },
      recommendations: [],
      aiCommentary: null,
    };

    const pdfBytes = renderEnergyReportPdf(payload);
    const parsed = await extractText(new Uint8Array(pdfBytes), {
      mergePages: true,
    });
    const text = typeof parsed.text === "string" ? parsed.text : "";

    expect(text).toContain("No verified bills available for charting");
    expect(text).toContain("Insufficient verified history for forecasting");
  });

  it("sanitizes Unicode symbols safely for Type1 Helvetica PDF output", () => {
    expect(sanitizePdfText("₹1,250.50 • 2026-01 → 2026-02 ±10%")).toBe(
      "INR 1,250.50 * 2026-01 -> 2026-02 +/-10%",
    );
  });
});
