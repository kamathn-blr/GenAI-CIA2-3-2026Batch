"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartPanel } from "@/components/shared/chart-panel";
import { useTheme } from "@/components/theme/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AnalyticsSeriesPoint } from "@/lib/analytics/consumption";
import { formatCurrency, formatKwh, roundDecimal } from "@/lib/billing/money";
import type { AnomalySeverity } from "@/types/database";

export interface ChartAnomalyInput {
  bill_id: string | null;
  severity: AnomalySeverity;
  deviation_percent: number;
  observed_value?: number;
  baseline_value?: number;
  evidence?: {
    explanation?: string;
  } | null;
}

interface EnrichedSeriesPoint extends AnalyticsSeriesPoint {
  anomaly: ChartAnomalyInput | null;
}

interface ChartTooltipPayloadItem {
  payload?: EnrichedSeriesPoint;
}

const SEVERITY_RANK: Record<AnomalySeverity, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const ANOMALY_PALETTE: Record<
  AnomalySeverity,
  {
    color: string;
    glow: string;
    softBg: string;
    label: string;
    badgeVariant: "critical" | "warning" | "info";
  }
> = {
  high: {
    color: "#FF4D6D",
    glow: "rgba(255, 77, 109, 0.38)",
    softBg: "rgba(255, 77, 109, 0.14)",
    label: "High anomaly",
    badgeVariant: "critical",
  },
  medium: {
    color: "#FF9F1C",
    glow: "rgba(255, 159, 28, 0.34)",
    softBg: "rgba(255, 159, 28, 0.14)",
    label: "Medium anomaly",
    badgeVariant: "warning",
  },
  low: {
    color: "#EAB308",
    glow: "rgba(234, 179, 8, 0.30)",
    softBg: "rgba(234, 179, 8, 0.14)",
    label: "Low anomaly",
    badgeVariant: "warning",
  },
};

function getThemeChartPalette(theme: "light" | "dark") {
  if (theme === "dark") {
    return {
      stroke: "#CDF22B",
      fillTop: "#CDF22B",
      fillTopOpacity: 0.34,
      fillBottomOpacity: 0.02,
      barFill: "#CDF22B",
      barDimmed: "rgba(205, 242, 43, 0.38)",
      grid: "rgba(250, 248, 243, 0.08)",
      axis: "rgba(250, 248, 243, 0.58)",
      baseline: "rgba(250, 248, 243, 0.32)",
      cursorLine: "rgba(205, 242, 43, 0.48)",
      cursorBand: "rgba(205, 242, 43, 0.08)",
      dotRing: "#08090B",
      hoverText: "#FAF8F3",
    };
  }

  return {
    stroke: "#4D7C0F",
    fillTop: "#84CC16",
    fillTopOpacity: 0.32,
    fillBottomOpacity: 0.03,
    barFill: "#65A30D",
    barDimmed: "rgba(101, 163, 13, 0.34)",
    grid: "rgba(8, 9, 11, 0.08)",
    axis: "rgba(8, 9, 11, 0.62)",
    baseline: "rgba(8, 9, 11, 0.32)",
    cursorLine: "rgba(77, 124, 15, 0.45)",
    cursorBand: "rgba(132, 204, 22, 0.12)",
    dotRing: "#FAF8F3",
    hoverText: "#08090B",
  };
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}

function buildAnomalyLookup(
  anomalies: readonly ChartAnomalyInput[] | undefined,
): Map<string, ChartAnomalyInput> {
  const map = new Map<string, ChartAnomalyInput>();
  if (!anomalies) return map;

  for (const item of anomalies) {
    if (!item.bill_id) continue;
    const prev = map.get(item.bill_id);
    if (
      !prev ||
      SEVERITY_RANK[item.severity] > SEVERITY_RANK[prev.severity] ||
      (SEVERITY_RANK[item.severity] === SEVERITY_RANK[prev.severity] &&
        item.deviation_percent > prev.deviation_percent)
    ) {
      map.set(item.bill_id, item);
    }
  }
  return map;
}

function resolveMouseIndex(param: {
  activeTooltipIndex?: number | string | null;
}): number {
  const raw = param?.activeTooltipIndex;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : -1;
  }
  return -1;
}

