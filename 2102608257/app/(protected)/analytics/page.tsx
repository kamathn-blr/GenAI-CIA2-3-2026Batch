import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { AppShell } from "@/components/layout/app-shell";
import {
  getUserAnalyticsReport,
  type AnalyticsServiceResponse,
} from "@/lib/analytics/analytics-service";
import { listAnomalies } from "@/lib/analytics/anomaly-service";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";

export default async function AnalyticsPage() {
  const { user, supabase } = await requireAuthenticatedUser("/analytics");

  let preferredCurrency = "INR";
  let initialData: AnalyticsServiceResponse = {
    report: calculateAnalyticsReport([], { preferredCurrency }),
    rangeLabel: "All verified periods",
    appliedRange: { preset: "all" },
  };
  let initialError: string | null = null;

  const profileRes = await getOwnProfile(supabase, user.id).catch(() => null);
  if (profileRes?.preferred_currency) {
    preferredCurrency = profileRes.preferred_currency;
  }

  const [analyticsRes, anomaliesRes] = await Promise.all([
    getUserAnalyticsReport(
      supabase,
      user.id,
      { preset: "all" },
      preferredCurrency,
    ).catch(() => null),
    listAnomalies(supabase, user.id, {
      status: "open",
      page: 1,
      pageSize: 25,
    }).catch(() => null),
  ]);

  if (analyticsRes) {
    initialData =
      analyticsRes.report.summary.activeCurrency === null
        ? {
            ...analyticsRes,
            report: {
              ...analyticsRes.report,
              summary: {
                ...analyticsRes.report.summary,
                activeCurrency: preferredCurrency,
              },
            },
          }
        : analyticsRes;
  } else {
    initialError =
      "Unable to load analytics from Supabase. Ensure the bills migration is applied.";
  }

  return (
    <AppShell
      activeHref="/analytics"
      pageTitle="Analytics"
      pageSubtitle="Period comparisons, daily normalized consumption, and verified expense trends"
      userEmail={user.email ?? null}
    >
      <AnalyticsWorkspace
        initialData={initialData}
        initialAnomalies={anomaliesRes?.anomalies ?? []}
        initialError={initialError}
      />
    </AppShell>
  );
}
