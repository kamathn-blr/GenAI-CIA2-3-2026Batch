"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Info,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { SeverityBadge, StatusBadge } from "@/components/shared/severity-badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, Select } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import type {
  AnomalyListResult,
  ParsedAnomalyEvent,
} from "@/lib/analytics/anomaly-service";
import type { AnomalyStatus } from "@/types/database";

export interface AnomaliesWorkspaceProps {
  initialResult: AnomalyListResult;
  initialError?: string | null;
}

export function AnomaliesWorkspace({
  initialResult,
  initialError = null,
}: AnomaliesWorkspaceProps) {
  const { pushToast } = useToast();

  const [anomalies, setAnomalies] = React.useState<ParsedAnomalyEvent[]>(
    initialResult.anomalies,
  );
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialResult.anomalies[0]?.id ?? null,
  );
  const [sufficiency, setSufficiency] = React.useState(
    initialResult.sufficiency,
  );
  const [openCount, setOpenCount] = React.useState(initialResult.openCount);

  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "open" | "acknowledged" | "dismissed"
  >("all");
  const [severityFilter, setSeverityFilter] = React.useState<
    "all" | "low" | "medium" | "high"
  >("all");

  const [loading, setLoading] = React.useState(false);
  const [recomputing, setRecomputing] = React.useState(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(initialError);

  const selectedAnomaly =
    anomalies.find((a) => a.id === selectedId) ?? anomalies[0] ?? null;

  const fetchAnomalies = React.useCallback(
    async (
      nextStatus: "all" | "open" | "acknowledged" | "dismissed",
      nextSeverity: "all" | "low" | "medium" | "high",
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("status", nextStatus);
        params.set("severity", nextSeverity);

        const res = await fetch(`/api/v1/anomalies?${params.toString()}`);
        const payload = (await res.json()) as AnomalyListResult & {
          error?: { message?: string };
        };

        if (!res.ok || !payload.anomalies) {
          setError(payload.error?.message ?? "Unable to load anomalies.");
          return;
        }

        setAnomalies(payload.anomalies);
        setSufficiency(payload.sufficiency);
        setOpenCount(payload.openCount);
        setSelectedId((prev) =>
          payload.anomalies.some((a) => a.id === prev)
            ? prev
            : payload.anomalies[0]?.id ?? null,
        );
      } catch {
        setError("Network error while loading anomaly events.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  async function handleRecompute() {
    setRecomputing(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/anomalies/recompute", {
        method: "POST",
      });
      if (!res.ok) {
        pushToast({
          title: "Recompute failed",
          description: "Could not recompute anomalies right now.",
          tone: "error",
        });
        return;
      }
      await fetchAnomalies(statusFilter, severityFilter);
      pushToast({
        title: "Anomaly checks refreshed",
        description: "Evaluated verified bills with deterministic rules.",
        tone: "success",
      });
    } catch {
      pushToast({
        title: "Network error",
        description: "Unable to recompute anomalies.",
        tone: "error",
      });
    } finally {
      setRecomputing(false);
    }
  }

  async function handleStatusChange(
    anomalyId: string,
    nextStatus: AnomalyStatus,
  ) {
    const prevAnomalies = anomalies;
    const prevOpenCount = openCount;
    const prevSelectedId = selectedId;
    const target = anomalies.find((a) => a.id === anomalyId);

    // Optimistic UI: reflect new status & open count immediately before server response
    if (target && target.status !== nextStatus) {
      const openDelta =
        target.status === "open" && nextStatus !== "open"
          ? -1
          : target.status !== "open" && nextStatus === "open"
            ? 1
            : 0;
      setOpenCount((c) => Math.max(0, c + openDelta));

      const updatedList =
        statusFilter !== "all" && statusFilter !== nextStatus
          ? anomalies.filter((a) => a.id !== anomalyId)
          : anomalies.map((a) =>
              a.id === anomalyId ? { ...a, status: nextStatus } : a,
            );
      setAnomalies(updatedList);
      if (!updatedList.some((a) => a.id === selectedId)) {
        setSelectedId(updatedList[0]?.id ?? null);
      }
    }

    setUpdatingId(anomalyId);
    try {
      const res = await fetch(`/api/v1/anomalies/${anomalyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await res.json()) as {
        anomaly?: ParsedAnomalyEvent;
        error?: { message?: string };
      };
      if (!res.ok || !payload.anomaly) {
        setAnomalies(prevAnomalies);
        setOpenCount(prevOpenCount);
        setSelectedId(prevSelectedId);
        pushToast({
          title: "Could not update anomaly",
          description: payload.error?.message ?? "Status update failed.",
          tone: "error",
        });
        return;
      }

      setAnomalies((prev) =>
        statusFilter !== "all" && statusFilter !== payload.anomaly!.status
          ? prev.filter((a) => a.id !== anomalyId)
          : prev.map((a) => (a.id === anomalyId ? payload.anomaly! : a)),
      );
      pushToast({
        title: `Anomaly marked ${nextStatus}`,
        tone: "info",
      });
    } catch {
      setAnomalies(prevAnomalies);
      setOpenCount(prevOpenCount);
      setSelectedId(prevSelectedId);
      pushToast({
        title: "Network error",
        description: "Unable to update anomaly status.",
        tone: "error",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Sufficiency / Rules Notice */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] text-[var(--ww-accent)]">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[var(--ww-text)]">
                  Deterministic anomaly checks
                </p>
                <Badge variant="info">{openCount} open</Badge>
              </div>
              <ul className="space-y-1 text-xs text-[var(--ww-text-muted)]">
                {sufficiency.notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={recomputing || loading}
            onClick={() => void handleRecompute()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {recomputing ? "Recomputing..." : "Recompute checks"}
          </Button>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <FormField id="anomaly-status-filter" label="Status">
            <Select
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as
                  | "all"
                  | "open"
                  | "acknowledged"
                  | "dismissed";
                setStatusFilter(next);
                void fetchAnomalies(next, severityFilter);
              }}
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="dismissed">Dismissed</option>
            </Select>
          </FormField>

          <FormField id="anomaly-severity-filter" label="Severity">
            <Select
              value={severityFilter}
              onChange={(e) => {
                const next = e.target.value as "all" | "low" | "medium" | "high";
                setSeverityFilter(next);
                void fetchAnomalies(statusFilter, next);
              }}
            >
              <option value="all">All severities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </FormField>
        </CardContent>
      </Card>

      {error ? (
        <ErrorState
          description={error}
          onRetry={() => void fetchAnomalies(statusFilter, severityFilter)}
        />
      ) : loading ? (
        <LoadingState label="Loading anomaly events..." rows={4} />
      ) : anomalies.length === 0 ? (
        <EmptyState
          title="No anomaly events match your filter"
          description={
            sufficiency.verifiedBillCount < 2
              ? "Add at least two verified electricity bills to start detecting unusual daily consumption changes."
              : "No unusual daily consumption increases were flagged for the selected filter."
          }
          icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* List */}
          <div className="space-y-3 lg:col-span-5">
            {anomalies.map((item) => {
              const isSelected = selectedAnomaly?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                    isSelected
                      ? "border-[var(--ww-accent)] bg-[var(--ww-surface-elevated)]"
                      : "border-[var(--border)] bg-[var(--ww-surface)] hover:bg-[var(--ww-surface-elevated)]/60"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <SeverityBadge severity={item.severity} />
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-[var(--ww-text)]">
                    {item.evidence.providerName} ·{" "}
                    <span className="tabular-nums">
                      {item.evidence.billPeriodStart} →{" "}
                      {item.evidence.billPeriodEnd}
                    </span>
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-[var(--ww-text-muted)]">
                    Observed {item.observed_value} kWh/day vs baseline{" "}
                    {item.baseline_value} kWh/day (+{item.deviation_percent}%)
                  </p>
                </button>
              );
            })}
          </div>

          {/* Detail Panel */}
          {selectedAnomaly ? (
            <div className="lg:col-span-7">
              <Card>
                <CardHeader className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={selectedAnomaly.severity} />
                      <StatusBadge status={selectedAnomaly.status} />
                    </div>
                    <Badge variant="neutral">
                      Rule: {selectedAnomaly.rule_id} · v
                      {selectedAnomaly.algorithm_version}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle>
                      {selectedAnomaly.evidence.providerName} (
                      {selectedAnomaly.evidence.billPeriodStart} →{" "}
                      {selectedAnomaly.evidence.billPeriodEnd})
                    </CardTitle>
                    <CardDescription className="mt-1">
                      Metric: {selectedAnomaly.metric} · Deterministic statistical
                      evidence
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5">
                  {/* Deterministic Explanation */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-4 text-sm text-[var(--ww-text)]">
                    <p className="font-medium">Why this was flagged</p>
                    <p className="mt-1 text-[var(--ww-text-muted)]">
                      {selectedAnomaly.evidence.explanation}
                    </p>
                    <p className="mt-2 text-xs text-[var(--ww-text-muted)]">
                      Statistical anomalies highlight unusual usage patterns for
                      review; they are not proof of an appliance fault.
                    </p>
                  </div>

                  {/* Evidence Numbers */}
                  <dl className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3">
                      <dt className="text-xs text-[var(--ww-text-muted)]">
                        Observed daily avg
                      </dt>
                      <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--ww-text)]">
                        {selectedAnomaly.observed_value} kWh/day
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3">
                      <dt className="text-xs text-[var(--ww-text-muted)]">
                        Baseline daily avg
                      </dt>
                      <dd className="mt-1 text-lg font-semibold tabular-nums text-[var(--ww-text)]">
                        {selectedAnomaly.baseline_value} kWh/day
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3">
                      <dt className="text-xs text-[var(--ww-text-muted)]">
                        Deviation
                      </dt>
                      <dd className="mt-1 text-lg font-semibold tabular-nums text-[#fbbf24]">
                        +{selectedAnomaly.deviation_percent}%
                      </dd>
                    </div>
                  </dl>

                  <div className="rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3.5 text-xs text-[var(--ww-text-muted)]">
                    <p className="font-medium text-[var(--ww-text)]">
                      Deterministic evidence metadata
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 tabular-nums">
                      <div>
                        Method: {selectedAnomaly.evidence.baselineMethod}
                      </div>
                      <div>
                        Sample count: {selectedAnomaly.evidence.sampleCount}
                      </div>
                      <div>
                        Bill total: {selectedAnomaly.evidence.totalKwh} kWh (
                        {selectedAnomaly.evidence.billDays} days)
                      </div>
                      {selectedAnomaly.evidence.baselineMean !== undefined ? (
                        <div>
                          Historical mean:{" "}
                          {selectedAnomaly.evidence.baselineMean} kWh/day
                        </div>
                      ) : null}
                      {selectedAnomaly.evidence.baselineStdDev !== undefined ? (
                        <div>
                          Sample std dev:{" "}
                          {selectedAnomaly.evidence.baselineStdDev} kWh/day
                        </div>
                      ) : null}
                      {selectedAnomaly.evidence.zScore !== undefined &&
                      selectedAnomaly.evidence.zScore !== null ? (
                        <div>Z-score: {selectedAnomaly.evidence.zScore}</div>
                      ) : null}
                    </div>
                  </div>

                  {/* Separate AI section boundary */}
                  <div className="flex flex-col gap-2 rounded-lg border border-dashed border-[var(--border)] p-3.5 text-xs text-[var(--ww-text-muted)] sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-[var(--ww-text)]">
                        AI explanation (separate from deterministic evidence)
                      </p>
                      <p className="mt-1">
                        Ask the Groq-powered assistant to contextualize this
                        anomaly using your verified bill history.
                      </p>
                    </div>
                    <Link
                      href={`/assistant?prompt=${encodeURIComponent(
                        `Explain the ${selectedAnomaly.severity} severity anomaly detected for ${selectedAnomaly.evidence.providerName} (${selectedAnomaly.evidence.billPeriodStart} to ${selectedAnomaly.evidence.billPeriodEnd}) where usage was ${selectedAnomaly.observed_value} kWh/day vs baseline ${selectedAnomaly.baseline_value} kWh/day.`,
                      )}`}
                      className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3 text-xs font-medium text-[var(--ww-accent)] hover:bg-[var(--ww-surface-hover)]"
                    >
                      Ask AI Assistant
                    </Link>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {selectedAnomaly.bill_id ? (
                      <Link
                        href={`/bills/${selectedAnomaly.bill_id}`}
                        className="text-sm font-medium text-[var(--ww-accent)] hover:underline"
                      >
                        Inspect source bill
                      </Link>
                    ) : (
                      <span />
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedAnomaly.status !== "acknowledged" ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={updatingId === selectedAnomaly.id}
                          onClick={() =>
                            void handleStatusChange(
                              selectedAnomaly.id,
                              "acknowledged",
                            )
                          }
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Acknowledge
                        </Button>
                      ) : null}

                      {selectedAnomaly.status !== "dismissed" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updatingId === selectedAnomaly.id}
                          onClick={() =>
                            void handleStatusChange(
                              selectedAnomaly.id,
                              "dismissed",
                            )
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Dismiss
                        </Button>
                      ) : null}

                      {selectedAnomaly.status !== "open" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={updatingId === selectedAnomaly.id}
                          onClick={() =>
                            void handleStatusChange(selectedAnomaly.id, "open")
                          }
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Reopen
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
