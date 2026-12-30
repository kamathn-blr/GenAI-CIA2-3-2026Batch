import { AnomaliesWorkspace } from "@/components/anomalies/anomalies-workspace";
import { AppShell } from "@/components/layout/app-shell";
import { ANOMALY_ALGORITHM_VERSION } from "@/lib/analytics/anomaly-detection";
import {
  listAnomalies,
  type AnomalyListResult,
} from "@/lib/analytics/anomaly-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";

export default async function AnomaliesPage() {
  const { user, supabase } = await requireAuthenticatedUser("/anomalies");

  let initialResult: AnomalyListResult = {
    anomalies: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    openCount: 0,
    sufficiency: {
      verifiedBillCount: 0,
      periodComparisonReady: false,
      historicalBaselineReady: false,
      notes: [
        `Anomaly engine v${ANOMALY_ALGORITHM_VERSION} requires verified bills.`,
      ],
    },
  };
  let initialError: string | null = null;

  try {
    initialResult = await listAnomalies(supabase, user.id, {
      status: "all",
      severity: "all",
      page: 1,
      pageSize: 20,
    });
  } catch {
    initialError =
      "Unable to load anomaly events from Supabase. Ensure Phase 6 migrations are applied.";
  }

  return (
    <AppShell
      activeHref="/anomalies"
      pageTitle="Anomalies"
      pageSubtitle="Explainable deterministic consumption alerts and baseline evidence"
      userEmail={user.email ?? null}
    >
      <AnomaliesWorkspace
        initialResult={initialResult}
        initialError={initialError}
      />
    </AppShell>
  );
}
