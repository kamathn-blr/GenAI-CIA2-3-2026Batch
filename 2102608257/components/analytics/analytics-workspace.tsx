"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Minus,
  Receipt,
  Zap,
} from "lucide-react";
import {
  ConsumptionTrendChart,
  ExpenseTrendChart,
  type ChartAnomalyInput,
} from "@/components/analytics/consumption-charts";
import { MetricCard } from "@/components/shared/metric-card";
import {
  SkeletonHandoff,
  SkeletonHandoffSlot,
  SkeletonShimmerBlock,
} from "@/components/shared/skeleton-handoff";
import { EmptyState, ErrorState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Input, Select } from "@/components/ui/form-field";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AnalyticsServiceResponse } from "@/lib/analytics/analytics-service";
import { formatCurrency, formatKwh } from "@/lib/billing/money";
import type { AnalyticsPreset } from "@/lib/validation/analytics";

const PRESET_OPTIONS: Array<{ value: AnalyticsPreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "3m", label: "Last 3 months" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "custom", label: "Custom" },
];

export interface AnalyticsWorkspaceProps {
  initialData: AnalyticsServiceResponse;
  initialAnomalies?: readonly ChartAnomalyInput[];
  initialError?: string | null;
}

export function AnalyticsWorkspace({
  initialData,
  initialAnomalies = [],
  initialError = null,
}: AnalyticsWorkspaceProps) {
  const [data, setData] = React.useState<AnalyticsServiceResponse>(initialData);
  const [preset, setPreset] = React.useState<AnalyticsPreset>(
    initialData.appliedRange.preset,
  );
  const [from, setFrom] = React.useState(initialData.appliedRange.from ?? "");
  const [to, setTo] = React.useState(initialData.appliedRange.to ?? "");
  const [currency, setCurrency] = React.useState(
    initialData.report.summary.activeCurrency ?? "",
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError);

  const fetchAnalytics = React.useCallback(
    async (next: {
      preset: AnalyticsPreset;
      from?: string;
      to?: string;
      currency?: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("preset", next.preset);
        if (next.preset === "custom") {
          if (next.from) params.set("from", next.from);
          if (next.to) params.set("to", next.to);
        }
        if (next.currency) {
          params.set("currency", next.currency);
        }

        const res = await fetch(`/api/v1/analytics?${params.toString()}`);
        const payload = (await res.json()) as AnalyticsServiceResponse & {
          error?: { message?: string };
        };
        if (!res.ok || !payload.report) {
          setError(payload.error?.message ?? "Unable to load analytics.");
          return;
        }

        setData(payload);
        setCurrency(payload.report.summary.activeCurrency ?? "");
      } catch {
        setError("Network error while loading analytics.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const { report, rangeLabel } = data;
  const { summary, comparison, series, insights } = report;

  const activeCurrencySummary = summary.currencyTotals.find(
    (c) => c.currency === summary.activeCurrency,
  );

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range presets">
            {PRESET_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                variant={preset === opt.value ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setPreset(opt.value);
                  if (opt.value !== "custom") {
                    void fetchAnalytics({
                      preset: opt.value,
                      currency: currency || undefined,
                    });
                  }
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            {preset === "custom" ? (
              <>
                <FormField id="analytics-from" label="From">
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </FormField>
                <FormField id="analytics-to" label="To">
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </FormField>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    void fetchAnalytics({
                      preset: "custom",
                      from: from || undefined,
                      to: to || undefined,
                      currency: currency || undefined,
                    })
                  }
                >
                  Apply range
                </Button>
              </>
            ) : null}

            {summary.currencyTotals.length > 1 ? (
              <FormField id="analytics-currency" label="Expense currency">
                <Select
                  value={summary.activeCurrency ?? ""}
                  onChange={(e) => {
                    const nextCurrency = e.target.value;
                    setCurrency(nextCurrency);
                    void fetchAnalytics({
                      preset,
                      from: from || undefined,
                      to: to || undefined,
                      currency: nextCurrency,
                    });
                  }}
                >
                  {summary.currencyTotals.map((c) => (
                    <option key={c.currency} value={c.currency}>
                      {c.currency}
                    </option>
                  ))}
                </Select>
              </FormField>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {error ? (
        <ErrorState
          description={error}
          onRetry={() =>
            void fetchAnalytics({
              preset,
              from: from || undefined,
              to: to || undefined,
              currency: currency || undefined,
            })
          }
        />
      ) : null}

      <SkeletonHandoff ready={!loading} skipIfCached className="space-y-6">
        {/* Summary Metrics */}
        <section
          aria-label="Analytics summary metrics"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <SkeletonHandoffSlot
            kind="card"
            index={0}
            skeleton={<SkeletonShimmerBlock className="h-[116px] w-full rounded-xl" />}
          >
            <MetricCard
              label="Total verified usage"
              value={
                summary.verifiedBillCount > 0
                  ? formatKwh(summary.totalKwh).replace(" kWh", "")
                  : "—"
              }
              unit="kWh"
              caption={`${summary.verifiedBillCount} verified ${
                summary.verifiedBillCount === 1 ? "bill" : "bills"
              } (${summary.totalDays} days)`}
              icon={<Zap className="h-4 w-4" aria-hidden="true" />}
            />
          </SkeletonHandoffSlot>
          <SkeletonHandoffSlot
            kind="card"
            index={1}
            skeleton={<SkeletonShimmerBlock className="h-[116px] w-full rounded-xl" />}
          >
            <MetricCard
              label="Weighted daily average"
              value={
                summary.weightedDailyAverageKwh !== null
                  ? String(summary.weightedDailyAverageKwh)
                  : "—"
              }
              unit="kWh/day"
              caption="Normalized across billing period lengths"
              icon={<Activity className="h-4 w-4" aria-hidden="true" />}
            />
          </SkeletonHandoffSlot>
          <SkeletonHandoffSlot
            kind="card"
            index={2}
            skeleton={<SkeletonShimmerBlock className="h-[116px] w-full rounded-xl" />}
          >
            <MetricCard
              label={`Total billed (${summary.activeCurrency ?? "N/A"})`}
              value={
                activeCurrencySummary
                  ? formatCurrency(
                      activeCurrencySummary.totalAmount,
                      activeCurrencySummary.currency,
                    )
                  : "—"
              }
              caption={
                activeCurrencySummary
                  ? `Avg ${formatCurrency(activeCurrencySummary.averageAmount, activeCurrencySummary.currency)} across ${activeCurrencySummary.billCount} ${
                      activeCurrencySummary.billCount === 1 ? "bill" : "bills"
                    }`
                  : "Explicit currency per bill"
              }
              icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
            />
          </SkeletonHandoffSlot>
          <SkeletonHandoffSlot
            kind="card"
            index={3}
            skeleton={<SkeletonShimmerBlock className="h-[116px] w-full rounded-xl" />}
          >
            <MetricCard
              label="Period-over-period daily"
              value={
                comparison.hasComparison && comparison.dailyKwhChangePercent !== null
                  ? `${comparison.dailyKwhChangePercent > 0 ? "+" : ""}${comparison.dailyKwhChangePercent}%`
                  : comparison.hasComparison && comparison.dailyKwhDelta !== null
                    ? `${comparison.dailyKwhDelta > 0 ? "+" : ""}${comparison.dailyKwhDelta}`
                    : "—"
              }
              unit={
                comparison.hasComparison && comparison.dailyKwhChangePercent === null
                  ? "kWh/day"
                  : undefined
              }
              caption={
                comparison.hasComparison
                  ? "Latest vs prior verified period"
                  : "Needs 2+ verified bills"
              }
              icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
              badge={
                comparison.hasComparison && comparison.dailyKwhDelta !== null ? (
                  <Badge
                    variant={
                      comparison.dailyKwhDelta > 0
                        ? "warning"
                        : comparison.dailyKwhDelta < 0
                          ? "success"
                          : "neutral"
                    }
                  >
                    {comparison.dailyKwhDelta > 0 ? (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : comparison.dailyKwhDelta < 0 ? (
                      <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {comparison.dailyKwhDelta > 0
                        ? "Increase"
                        : comparison.dailyKwhDelta < 0
                          ? "Decrease"
                          : "Unchanged"}
                    </span>
                  </Badge>
                ) : undefined
              }
            />
          </SkeletonHandoffSlot>
        </section>

        {/* Charts */}
        <div className="grid gap-6 lg:grid-cols-2">
          <SkeletonHandoffSlot
            kind="image"
            index={0}
            skeleton={<SkeletonShimmerBlock className="h-[340px] w-full rounded-xl" />}
          >
            <ConsumptionTrendChart
              series={series}
              rangeLabel={rangeLabel}
              anomalies={initialAnomalies}
              loading={loading}
              error={error}
            />
          </SkeletonHandoffSlot>
          <SkeletonHandoffSlot
            kind="image"
            index={1}
            skeleton={<SkeletonShimmerBlock className="h-[340px] w-full rounded-xl" />}
          >
            <ExpenseTrendChart
              series={series}
              currency={summary.activeCurrency}
              rangeLabel={rangeLabel}
              anomalies={initialAnomalies}
              loading={loading}
              error={error}
            />
          </SkeletonHandoffSlot>
        </div>
      </SkeletonHandoff>

      {series.length === 0 ? (
        <EmptyState
          title="No verified bills in this date range"
          description="Add a manual bill or confirm an uploaded extraction so analytics can compute daily averages and comparisons."
          action={
            <Link
              href="/bills"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] hover:bg-[var(--ww-lime-hover)]"
            >
              Manage bills
            </Link>
          }
        />
      ) : (
        <>
          {/* Textual Insights */}
          <Card>
            <CardHeader>
              <CardTitle>Calculated insights</CardTitle>
              <CardDescription>
                Derived deterministically from verified bill records ({rangeLabel}).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-2 pl-5 text-sm text-[var(--ww-text-muted)]">
                {insights.map((line, i) => (
                  <li key={i} className="text-[var(--ww-text)]">
                    {line}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Reconciliation Table */}
          <Card>
            <CardHeader>
              <CardTitle>Verified period breakdown</CardTitle>
              <CardDescription>
                Every chart point reconciles directly with these verified bills.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Days</TableHead>
                      <TableHead>Total kWh</TableHead>
                      <TableHead>Daily avg</TableHead>
                      <TableHead>Actual billed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {series.map((row) => (
                      <TableRow key={row.billId}>
                        <TableCell className="tabular-nums">
                          <Link
                            href={`/bills/${row.billId}`}
                            className="font-medium text-[var(--ww-accent)] hover:underline"
                          >
                            {row.startDate} → {row.endDate}
                          </Link>
                        </TableCell>
                        <TableCell>{row.providerName}</TableCell>
                        <TableCell className="tabular-nums">{row.days}</TableCell>
                        <TableCell className="tabular-nums">
                          {formatKwh(row.totalKwh)}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {row.dailyAvgKwh} kWh/day
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatCurrency(row.totalAmount, row.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