function ConsumptionTooltip({
  active,
  payload,
  mode,
  baselineAvg,
}: {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  mode: "daily" | "total";
  baselineAvg: number | null;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  const currentMetric =
    mode === "daily" ? item.dailyAvgKwh : item.totalKwh;
  const deltaPct =
    baselineAvg && baselineAvg > 0
      ? roundDecimal(((currentMetric - baselineAvg) / baselineAvg) * 100, 1)
      : null;

  const anomalyStyle = item.anomaly
    ? ANOMALY_PALETTE[item.anomaly.severity]
    : null;

  return (
    <div
      className="max-w-xs rounded-xl border bg-[var(--ww-surface-elevated)]/95 p-3 text-xs shadow-xl backdrop-blur-md transition-transform duration-150"
      style={{
        borderColor: anomalyStyle ? anomalyStyle.color : "var(--border)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-[var(--ww-text)]">
            {item.providerName}
          </p>
          <p className="text-[11px] text-[var(--ww-text-muted)]">
            {item.startDate} → {item.endDate} ({item.days} days)
          </p>
        </div>
        {item.anomaly && anomalyStyle ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
            style={{
              backgroundColor: anomalyStyle.softBg,
              color: anomalyStyle.color,
            }}
          >
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {item.anomaly.severity}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3">
        <p
          className="text-sm font-semibold tabular-nums"
          style={{
            color: anomalyStyle ? anomalyStyle.color : "var(--ww-accent)",
          }}
        >
          {mode === "daily"
            ? `${item.dailyAvgKwh} kWh/day`
            : formatKwh(item.totalKwh)}
        </p>
        {deltaPct !== null ? (
          <span className="font-mono text-[11px] tabular-nums text-[var(--ww-text-muted)]">
            {deltaPct > 0 ? "+" : ""}
            {deltaPct}% vs avg
          </span>
        ) : null}
      </div>

      <p className="mt-0.5 tabular-nums text-[var(--ww-text-muted)]">
        {mode === "daily"
          ? `Total: ${formatKwh(item.totalKwh)}`
          : `Daily avg: ${item.dailyAvgKwh} kWh/day`}
      </p>

      {item.anomaly && anomalyStyle ? (
        <div
          className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            borderColor: anomalyStyle.glow,
            backgroundColor: anomalyStyle.softBg,
          }}
        >
          <p className="font-semibold" style={{ color: anomalyStyle.color }}>
            +{roundDecimal(item.anomaly.deviation_percent, 1)}% above baseline
          </p>
          {item.anomaly.evidence?.explanation ? (
            <p className="mt-0.5 line-clamp-2 text-[var(--ww-text)]">
              {item.anomaly.evidence.explanation}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ExpenseTooltip({
  active,
  payload,
  baselineAvg,
}: {
  active?: boolean;
  payload?: ChartTooltipPayloadItem[];
  baselineAvg: number | null;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  const deltaPct =
    baselineAvg && baselineAvg > 0
      ? roundDecimal(
          ((item.totalAmount - baselineAvg) / baselineAvg) * 100,
          1,
        )
      : null;

  const anomalyStyle = item.anomaly
    ? ANOMALY_PALETTE[item.anomaly.severity]
    : null;

  return (
    <div
      className="max-w-xs rounded-xl border bg-[var(--ww-surface-elevated)]/95 p-3 text-xs shadow-xl backdrop-blur-md transition-transform duration-150"
      style={{
        borderColor: anomalyStyle ? anomalyStyle.color : "var(--border)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-[var(--ww-text)]">
            {item.providerName}
          </p>
          <p className="text-[11px] text-[var(--ww-text-muted)]">
            {item.startDate} → {item.endDate} ({item.days} days)
          </p>
        </div>
        {item.anomaly && anomalyStyle ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
            style={{
              backgroundColor: anomalyStyle.softBg,
              color: anomalyStyle.color,
            }}
          >
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            {item.anomaly.severity}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3">
        <p
          className="text-sm font-semibold tabular-nums"
          style={{
            color: anomalyStyle ? anomalyStyle.color : "var(--ww-accent)",
          }}
        >
          {formatCurrency(item.totalAmount, item.currency)}
        </p>
        {deltaPct !== null ? (
          <span className="font-mono text-[11px] tabular-nums text-[var(--ww-text-muted)]">
            {deltaPct > 0 ? "+" : ""}
            {deltaPct}% vs avg
          </span>
        ) : null}
      </div>

      <p className="mt-0.5 tabular-nums text-[var(--ww-text-muted)]">
        Daily avg: {formatCurrency(item.dailyAvgAmount, item.currency)}/day
      </p>

      {item.anomaly && anomalyStyle ? (
        <div
          className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            borderColor: anomalyStyle.glow,
            backgroundColor: anomalyStyle.softBg,
          }}
        >
          <p className="font-semibold" style={{ color: anomalyStyle.color }}>
            Usage spike (+{roundDecimal(item.anomaly.deviation_percent, 1)}%)
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ChartLegendAndInspector({
  normalColor,
  baselineText,
  anomalyPoints,
  selectedPoint,
  isPinned,
  metricValueText,
  onJumpNextAnomaly,
  onClearPin,
}: {
  normalColor: string;
  baselineText: string;
  anomalyPoints: readonly EnrichedSeriesPoint[];
  selectedPoint: EnrichedSeriesPoint | null;
  isPinned: boolean;
  metricValueText: string | null;
  onJumpNextAnomaly: () => void;
  onClearPin: () => void;
}) {
  const highestSeverity: AnomalySeverity = anomalyPoints.some(
    (p) => p.anomaly?.severity === "high",
  )
    ? "high"
    : anomalyPoints.some((p) => p.anomaly?.severity === "medium")
      ? "medium"
      : "low";

  const selectedAnomalyStyle = selectedPoint?.anomaly
    ? ANOMALY_PALETTE[selectedPoint.anomaly.severity]
    : null;

  return (
    <div className="mt-3 space-y-2.5 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[var(--ww-text-muted)]">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: normalColor }}
              aria-hidden="true"
            />
            <span>Verified baseline ({baselineText})</span>
          </span>

          {anomalyPoints.length > 0 ? (
            <button
              type="button"
              data-testid="anomaly-jump-button"
              onClick={onJumpNextAnomaly}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-transform hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              style={{
                borderColor: ANOMALY_PALETTE[highestSeverity].color,
                backgroundColor: ANOMALY_PALETTE[highestSeverity].softBg,
                color: ANOMALY_PALETTE[highestSeverity].color,
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: ANOMALY_PALETTE[highestSeverity].color,
                }}
                aria-hidden="true"
              />
              <span>
                {anomalyPoints.length}{" "}
                {anomalyPoints.length === 1 ? "Anomaly" : "Anomalies"} flagged
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ww-text-muted)]">
              <Sparkles
                className="h-3 w-3 text-[var(--ww-accent)]"
                aria-hidden="true"
              />
              <span>0 open anomalies</span>
            </span>
          )}
        </div>

        <span className="hidden text-[11px] text-[var(--ww-text-muted)] sm:inline">
          Hover or click any point to inspect
        </span>
      </div>

      {selectedPoint ? (
        <div
          data-testid="chart-period-inspector"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-all duration-150"
          style={{
            borderColor: selectedAnomalyStyle
              ? selectedAnomalyStyle.color
              : "var(--border)",
            backgroundColor: selectedAnomalyStyle
              ? selectedAnomalyStyle.softBg
              : "var(--ww-surface-elevated)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--ww-text)]">
              {selectedPoint.providerName}
            </span>
            <span className="text-[var(--ww-text-muted)]">
              {selectedPoint.startDate} → {selectedPoint.endDate}
            </span>
            {metricValueText ? (
              <span
                className="font-mono font-semibold tabular-nums"
                style={{
                  color: selectedAnomalyStyle
                    ? selectedAnomalyStyle.color
                    : "var(--ww-accent)",
                }}
              >
                {metricValueText}
              </span>
            ) : null}
            {selectedPoint.anomaly && selectedAnomalyStyle ? (
              <Badge variant={selectedAnomalyStyle.badgeVariant}>
                {selectedAnomalyStyle.label} (+
                {roundDecimal(selectedPoint.anomaly.deviation_percent, 1)}%)
              </Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {selectedPoint.anomaly ? (
              <Link
                href="/anomalies"
                className="font-semibold underline underline-offset-4 transition-opacity hover:opacity-80"
                style={{ color: selectedAnomalyStyle?.color }}
              >
                Inspect alert
              </Link>
            ) : null}
            {isPinned ? (
              <button
                type="button"
                onClick={onClearPin}
                aria-label="Clear pinned period"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ConsumptionTrendChart({
  series,
  rangeLabel,
  anomalies,
  loading = false,
  error = null,
  onRetry,
}: {
  series: AnalyticsSeriesPoint[];
  rangeLabel: string;
  anomalies?: readonly ChartAnomalyInput[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  const palette = React.useMemo(() => getThemeChartPalette(theme), [theme]);
  const prefersReducedMotion = usePrefersReducedMotion();
  const uid = React.useId().replace(/:/g, "");
  const strokeGradId = `wattwiseKwhStroke-${uid}`;
  const fillGradId = `wattwiseKwhFill-${uid}`;

  const [mode, setMode] = React.useState<"daily" | "total">("daily");
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const [pinnedBillId, setPinnedBillId] = React.useState<string | null>(null);

  const anomalyMap = React.useMemo(
    () => buildAnomalyLookup(anomalies),
    [anomalies],
  );

  const enrichedSeries: EnrichedSeriesPoint[] = React.useMemo(
    () =>
      series.map((point) => ({
        ...point,
        anomaly: anomalyMap.get(point.billId) ?? null,
      })),
    [series, anomalyMap],
  );

  const anomalyPoints = React.useMemo(
    () => enrichedSeries.filter((p) => p.anomaly !== null),
    [enrichedSeries],
  );

  const averageMetric = React.useMemo(() => {
    if (enrichedSeries.length === 0) return null;
    const sum = enrichedSeries.reduce(
      (acc, pt) => acc + (mode === "daily" ? pt.dailyAvgKwh : pt.totalKwh),
      0,
    );
    return roundDecimal(sum / enrichedSeries.length, mode === "daily" ? 2 : 1);
  }, [enrichedSeries, mode]);

  const strokeStops = React.useMemo(() => {
    if (enrichedSeries.length < 2 || anomalyPoints.length === 0) return null;
    const lastIndex = enrichedSeries.length - 1;
    return enrichedSeries.map((pt, idx) => {
      const offset = `${roundDecimal((idx / lastIndex) * 100, 2)}%`;
      const color = pt.anomaly
        ? ANOMALY_PALETTE[pt.anomaly.severity].color
        : palette.stroke;
      return { offset, color, id: `${pt.billId}-${idx}` };
    });
  }, [enrichedSeries, anomalyPoints.length, palette.stroke]);

  const pinnedPoint = React.useMemo(
    () => enrichedSeries.find((p) => p.billId === pinnedBillId) ?? null,
    [enrichedSeries, pinnedBillId],
  );
  const hoveredPoint =
    hoveredIndex !== null && hoveredIndex >= 0
      ? (enrichedSeries[hoveredIndex] ?? null)
      : null;
  const activeInspectorPoint = pinnedPoint ?? hoveredPoint;

  const handleJumpNextAnomaly = React.useCallback(() => {
    if (anomalyPoints.length === 0) return;
    const currentIdx = anomalyPoints.findIndex(
      (p) => p.billId === pinnedBillId,
    );
    const nextPoint =
      anomalyPoints[(currentIdx + 1) % anomalyPoints.length] ??
      anomalyPoints[0];
    setPinnedBillId(nextPoint.billId);
  }, [anomalyPoints, pinnedBillId]);

  const summary =
    series.length === 0
      ? "No verified electricity bills recorded in the selected range."
      : `Showing ${series.length} verified ${series.length === 1 ? "period" : "periods"} plotted as ${
          mode === "daily" ? "daily average kWh/day" : "total kWh"
        }${anomalyPoints.length > 0 ? ` with ${anomalyPoints.length} flagged ${anomalyPoints.length === 1 ? "anomaly" : "anomalies"}` : ""}.`;

  const renderDot = React.useCallback(
    (props: {
      cx?: number;
      cy?: number;
      index?: number;
      payload?: EnrichedSeriesPoint;
    }) => {
      const { cx, cy, index, payload } = props;
      if (
        typeof cx !== "number" ||
        typeof cy !== "number" ||
        !Number.isFinite(cx) ||
        !Number.isFinite(cy) ||
        !payload
      ) {
        return <g key={`empty-dot-${index ?? 0}`} />;
      }

      const isPinned = payload.billId === pinnedBillId;
      const isHovered = index === hoveredIndex;

      if (payload.anomaly) {
        const anomalyColor = ANOMALY_PALETTE[payload.anomaly.severity];
        return (
          <g
            key={`anomaly-dot-${payload.billId}`}
            data-anomaly-severity={payload.anomaly.severity}
          >
            {!prefersReducedMotion ? (
              <circle
                cx={cx}
                cy={cy}
                r={10}
                fill={anomalyColor.glow}
                className="ww-anomaly-pulse"
              />
            ) : null}
            <circle
              cx={cx}
              cy={cy}
              r={isPinned || isHovered ? 8.5 : 7}
              fill="none"
              stroke={anomalyColor.color}
              strokeWidth={1.5}
              strokeOpacity={0.78}
            />
            <circle
              cx={cx}
              cy={cy}
              r={isPinned || isHovered ? 5.5 : 4.5}
              fill={anomalyColor.color}
              stroke={palette.dotRing}
              strokeWidth={2}
            />
          </g>
        );
      }

      return (
        <circle
          key={`normal-dot-${payload.billId}`}
          cx={cx}
          cy={cy}
          r={isPinned || isHovered ? 5.5 : 3.5}
          fill={palette.stroke}
          stroke={palette.dotRing}
          strokeWidth={2}
        />
      );
    },
    [hoveredIndex, palette.dotRing, palette.stroke, pinnedBillId, prefersReducedMotion],
  );

  const renderActiveDot = React.useCallback(
    (props: {
      cx?: number;
      cy?: number;
      index?: number;
      payload?: EnrichedSeriesPoint;
    }) => {
      const { cx, cy, index, payload } = props;
      if (
        typeof cx !== "number" ||
        typeof cy !== "number" ||
        !Number.isFinite(cx) ||
        !Number.isFinite(cy) ||
        !payload
      ) {
        return <g key={`empty-active-dot-${index ?? 0}`} />;
      }
      const anomalyColor = payload.anomaly
        ? ANOMALY_PALETTE[payload.anomaly.severity].color
        : palette.stroke;
      const glowColor = payload.anomaly
        ? ANOMALY_PALETTE[payload.anomaly.severity].glow
        : palette.cursorBand;

      return (
        <g key={`active-dot-${payload.billId}`}>
          <circle cx={cx} cy={cy} r={11} fill={glowColor} />
          <circle
            cx={cx}
            cy={cy}
            r={6}
            fill={anomalyColor}
            stroke={palette.dotRing}
            strokeWidth={2.2}
          />
        </g>
      );
    },
    [palette.cursorBand, palette.dotRing, palette.stroke],
  );

  return (
    <ChartPanel
      title="Consumption over time"
      unitLabel={mode === "daily" ? "kWh/day" : "kWh"}
      rangeLabel={rangeLabel}
      summary={summary}
      loading={loading}
      error={error}
      empty={series.length === 0}
      emptyTitle="No consumption history yet"
      emptyDescription="Add and verify bills to view daily normalized and total kWh trends."
      onRetry={onRetry}
      actions={
        <div
          className="inline-flex rounded-full border border-[var(--border)] bg-[var(--ww-bg)] p-0.5"
          role="group"
          aria-label="Consumption metric mode"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              mode === "daily"
                ? "h-7 rounded-full bg-[#CDF22B] px-3 text-xs font-semibold text-[#08090B] hover:bg-[#CDF22B] hover:text-[#08090B]"
                : "h-7 rounded-full px-3 text-xs text-[var(--ww-text-muted)]"
            }
            onClick={() => setMode("daily")}
          >
            kWh/day
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              mode === "total"
                ? "h-7 rounded-full bg-[#CDF22B] px-3 text-xs font-semibold text-[#08090B] hover:bg-[#CDF22B] hover:text-[#08090B]"
                : "h-7 rounded-full px-3 text-xs text-[var(--ww-text-muted)]"
            }
            onClick={() => setMode("total")}
          >
            Total kWh
          </Button>
        </div>
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={enrichedSeries}
            margin={{ top: 14, right: 14, left: 0, bottom: 0 }}
            onMouseMove={(state) => {
              const idx = resolveMouseIndex(state);
              setHoveredIndex(idx >= 0 ? idx : null);
            }}
            onMouseLeave={() => setHoveredIndex(null)}
            onClick={(state) => {
              const idx = resolveMouseIndex(state);
              const target = enrichedSeries[idx];
              if (!target) return;
              setPinnedBillId((prev) =>
                prev === target.billId ? null : target.billId,
              );
            }}
          >
            <defs>
              <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={palette.fillTop}
                  stopOpacity={palette.fillTopOpacity}
                />
                <stop
                  offset="95%"
                  stopColor={palette.fillTop}
                  stopOpacity={palette.fillBottomOpacity}
                />
              </linearGradient>
              {strokeStops ? (
                <linearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
                  {strokeStops.map((stop) => (
                    <stop
                      key={stop.id}
                      offset={stop.offset}
                      stopColor={stop.color}
                    />
                  ))}
                </linearGradient>
              ) : null}
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke={palette.grid}
            />
            <XAxis
              dataKey="label"
              stroke={palette.axis}
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke={palette.axis}
              fontSize={12}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            {averageMetric !== null ? (
              <ReferenceLine
                y={averageMetric}
                stroke={palette.baseline}
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
              />
            ) : null}
            <Tooltip
              animationDuration={140}
              cursor={{
                stroke: palette.cursorLine,
                strokeDasharray: "4 4",
                strokeWidth: 1.5,
              }}
              content={
                <ConsumptionTooltip mode={mode} baselineAvg={averageMetric} />
              }
            />
            <Area
              type="monotone"
              dataKey={mode === "daily" ? "dailyAvgKwh" : "totalKwh"}
              stroke={strokeStops ? `url(#${strokeGradId})` : palette.stroke}
              strokeWidth={2.5}
              fill={`url(#${fillGradId})`}
              dot={renderDot}
              activeDot={renderActiveDot}
              isAnimationActive={!prefersReducedMotion}
              animationDuration={820}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <ChartLegendAndInspector
        normalColor={palette.stroke}
        baselineText={
          averageMetric !== null
            ? mode === "daily"
              ? `${averageMetric} kWh/day`
              : formatKwh(averageMetric)
            : "N/A"
        }
        anomalyPoints={anomalyPoints}
        selectedPoint={activeInspectorPoint}
        isPinned={pinnedPoint !== null}
        metricValueText={
          activeInspectorPoint
            ? mode === "daily"
              ? `${activeInspectorPoint.dailyAvgKwh} kWh/day`
              : formatKwh(activeInspectorPoint.totalKwh)
            : null
        }
        onJumpNextAnomaly={handleJumpNextAnomaly}
        onClearPin={() => setPinnedBillId(null)}
      />
    </ChartPanel>
  );
}

export function ExpenseTrendChart({
  series,
  currency,
  rangeLabel,
  anomalies,
  loading = false,
  error = null,
  onRetry,
}: {
  series: AnalyticsSeriesPoint[];
  currency: string | null;
  rangeLabel: string;
  anomalies?: readonly ChartAnomalyInput[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  const palette = React.useMemo(() => getThemeChartPalette(theme), [theme]);
  const prefersReducedMotion = usePrefersReducedMotion();

  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const [pinnedBillId, setPinnedBillId] = React.useState<string | null>(null);

  const anomalyMap = React.useMemo(
    () => buildAnomalyLookup(anomalies),
    [anomalies],
  );

  const filteredSeries: EnrichedSeriesPoint[] = React.useMemo(() => {
    const base = currency
      ? series.filter((item) => item.currency === currency)
      : series;
    return base.map((point) => ({
      ...point,
      anomaly: anomalyMap.get(point.billId) ?? null,
    }));
  }, [series, currency, anomalyMap]);

  const anomalyPoints = React.useMemo(
    () => filteredSeries.filter((p) => p.anomaly !== null),
    [filteredSeries],
  );

  const averageAmount = React.useMemo(() => {
    if (filteredSeries.length === 0) return null;
    const sum = filteredSeries.reduce((acc, pt) => acc + pt.totalAmount, 0);
    return roundDecimal(sum / filteredSeries.length, 2);
  }, [filteredSeries]);

  const pinnedPoint = React.useMemo(
    () => filteredSeries.find((p) => p.billId === pinnedBillId) ?? null,
    [filteredSeries, pinnedBillId],
  );
  const hoveredPoint =
    hoveredIndex !== null && hoveredIndex >= 0
      ? (filteredSeries[hoveredIndex] ?? null)
      : null;
  const activeInspectorPoint = pinnedPoint ?? hoveredPoint;

  const handleJumpNextAnomaly = React.useCallback(() => {
    if (anomalyPoints.length === 0) return;
    const currentIdx = anomalyPoints.findIndex(
      (p) => p.billId === pinnedBillId,
    );
    const nextPoint =
      anomalyPoints[(currentIdx + 1) % anomalyPoints.length] ??
      anomalyPoints[0];
    setPinnedBillId(nextPoint.billId);
  }, [anomalyPoints, pinnedBillId]);

  const displayCurrency = currency ?? "Currency";
  const summary =
    filteredSeries.length === 0
      ? "No verified bills in this currency for the selected range."
      : `Showing ${filteredSeries.length} verified ${filteredSeries.length === 1 ? "bill" : "bills"} in ${displayCurrency}${anomalyPoints.length > 0 ? ` with ${anomalyPoints.length} flagged ${anomalyPoints.length === 1 ? "anomaly" : "anomalies"}` : ""}.`;

  return (
    <ChartPanel
      title="Expenses over time"
      unitLabel={displayCurrency}
      rangeLabel={rangeLabel}
      summary={summary}
      loading={loading}
      error={error}
      empty={filteredSeries.length === 0}
      emptyTitle="No expense history yet"
      emptyDescription="Actual billed amounts appear here once bills are verified."
      onRetry={onRetry}
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={filteredSeries}
            margin={{ top: 14, right: 14, left: 0, bottom: 0 }}
            onMouseMove={(state) => {
              const idx = resolveMouseIndex(state);
              setHoveredIndex(idx >= 0 ? idx : null);
            }}
            onMouseLeave={() => setHoveredIndex(null)}
            onClick={(state) => {
              const idx = resolveMouseIndex(state);
              const target = filteredSeries[idx];
              if (!target) return;
              setPinnedBillId((prev) =>
                prev === target.billId ? null : target.billId,
              );
            }}
          >
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke={palette.grid}
            />
            <XAxis
              dataKey="label"
              stroke={palette.axis}
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              stroke={palette.axis}
              fontSize={12}
              tickLine={false}
              axisLine={false}
              width={56}
            />
            {averageAmount !== null ? (
              <ReferenceLine
                y={averageAmount}
                stroke={palette.baseline}
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
              />
            ) : null}
            <Tooltip
              animationDuration={140}
              cursor={{ fill: palette.cursorBand }}
              content={<ExpenseTooltip baselineAvg={averageAmount} />}
            />
            <Bar
              dataKey="totalAmount"
              radius={[8, 8, 2, 2]}
              maxBarSize={44}
              isAnimationActive={!prefersReducedMotion}
              animationDuration={760}
              animationBegin={90}
              animationEasing="ease-out"
            >
              {filteredSeries.map((entry, idx) => {
                const isSelected =
                  pinnedBillId === entry.billId || hoveredIndex === idx;
                const hasFocus = pinnedBillId !== null || hoveredIndex !== null;
                const fillColor = entry.anomaly
                  ? ANOMALY_PALETTE[entry.anomaly.severity].color
                  : hasFocus && !isSelected
                    ? palette.barDimmed
                    : palette.barFill;
                const strokeColor = isSelected
                  ? palette.hoverText
                  : entry.anomaly
                    ? ANOMALY_PALETTE[entry.anomaly.severity].color
                    : "transparent";

                return (
                  <Cell
                    key={`expense-bar-${entry.billId}`}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 1.5 : 0}
                    style={{
                      cursor: "pointer",
                      transition:
                        "fill 180ms ease, opacity 180ms ease, stroke-width 150ms ease",
                    }}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ChartLegendAndInspector
        normalColor={palette.barFill}
        baselineText={
          averageAmount !== null && currency
            ? formatCurrency(averageAmount, currency)
            : averageAmount !== null
              ? String(averageAmount)
              : "N/A"
        }
        anomalyPoints={anomalyPoints}
        selectedPoint={activeInspectorPoint}
        isPinned={pinnedPoint !== null}
        metricValueText={
          activeInspectorPoint
            ? formatCurrency(
                activeInspectorPoint.totalAmount,
                activeInspectorPoint.currency,
              )
            : null
        }
        onJumpNextAnomaly={handleJumpNextAnomaly}
        onClearPin={() => setPinnedBillId(null)}
      />
    </ChartPanel>
  );
}
