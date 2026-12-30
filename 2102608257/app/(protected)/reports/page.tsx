import { AppShell } from "@/components/layout/app-shell";
import { ReportsWorkspace } from "@/components/reports/reports-workspace";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  buildUserEnergyReportData,
  type EnergyReportPayload,
} from "@/lib/reports/report-service";
import { DEFAULT_REPORT_SECTIONS } from "@/lib/validation/reports";

export default async function ReportsPage() {
  const { user, supabase } = await requireAuthenticatedUser("/reports");

  const emptyAnalytics = calculateAnalyticsReport([], {
    preferredCurrency: "INR",
  });

  let initialReport: EnergyReportPayload = {
    generatedAtIso: new Date().toISOString(),
    accountDisplayName: user.email ?? "WattWise Account",
    preferredCurrency: "INR",
    timezone: "UTC",
    rangeLabel: "All verified periods",
    appliedRange: { preset: "all" },
    sections: [...DEFAULT_REPORT_SECTIONS],
    analytics: emptyAnalytics,
    anomalies: {
      items: [],
      openCount: 0,
      sufficiency: {
        verifiedBillCount: 0,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: ["Add at least 2 verified bills to compute anomaly comparisons."],
      },
    },
    forecast: {
      forecast: {
        ready: false,
        reasonCode: "INSUFFICIENT_HISTORY",
        message:
          "At least 3 verified electricity bills are required to generate a baseline forecast.",
        verifiedBillCount: 0,
        requiredBillCount: 3,
        limitations: [],
      },
      selectedTariff: null,
      availableTariffs: [],
      estimatedCost: null,
      persistedForecastId: null,
    },
    recommendations: generateEnergyRecommendations({
      analytics: emptyAnalytics,
      anomalies: [],
      activeTariff: null,
    }),
    aiCommentary: null,
  };

  let initialError: string | null = null;
  try {
    initialReport = await buildUserEnergyReportData(supabase, user.id, {
      preset: "all",
    });
  } catch {
    initialError =
      "Unable to load initial report metrics from Supabase. Ensure migrations are applied.";
  }

  return (
    <AppShell
      activeHref="/reports"
      pageTitle="Reports"
      pageSubtitle="Downloadable PDF summaries of verified bills, anomalies, estimates, and recommendations"
      userEmail={user.email ?? null}
    >
      <ReportsWorkspace
        initialReport={initialReport}
        initialError={initialError}
      />
    </AppShell>
  );
}
