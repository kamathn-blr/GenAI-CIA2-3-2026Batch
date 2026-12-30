"use client";

import * as React from "react";
import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { MetricCard } from "@/components/shared/metric-card";
import { ErrorState } from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import { formatCurrency, formatKwh } from "@/lib/billing/money";
import type { EnergyReportPayload } from "@/lib/reports/report-service";
import type { AnalyticsPreset } from "@/lib/validation/analytics";
import {
  DEFAULT_REPORT_SECTIONS,
  REPORT_SECTIONS,
  REPORT_SECTION_LABELS,
  type ReportSection,
} from "@/lib/validation/reports";

interface ReportsWorkspaceProps {
  initialReport: EnergyReportPayload;
  initialError?: string | null;
}

const PRESET_OPTIONS: Array<{ value: AnalyticsPreset; label: string }> = [
  { value: "all", label: "All verified periods" },
  { value: "3m", label: "Last 3 months" },
  { value: "6m", label: "Last 6 months" },
  { value: "12m", label: "Last 12 months" },
  { value: "custom", label: "Custom date range" },
];

export function ReportsWorkspace({
  initialReport,
  initialError = null,
}: ReportsWorkspaceProps) {
  const { pushToast } = useToast();
  const [report, setReport] = React.useState<EnergyReportPayload>(initialReport);
  const [preset, setPreset] = React.useState<AnalyticsPreset>(
    initialReport.appliedRange.preset,
  );
  const [fromDate, setFromDate] = React.useState(
    initialReport.appliedRange.from ?? "",
  );
  const [toDate, setToDate] = React.useState(
    initialReport.appliedRange.to ?? "",
  );
  const [selectedSections, setSelectedSections] = React.useState<
    ReportSection[]
  >(
    initialReport.sections.length > 0
      ? initialReport.sections
      : [...DEFAULT_REPORT_SECTIONS],
  );
  const [targetDays, setTargetDays] = React.useState<number>(30);
  const [tariffId, setTariffId] = React.useState<string>(
    initialReport.forecast.selectedTariff?.id ?? "",
  );

  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    initialError,
  );
  const [lastDownloadedFile, setLastDownloadedFile] = React.useState<
    string | null
  >(null);

  function buildSearchParams(format: "pdf" | "json"): URLSearchParams {
    const params = new URLSearchParams();
    params.set("preset", preset);
    if (preset === "custom") {
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
    }
    params.set("sections", selectedSections.join(","));
    params.set("targetDays", String(targetDays));
    if (tariffId) {
      params.set("tariffId", tariffId);
    }
    params.set("format", format);
    return params;
  }

  function validateFilters(): string | null {
    if (selectedSections.length === 0) {
      return "Select at least one report section to include.";
    }
    if (preset === "custom" && fromDate && toDate && toDate < fromDate) {
      return "End date must not precede start date.";
    }
    return null;
  }

  function toggleSection(section: ReportSection) {
    setSelectedSections((prev) =>
      prev.includes(section)
        ? prev.filter((s) => s !== section)
        : [...prev, section],
    );
  }

  async function handleRefreshPreview() {
    const validationErr = validateFilters();
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    setPreviewLoading(true);
    setErrorMessage(null);
    try {
      const params = buildSearchParams("json");
      const res = await fetch(`/api/v1/reports?${params.toString()}`);
      const json = (await res.json()) as {
        report?: EnergyReportPayload;
        error?: { message?: string };
      };
      if (!res.ok || !json.report) {
        setErrorMessage(
          json.error?.message ?? "Unable to refresh report preview.",
        );
        return;
      }
      setReport(json.report);
      pushToast({ title: "Report preview updated", tone: "info" });
    } catch {
      setErrorMessage("Network error while refreshing report preview.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownloadPdf() {
    const validationErr = validateFilters();
    if (validationErr) {
      setErrorMessage(validationErr);
      return;
    }

    setDownloading(true);
    setErrorMessage(null);
    try {
      const params = buildSearchParams("pdf");
      const res = await fetch(`/api/v1/reports?${params.toString()}`);

      if (!res.ok) {
        let message = "Unable to generate PDF report right now.";
        try {
          const errJson = (await res.json()) as { error?: { message?: string } };
          if (errJson.error?.message) {
            message = errJson.error.message;
          }
        } catch {
          // Keep safe fallback message
        }
        setErrorMessage(message);
        pushToast({ title: "PDF export failed", description: message, tone: "error" });
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const filenameMatch = /filename="?([^"]+)"?/i.exec(disposition);
      const filename = filenameMatch?.[1] || `wattwise-energy-report-${preset}.pdf`;

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);

      setLastDownloadedFile(filename);
      pushToast({
        title: "PDF report downloaded",
        description: filename,
        tone: "success",
      });
    } catch {
      const message = "Network error while downloading PDF report.";
      setErrorMessage(message);
      pushToast({ title: "Download failed", description: message, tone: "error" });
    } finally {
      setDownloading(false);
    }
  }

  const primaryExpenseSummary =
    report.analytics.summary.currencyTotals.length === 0
      ? "—"
      : report.analytics.summary.currencyTotals
          .map((c) => formatCurrency(c.totalAmount, c.currency))
          .join(" / ");

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <ErrorState
          title="Report configuration or generation issue"
          description={errorMessage}
        />
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText
                className="h-5 w-5 text-[var(--ww-accent)]"
                aria-hidden="true"
              />
              Configure PDF Report
            </CardTitle>
            <CardDescription>
              Select billing period, sections, and forecast options. Exports contain only your authorized account data.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleRefreshPreview}
              disabled={previewLoading || downloading}
            >
              {previewLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              {previewLoading ? "Refreshing..." : "Refresh Preview"}
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={previewLoading || downloading}
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              {downloading ? "Generating PDF..." : "Download PDF Report"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="report-preset"
                className="block text-xs font-medium text-[var(--ww-text-muted)]"
              >
                Reporting period
              </label>
              <Select
                id="report-preset"
                aria-label="Reporting period"
                value={preset}
                onChange={(e) => setPreset(e.target.value as AnalyticsPreset)}
              >
                {PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-target-days"
                className="block text-xs font-medium text-[var(--ww-text-muted)]"
              >
                Forecast horizon (estimate)
              </label>
              <Select
                id="report-target-days"
                aria-label="Forecast horizon"
                value={targetDays}
                onChange={(e) => setTargetDays(Number(e.target.value))}
              >
                <option value={30}>Next 30 days</option>
                <option value={60}>Next 60 days</option>
                <option value={90}>Next 90 days</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-tariff"
                className="block text-xs font-medium text-[var(--ww-text-muted)]"
              >
                Tariff profile for estimated cost
              </label>
              <Select
                id="report-tariff"
                aria-label="Tariff profile for estimated cost"
                value={tariffId}
                onChange={(e) => setTariffId(e.target.value)}
              >
                <option value="">
                  {report.forecast.availableTariffs.length > 0
                    ? "Use default tariff"
                    : "No tariff configured"}
                </option>
                {report.forecast.availableTariffs.map((tariff) => (
                  <option key={tariff.id} value={tariff.id}>
                    {tariff.name} ({tariff.currency}, {tariff.slab_mode})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {preset === "custom" ? (
            <div className="grid gap-4 rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="report-from-date"
                  className="block text-xs font-medium text-[var(--ww-text-muted)]"
                >
                  Start date (YYYY-MM-DD)
                </label>
                <Input
                  id="report-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="report-to-date"
                  className="block text-xs font-medium text-[var(--ww-text-muted)]"
                >
                  End date (YYYY-MM-DD)
                </label>
                <Input
                  id="report-to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <fieldset className="space-y-3">
            <legend className="text-xs font-medium uppercase tracking-wider text-[var(--ww-text-muted)]">
              Report Sections
            </legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {REPORT_SECTIONS.map((section) => {
                const checked = selectedSections.includes(section);
                const meta = REPORT_SECTION_LABELS[section];
                return (
                  <label
                    key={section}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-3 text-sm transition-colors hover:border-[var(--ww-accent)]/60"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSection(section)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--ww-accent)]"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-[var(--ww-text)]">
                          {meta.label}
                        </span>
                        {section === "forecast" ? (
                          <Badge variant="info">Estimate</Badge>
                        ) : null}
                        {section === "ai_commentary" ? (
                          <Badge variant="warning">AI Label</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--ww-text-muted)]">
                        {meta.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {lastDownloadedFile ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-[var(--ww-success)]/40 bg-[var(--ww-success)]/10 px-3 py-2 text-xs text-[var(--ww-text)]"
            >
              <ShieldCheck
                className="h-4 w-4 text-[#4ade80]"
                aria-hidden="true"
              />
              <span>
                Latest exported file: <strong>{lastDownloadedFile}</strong>
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Verified Bills in Scope"
          value={String(report.analytics.summary.verifiedBillCount)}
          caption={`${report.rangeLabel}`}
          icon={<FileText className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Verified Consumption"
          value={formatKwh(report.analytics.summary.totalKwh)}
          caption={
            report.analytics.summary.weightedDailyAverageKwh !== null
              ? `${report.analytics.summary.weightedDailyAverageKwh} kWh/day weighted avg`
              : "No daily average yet"
          }
          icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Actual Billed Total"
          value={primaryExpenseSummary}
          caption="Actual bill values only"
        />
        <MetricCard
          label="Anomalies in Scope"
          value={String(report.anomalies.items.length)}
          caption={`${report.anomalies.openCount} open alerts`}
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          badge={
            report.anomalies.openCount > 0 ? (
              <Badge variant="warning">Open</Badge>
            ) : (
              <Badge variant="success">Clear</Badge>
            )
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />
            Trust & Labeling Preview
          </CardTitle>
          <CardDescription>
            Actual verified data, statistical estimates, and optional AI commentary stay clearly separated inside the generated PDF.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[var(--ww-text-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Verified Bills</Badge>
            <span>
              {report.analytics.summary.verifiedBillCount} verified records included;{" "}
              {report.analytics.summary.excludedUnverifiedCount} unverified uploads excluded.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">Estimate</Badge>
            <span>
              {report.forecast.forecast.ready
                ? `Forecast predicts ${formatKwh(report.forecast.forecast.predictedKwh)} (${formatKwh(report.forecast.forecast.lowerBoundKwh)} – ${formatKwh(report.forecast.forecast.upperBoundKwh)}) over ${report.forecast.forecast.targetDays} days.${
                    report.forecast.estimatedCost
                      ? ` Estimated tariff cost: ${formatCurrency(report.forecast.estimatedCost.predicted.estimatedTotal, report.forecast.estimatedCost.predicted.currency)}.`
                      : ""
                  }`
                : report.forecast.forecast.message}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">AI-Generated (Optional)</Badge>
            <span>
              {selectedSections.includes("ai_commentary")
                ? "AI Summary Commentary is selected and will be marked [AI-GENERATED COMMENTARY - INFORMATIONAL ONLY] in the PDF."
                : "AI Summary Commentary is currently excluded. Enable it above if you want a plain-language summary alongside deterministic figures."}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
