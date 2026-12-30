import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  FileUp,
  Plus,
  Receipt,
  Zap,
} from "lucide-react";
import {
  ConsumptionTrendChart,
  ExpenseTrendChart,
} from "@/components/analytics/consumption-charts";
import { NotificationsPanel } from "@/components/notifications/notifications-panel";
import { RecommendationsPanel } from "@/components/notifications/recommendations-panel";
import { AppShell } from "@/components/layout/app-shell";
import { LoadSampleDatasetButton } from "@/components/shared/load-sample-dataset-button";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/severity-badge";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getUserAnalyticsReport } from "@/lib/analytics/analytics-service";
import { listAnomalies } from "@/lib/analytics/anomaly-service";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { listAllUserBills } from "@/lib/billing/bill-service";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  formatCurrency,
  formatKwh,
} from "@/lib/billing/money";
import { listExtractions } from "@/lib/extraction/extraction-service";
import {
  listNotifications,
  type NotificationListResult,
} from "@/lib/notifications/notification-service";
import { listTariffProfiles } from "@/lib/tariffs/tariff-service";
import type { BillRow } from "@/types/database";

export default async function DashboardPage() {
  const { user, supabase } = await requireAuthenticatedUser("/dashboard");

  let greetingName = user.email?.split("@")[0] || "there";
  let preferredCurrency = "INR";
  let report = calculateAnalyticsReport([], { preferredCurrency });
  let rangeLabel = "All verified periods";
  let recentBills: BillRow[] = [];
  let pendingReviews = 0;
  let openAnomaliesCount = 0;
  let openAnomaliesList: Awaited<ReturnType<typeof listAnomalies>>["anomalies"] =
    [];
  let notificationsResult: NotificationListResult = {
    notifications: [],
    unreadCount: 0,
  };
  let activeTariff = null;
  let loadError: string | null = null;

  try {
    const [
      profileRes,
      allBills,
      extractionsRes,
      notificationsRes,
      tariffsRes,
    ] = await Promise.all([
      getOwnProfile(supabase, user.id).catch(() => null),
      listAllUserBills(supabase, user.id),
      listExtractions(supabase, user.id, 10).catch(() => []),
      listNotifications(supabase, user.id, { limit: 10 }).catch(() => ({
        notifications: [],
        unreadCount: 0,
      })),
      listTariffProfiles(supabase, user.id).catch(() => []),
    ]);

    if (profileRes) {
      greetingName = profileRes.display_name || greetingName;
      preferredCurrency = profileRes.preferred_currency;
    }

    const [analyticsRes, anomaliesRes] = await Promise.all([
      getUserAnalyticsReport(
        supabase,
        user.id,
        { preset: "all" },
        preferredCurrency,
        allBills,
      ),
      listAnomalies(
        supabase,
        user.id,
        {
          status: "open",
          page: 1,
          pageSize: 20,
        },
        allBills,
      ).catch(() => null),
    ]);

    report = analyticsRes.report;
    rangeLabel = analyticsRes.rangeLabel;
    recentBills = allBills.slice(0, 5);
    pendingReviews = extractionsRes.filter(
      (e) => e.status !== "confirmed",
    ).length;
    openAnomaliesCount = anomaliesRes?.openCount ?? 0;
    openAnomaliesList = anomaliesRes?.anomalies ?? [];
    notificationsResult = notificationsRes;
    activeTariff =
      tariffsRes.find((t) => t.is_default) ?? tariffsRes[0] ?? null;
  } catch {
    loadError =
      "Unable to load bills and analytics. Ensure Phase 3 and Phase 4 database migrations are applied.";
  }

  const recommendations = generateEnergyRecommendations({
    analytics: report,
    anomalies: openAnomaliesList,
    activeTariff,
  });

  const { summary, comparison, series } = report;
  const latest = summary.latestBill;

  return (
    <AppShell
      activeHref="/dashboard"
      pageTitle="Dashboard"
      pageSubtitle={`Welcome back, ${greetingName} · ${rangeLabel}`}
      userEmail={user.email ?? null}
    >
      <div className="space-y-6">
        {loadError ? <ErrorState description={loadError} /> : null}

        {pendingReviews > 0 ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-sm text-[var(--ww-text)]"
          >
            <p>
              You have{" "}
              <span className="font-semibold tabular-nums">
                {pendingReviews}
              </span>{" "}
              uploaded {pendingReviews === 1 ? "bill" : "bills"} awaiting review
              before entering verified analytics.
            </p>
            <Link
              href="/bills/upload"
              className="font-medium text-[var(--ww-accent)] hover:underline"
            >
              Review uploads
            </Link>
          </div>
        ) : null}

        <section
          aria-label="Summary metrics"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <MetricCard
            staggerIndex={0}
            label="Latest consumption"
            value={
              latest
                ? formatKwh(latest.totalKwh).replace(" kWh", "")
                : "—"
            }
            unit="kWh"
            caption={
              latest
                ? `${latest.startDate} → ${latest.endDate} (${latest.days} days)`
                : "Add a verified bill to populate"
            }
            icon={<Zap className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            staggerIndex={1}
            label="Latest bill amount"
            value={
              latest
                ? formatCurrency(latest.totalAmount, latest.currency)
                : "—"
            }
            unit={latest ? undefined : preferredCurrency}
            caption={
              latest
                ? `${latest.providerName} · ${latest.currency}`
                : "Actual billed amounts appear here"
            }
            icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            staggerIndex={2}
            label="Daily average"
            value={
              summary.weightedDailyAverageKwh !== null
                ? String(summary.weightedDailyAverageKwh)
                : "—"
            }
            unit="kWh/day"
            caption={
              comparison.hasComparison &&
              comparison.dailyKwhChangePercent !== null
                ? `${comparison.dailyKwhChangePercent > 0 ? "+" : ""}${comparison.dailyKwhChangePercent}% vs prior period`
                : "Normalized by billing period days"
            }
            icon={<Activity className="h-4 w-4" aria-hidden="true" />}
          />
          <MetricCard
            staggerIndex={3}
            label="Detected anomalies"
            value={String(openAnomaliesCount)}
            caption={
              openAnomaliesCount > 0 ? (
                "Open unusual usage alerts"
              ) : (
                "No open anomalies flagged"
              )
            }
            icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            badge={
              <Link href="/anomalies">
                <Badge variant={openAnomaliesCount > 0 ? "warning" : "neutral"}>
                  {openAnomaliesCount > 0 ? "Inspect alerts" : `${summary.verifiedBillCount} verified`}
                </Badge>
              </Link>
            }
          />
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <ConsumptionTrendChart
            series={series}
            rangeLabel={rangeLabel}
            anomalies={openAnomaliesList}
          />
          <ExpenseTrendChart
            series={series}
            currency={summary.activeCurrency}
            rangeLabel={rangeLabel}
            anomalies={openAnomaliesList}
          />
        </div>

        {recentBills.length === 0 ? (
          <EmptyState
            title="No electricity bills added yet"
            description="Add your first electricity bill manually, upload a PDF/image statement, or load a sample 4-month demo dataset to explore analytics, anomalies, forecasting, and reports right away."
            action={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <LoadSampleDatasetButton variant="secondary" />
                <Link
                  href="/bills"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] hover:bg-[var(--ww-lime-hover)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add bill manually
                </Link>
                <Link
                  href="/bills/upload"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-4 text-sm font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)]"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  Upload bill
                </Link>
              </div>
            }
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Recent bills</CardTitle>
                <CardDescription>
                  {comparison.note}
                </CardDescription>
              </div>
              <Link
                href="/bills"
                className="text-sm font-medium text-[var(--ww-accent)] hover:underline"
              >
                View all bills
              </Link>
            </CardHeader>
            <CardContent>
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Consumption</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentBills.map((bill) => {
                      const days = calculateBillingDays(
                        bill.billing_period_start,
                        bill.billing_period_end,
                      );
                      const daily = calculateDailyAverageKwh(
                        bill.units_consumed_kwh,
                        bill.billing_period_start,
                        bill.billing_period_end,
                      );
                      return (
                        <TableRow key={bill.id}>
                          <TableCell className="tabular-nums">
                            <Link
                              href={`/bills/${bill.id}`}
                              className="font-medium text-[var(--ww-accent)] hover:underline"
                            >
                              {bill.billing_period_start} →{" "}
                              {bill.billing_period_end}
                            </Link>
                            <div className="text-xs text-[var(--ww-text-muted)]">
                              {days} days
                            </div>
                          </TableCell>
                          <TableCell>{bill.provider_name}</TableCell>
                          <TableCell className="tabular-nums">
                            <div>{formatKwh(bill.units_consumed_kwh)}</div>
                            <div className="text-xs text-[var(--ww-text-muted)]">
                              {daily} kWh/day
                            </div>
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {formatCurrency(bill.total_amount, bill.currency)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={bill.verification_status} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <NotificationsPanel initialResult={notificationsResult} />
          <RecommendationsPanel
            recommendations={recommendations}
            dailyAvgKwh={summary.weightedDailyAverageKwh}
            surveyStorageScope={user.id}
          />
        </div>
      </div>
    </AppShell>
  );
}
