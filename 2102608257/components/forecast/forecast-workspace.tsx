"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, Info, SlidersHorizontal, TrendingUp } from "lucide-react";
import { MetricCard } from "@/components/shared/metric-card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Select } from "@/components/ui/form-field";
import { formatCurrency, formatKwh } from "@/lib/billing/money";
import type { ForecastWithCostResponse } from "@/lib/forecasting/forecast-service";

export interface ForecastWorkspaceProps {
  initialData: ForecastWithCostResponse;
  initialError?: string | null;
}

export function ForecastWorkspace({
  initialData,
  initialError = null,
}: ForecastWorkspaceProps) {
  const [data, setData] = React.useState<ForecastWithCostResponse>(initialData);
  const [targetDays, setTargetDays] = React.useState("30");
  const [tariffId, setTariffId] = React.useState(
    initialData.selectedTariff?.id ?? "",
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError);

  const fetchForecast = React.useCallback(
    async (nextDays: string, nextTariffId: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("targetDays", nextDays);
        if (nextTariffId) params.set("tariffId", nextTariffId);

        const res = await fetch(`/api/v1/forecast?${params.toString()}`);
        const payload = (await res.json()) as ForecastWithCostResponse & {
          error?: { message?: string };
        };

        if (!res.ok || !payload.forecast) {
          setError(payload.error?.message ?? "Unable to load forecast.");
          return;
        }
        setData(payload);
      } catch {
        setError("Network error while computing forecast.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const { forecast, selectedTariff, availableTariffs, estimatedCost } = data;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <FormField id="forecast-horizon" label="Target forecast window">
            <Select
              value={targetDays}
              onChange={(e) => {
                const next = e.target.value;
                setTargetDays(next);
                void fetchForecast(next, tariffId);
              }}
            >
              <option value="14">Next 14 days</option>
              <option value="30">Next 30 days</option>
              <option value="60">Next 60 days</option>
              <option value="90">Next 90 days</option>
            </Select>
          </FormField>

          <FormField
            id="forecast-tariff"
            label="Tariff profile for cost estimate"
            hint="Cost estimates use your configured tariff slabs."
          >
            <Select
              value={tariffId}
              disabled={availableTariffs.length === 0}
              onChange={(e) => {
                const next = e.target.value;
                setTariffId(next);
                void fetchForecast(targetDays, next);
              }}
            >
              {availableTariffs.length === 0 ? (
                <option value="">No tariff configured</option>
              ) : (
                availableTariffs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.currency})
                  </option>
                ))
              )}
            </Select>
          </FormField>
        </CardContent>
      </Card>

      {error ? (
        <ErrorState
          description={error}
          onRetry={() => void fetchForecast(targetDays, tariffId)}
        />
      ) : loading ? (
        <LoadingState label="Computing deterministic forecast..." rows={4} />
      ) : !forecast.ready ? (
        <EmptyState
          title="Insufficient verified history for forecasting"
          description={forecast.message}
          icon={<TrendingUp className="h-5 w-5" aria-hidden="true" />}
          action={
            <Link
              href="/bills"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] hover:bg-[var(--ww-lime-hover)]"
            >
              Add verified bills ({forecast.verifiedBillCount}/
              {forecast.requiredBillCount})
            </Link>
          }
        />
      ) : (
        <>
          <section
            aria-label="Forecast estimates"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              label="Forecast usage (Estimate)"
              value={formatKwh(forecast.predictedKwh).replace(" kWh", "")}
              unit="kWh"
              caption={`~${forecast.predictedDailyKwh} kWh/day over ${forecast.targetDays} days`}
              badge={<Badge variant="info">Estimate</Badge>}
            />
            <MetricCard
              label="Estimated kWh range"
              value={`${Math.round(forecast.lowerBoundKwh)}–${Math.round(forecast.upperBoundKwh)}`}
              unit="kWh"
              caption="Uncertainty band from historical spread"
              badge={<Badge variant="neutral">Estimate</Badge>}
            />
            <MetricCard
              label="Estimated bill cost"
              value={
                estimatedCost
                  ? formatCurrency(
                      estimatedCost.predicted.estimatedTotal,
                      estimatedCost.predicted.currency,
                    )
                  : "—"
              }
              caption={
                estimatedCost && selectedTariff
                  ? `Range: ${formatCurrency(estimatedCost.lower.estimatedTotal, estimatedCost.lower.currency)} – ${formatCurrency(estimatedCost.upper.estimatedTotal, estimatedCost.upper.currency)} (${selectedTariff.name})`
                  : "Configure a tariff profile to estimate cost"
              }
              badge={<Badge variant="neutral">Estimated cost</Badge>}
            />
            <MetricCard
              label="History window used"
              value={String(forecast.dataPointsUsed)}
              unit="bills"
              caption={`${forecast.inputWindowStart} → ${forecast.inputWindowEnd}`}
              icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
            />
          </section>

          {availableTariffs.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--ww-text)]">
                    No tariff profile configured for cost estimation
                  </p>
                  <p className="text-xs text-[var(--ww-text-muted)]">
                    WattWise does not assume a default electricity tariff. Add
                    your provider&apos;s slabs to translate forecast kWh into an
                    estimated bill amount.
                  </p>
                </div>
                <Link
                  href="/tariffs"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3.5 text-sm font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)]"
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  Configure tariff
                </Link>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Info
                    className="h-4 w-4 text-[var(--ww-accent)]"
                    aria-hidden="true"
                  />
                  Method &amp; limitations
                </CardTitle>
                <Badge variant="neutral">
                  {forecast.method} · v{forecast.algorithmVersion}
                </Badge>
              </div>
              <CardDescription>
                Target period: {forecast.targetPeriodStart} →{" "}
                {forecast.targetPeriodEnd} ({forecast.targetDays} days)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--ww-text-muted)]">
                {forecast.limitations.map((item, idx) => (
                  <li key={idx} className="text-[var(--ww-text)]">
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
