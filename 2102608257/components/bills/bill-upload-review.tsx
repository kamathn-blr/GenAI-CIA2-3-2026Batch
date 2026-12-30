"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { LazyImage } from "@/components/shared/lazy-image";
import {
  ErrorState,
  SuccessBanner,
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
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import type { DuplicateBillWarning } from "@/lib/billing/bill-service";
import type { ParsedExtractionRecord } from "@/lib/extraction/extraction-service";
import {
  getFieldConfidenceBadge,
  type ExtractedFieldKey,
} from "@/lib/extraction/schema";
import { MAX_UPLOAD_BYTES } from "@/lib/extraction/upload-validation";
import { SUPPORTED_CURRENCIES } from "@/lib/validation/auth";
import { billInputSchema } from "@/lib/validation/bills";
import type { BillRow } from "@/types/database";

export interface BillUploadReviewProps {
  preferredCurrency: string;
  initialExtractions: ParsedExtractionRecord[];
}

function ConfidenceTag({
  value,
  score,
}: {
  value: unknown;
  score: number;
}) {
  const status = getFieldConfidenceBadge(value, score);
  if (status === "missing") {
    return <Badge variant="warning">Missing</Badge>;
  }
  if (status === "uncertain") {
    return <Badge variant="warning">Uncertain — verify</Badge>;
  }
  return <Badge variant="success">High confidence</Badge>;
}

export function BillUploadReview({
  preferredCurrency,
  initialExtractions,
}: BillUploadReviewProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const initialActive =
    initialExtractions.find((e) => e.status !== "confirmed") ?? null;

  const [extractions, setExtractions] =
    React.useState<ParsedExtractionRecord[]>(initialExtractions);
  const [activeExtraction, setActiveExtraction] =
    React.useState<ParsedExtractionRecord | null>(initialActive);

  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = React.useState<string | null>(null);
  const [retrying, setRetrying] = React.useState(false);

  React.useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);
  const [confirming, setConfirming] = React.useState(false);
  const [discarding, setDiscarding] = React.useState(false);

  // Editable review form state
  const [providerName, setProviderName] = React.useState(
    initialActive?.fields.provider_name ?? "",
  );
  const [periodStart, setPeriodStart] = React.useState(
    initialActive?.fields.billing_period_start ?? "",
  );
  const [periodEnd, setPeriodEnd] = React.useState(
    initialActive?.fields.billing_period_end ?? "",
  );
  const [unitsKwh, setUnitsKwh] = React.useState(
    initialActive?.fields.units_consumed_kwh !== null &&
      initialActive?.fields.units_consumed_kwh !== undefined
      ? String(initialActive.fields.units_consumed_kwh)
      : "",
  );
  const [totalAmount, setTotalAmount] = React.useState(
    initialActive?.fields.total_amount !== null &&
      initialActive?.fields.total_amount !== undefined
      ? String(initialActive.fields.total_amount)
      : "",
  );
  const [currency, setCurrency] = React.useState(
    initialActive?.fields.currency ?? preferredCurrency,
  );
  const [prevReading, setPrevReading] = React.useState(
    initialActive?.fields.previous_meter_reading !== null &&
      initialActive?.fields.previous_meter_reading !== undefined
      ? String(initialActive.fields.previous_meter_reading)
      : "",
  );
  const [currReading, setCurrReading] = React.useState(
    initialActive?.fields.current_meter_reading !== null &&
      initialActive?.fields.current_meter_reading !== undefined
      ? String(initialActive.fields.current_meter_reading)
      : "",
  );
  const [dueDate, setDueDate] = React.useState(
    initialActive?.fields.due_date ?? "",
  );
  const [notes, setNotes] = React.useState(initialActive?.fields.notes ?? "");

  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [confirmedResult, setConfirmedResult] = React.useState<{
    bill: BillRow;
    warnings: DuplicateBillWarning[];
  } | null>(null);

  const syncFormFromExtraction = React.useCallback(
    (record: ParsedExtractionRecord | null) => {
      if (!record) return;
      const f = record.fields;
      setProviderName(f.provider_name ?? "");
      setPeriodStart(f.billing_period_start ?? "");
      setPeriodEnd(f.billing_period_end ?? "");
      setUnitsKwh(
        f.units_consumed_kwh !== null ? String(f.units_consumed_kwh) : "",
      );
      setTotalAmount(f.total_amount !== null ? String(f.total_amount) : "");
      setCurrency(f.currency ?? preferredCurrency);
      setPrevReading(
        f.previous_meter_reading !== null
          ? String(f.previous_meter_reading)
          : "",
      );
      setCurrReading(
        f.current_meter_reading !== null ? String(f.current_meter_reading) : "",
      );
      setDueDate(f.due_date ?? "");
      setNotes(f.notes ?? "");
      setFieldErrors({});
      setReviewError(null);
      setConfirmedResult(null);
    },
    [preferredCurrency],
  );

  const selectExtractionForReview = React.useCallback(
    (record: ParsedExtractionRecord | null) => {
      setActiveExtraction(record);
      syncFormFromExtraction(record);
    },
    [syncFormFromExtraction],
  );

  const currencyOptions = React.useMemo(() => {
    const set = new Set<string>(SUPPORTED_CURRENCIES);
    if (currency) set.add(currency);
    return Array.from(set);
  }, [currency]);

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setUploadError(null);
    setConfirmedResult(null);

    if (file.size === 0) {
      setUploadError("Selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("File exceeds the 10 MB upload limit.");
      return;
    }

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    if (file.type.startsWith("image/") && typeof URL.createObjectURL === "function") {
      setImagePreviewUrl(URL.createObjectURL(file));
    } else {
      setImagePreviewUrl(null);
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/v1/extractions", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as {
        extraction?: ParsedExtractionRecord;
        error?: { message?: string };
      };

      if (!response.ok || !body.extraction) {
        const msg = body.error?.message ?? "Unable to upload and parse bill.";
        setUploadError(msg);
        pushToast({
          title: "Upload failed",
          description: msg,
          tone: "error",
        });
        return;
      }

      const extraction = body.extraction;
      setExtractions((prev) => [extraction, ...prev]);
      selectExtractionForReview(extraction);
      pushToast({
        title: "Document processed",
        description: "Review and confirm extracted fields before saving.",
        tone: extraction.status === "failed" ? "warning" : "info",
      });
    } catch {
      const msg = "Network error while uploading document.";
      setUploadError(msg);
      pushToast({ title: "Network error", description: msg, tone: "error" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleRetry() {
    if (!activeExtraction) return;
    setRetrying(true);
    setReviewError(null);
    try {
      const response = await fetch(
        `/api/v1/extractions/${activeExtraction.id}/retry`,
        { method: "POST" },
      );
      const body = (await response.json()) as {
        extraction?: ParsedExtractionRecord;
        error?: { message?: string };
      };
      if (!response.ok || !body.extraction) {
        const msg = body.error?.message ?? "Unable to retry extraction.";
        setReviewError(msg);
        return;
      }
      setExtractions((prev) =>
        prev.map((e) => (e.id === body.extraction!.id ? body.extraction! : e)),
      );
      selectExtractionForReview(body.extraction);
      pushToast({
        title: "Extraction retried",
        description: "Check updated field values below.",
        tone: "info",
      });
    } catch {
      setReviewError("Network error while retrying extraction.");
    } finally {
      setRetrying(false);
    }
  }

  async function handleDiscard() {
    if (!activeExtraction) return;
    setDiscarding(true);
    setReviewError(null);
    try {
      const response = await fetch(
        `/api/v1/extractions/${activeExtraction.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const body = (await response.json()) as {
          error?: { message?: string };
        };
        setReviewError(body.error?.message ?? "Unable to discard extraction.");
        return;
      }

      const remaining = extractions.filter(
        (e) => e.id !== activeExtraction.id,
      );
      setExtractions(remaining);
      selectExtractionForReview(
        remaining.find((e) => e.status !== "confirmed") ?? null,
      );
      pushToast({
        title: "Draft discarded",
        description: "Uploaded file and unconfirmed extraction removed.",
        tone: "info",
      });
    } catch {
      setReviewError("Network error while discarding draft.");
    } finally {
      setDiscarding(false);
    }
  }

  async function handleConfirmSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeExtraction) return;
    setFieldErrors({});
    setReviewError(null);

    const candidate = {
      provider_name: providerName,
      billing_period_start: periodStart,
      billing_period_end: periodEnd,
      units_consumed_kwh: unitsKwh,
      total_amount: totalAmount,
      currency,
      previous_meter_reading: prevReading,
      current_meter_reading: currReading,
      due_date: dueDate,
      notes,
    };

    const parsed = billInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setReviewError(
        "Please complete or correct the highlighted fields before confirming.",
      );
      return;
    }

    setConfirming(true);
    try {
      const response = await fetch(
        `/api/v1/extractions/${activeExtraction.id}/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );

      const body = (await response.json()) as {
        bill?: BillRow;
        extraction?: ParsedExtractionRecord;
        warnings?: DuplicateBillWarning[];
        error?: {
          message?: string;
          details?: Array<{ field: string; message: string }>;
        };
      };

      if (!response.ok || !body.bill || !body.extraction) {
        const nextErrors: Record<string, string> = {};
        for (const d of body.error?.details ?? []) {
          if (d.field && !nextErrors[d.field]) {
            nextErrors[d.field] = d.message;
          }
        }
        setFieldErrors(nextErrors);
        setReviewError(body.error?.message ?? "Unable to confirm bill.");
        return;
      }

      setExtractions((prev) =>
        prev.map((e) => (e.id === body.extraction!.id ? body.extraction! : e)),
      );
      setConfirmedResult({
        bill: body.bill,
        warnings: body.warnings ?? [],
      });
      pushToast({
        title: "Verified bill saved",
        description: `${body.bill.provider_name} · ${body.bill.units_consumed_kwh} kWh`,
        tone: (body.warnings?.length ?? 0) > 0 ? "warning" : "success",
      });
      router.refresh();
    } catch {
      setReviewError("Network error while confirming bill.");
    } finally {
      setConfirming(false);
    }
  }

  const conf = (key: ExtractedFieldKey) =>
    activeExtraction?.confidence[key] ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/bills"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ww-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to bills
        </Link>
        <Link
          href="/bills"
          className="text-xs font-medium text-[var(--ww-text-muted)] hover:text-[var(--ww-text)] hover:underline"
        >
          Prefer manual entry? Add manually on Bills page
        </Link>
      </div>

      {/* Upload Dropzone */}
      <Card>
        <CardHeader>
          <CardTitle>Upload electricity bill document</CardTitle>
          <CardDescription>
            Accepted formats: PDF, JPEG, and PNG (up to 10 MB). Extracted fields
            always require your review before becoming a verified bill.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {uploadError ? (
            <ErrorState title="Upload rejected" description={uploadError} />
          ) : null}

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!uploading) {
                void handleFileSelected(e.dataTransfer.files?.[0] ?? null);
              }
            }}
            className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--ww-bg)]/60 px-6 py-10 text-center"
          >
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] text-[var(--ww-accent)]">
              {uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <FileUp className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <p className="text-sm font-medium text-[var(--ww-text)]">
              {uploading
                ? "Uploading securely and parsing document..."
                : "Drag and drop your PDF, JPEG, or PNG bill here"}
            </p>
            <p className="mt-1 text-xs text-[var(--ww-text-muted)]">
              Stored privately under your account. Never verified without your confirmation.
            </p>
            <input
              ref={fileInputRef}
              id="bill-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="sr-only"
              disabled={uploading}
              onChange={(e) =>
                void handleFileSelected(e.target.files?.[0] ?? null)
              }
            />
            <Button
              type="button"
              variant="secondary"
              className="mt-4"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? "Processing..." : "Select bill file"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Confirmed Banner */}
      {confirmedResult ? (
        <div className="space-y-3">
          <SuccessBanner
            title="Verified bill created from uploaded document"
            description={`${confirmedResult.bill.provider_name} (${confirmedResult.bill.billing_period_start} to ${confirmedResult.bill.billing_period_end}) is now verified.`}
          />
          {confirmedResult.warnings.length > 0 ? (
            <div
              role="status"
              className="rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-xs text-[var(--ww-text)]"
            >
              Possible duplicate detected: {confirmedResult.warnings[0]?.reason}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/bills/${confirmedResult.bill.id}`}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-foreground)] hover:bg-[var(--ww-lime-hover)]"
            >
              View verified bill
            </Link>
            <Link
              href="/bills"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--border)] px-4 text-sm font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
            >
              Go to bill history
            </Link>
          </div>
        </div>
      ) : null}

      {/* Review & Confirm Form */}
      {activeExtraction && activeExtraction.status !== "confirmed" && !confirmedResult ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Review extracted bill</CardTitle>
                <Badge
                  variant={
                    activeExtraction.status === "failed" ? "critical" : "warning"
                  }
                >
                  {activeExtraction.status === "failed"
                    ? "Extraction failed — manual entry"
                    : "Needs review"}
                </Badge>
              </div>
              <CardDescription>
                File: {activeExtraction.original_filename} · Parser:{" "}
                {activeExtraction.parser_name ?? "pending"}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={retrying || confirming || discarding}
                onClick={() => void handleRetry()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {retrying ? "Retrying..." : "Retry extraction"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={retrying || confirming || discarding}
                onClick={() => void handleDiscard()}
              >
                <Trash2 className="h-3.5 w-3.5 text-[#f87171]" aria-hidden="true" />
                {discarding ? "Discarding..." : "Discard"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {activeExtraction.safe_error_message ||
            activeExtraction.warnings.length > 0 ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-xs text-[var(--ww-text)]"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  {activeExtraction.safe_error_message ? (
                    <p className="font-medium">
                      {activeExtraction.safe_error_message}
                    </p>
                  ) : null}
                  {activeExtraction.warnings.map((w, idx) => (
                    <p key={idx} className="text-[var(--ww-text-muted)]">
                      {w}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}

            {reviewError ? (
              <ErrorState title="Review check failed" description={reviewError} />
            ) : null}

            {imagePreviewUrl ? (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-3">
                <p className="mb-2 text-xs font-medium text-[var(--ww-text-muted)]">
                  Document preview
                </p>
                <LazyImage
                  src={imagePreviewUrl}
                  alt="Uploaded electricity bill preview"
                  className="max-h-72 w-auto rounded-lg object-contain"
                />
              </div>
            ) : null}

            <form onSubmit={handleConfirmSubmit} className="space-y-5" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      Provider confidence
                    </span>
                    <ConfidenceTag
                      value={providerName}
                      score={conf("provider_name")}
                    />
                  </div>
                  <FormField
                    id="review-provider"
                    label="Electricity provider"
                    required
                    error={fieldErrors.provider_name}
                  >
                    <Input
                      name="provider_name"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                      disabled={confirming}
                    />
                  </FormField>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      Currency confidence
                    </span>
                    <ConfidenceTag value={currency} score={conf("currency")} />
                  </div>
                  <FormField
                    id="review-currency"
                    label="Bill currency"
                    required
                    error={fieldErrors.currency}
                  >
                    <Select
                      name="currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      disabled={confirming}
                    >
                      {currencyOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      Start date confidence
                    </span>
                    <ConfidenceTag
                      value={periodStart}
                      score={conf("billing_period_start")}
                    />
                  </div>
                  <FormField
                    id="review-period-start"
                    label="Billing period start"
                    required
                    error={fieldErrors.billing_period_start}
                  >
                    <Input
                      name="billing_period_start"
                      type="date"
                      value={periodStart}
                      onChange={(e) => setPeriodStart(e.target.value)}
                      disabled={confirming}
                    />
                  </FormField>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      End date confidence
                    </span>
                    <ConfidenceTag
                      value={periodEnd}
                      score={conf("billing_period_end")}
                    />
                  </div>
                  <FormField
                    id="review-period-end"
                    label="Billing period end"
                    required
                    error={fieldErrors.billing_period_end}
                  >
                    <Input
                      name="billing_period_end"
                      type="date"
                      value={periodEnd}
                      onChange={(e) => setPeriodEnd(e.target.value)}
                      disabled={confirming}
                    />
                  </FormField>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      kWh confidence
                    </span>
                    <ConfidenceTag
                      value={unitsKwh}
                      score={conf("units_consumed_kwh")}
                    />
                  </div>
                  <FormField
                    id="review-kwh"
                    label="Units consumed (kWh)"
                    required
                    error={fieldErrors.units_consumed_kwh}
                  >
                    <Input
                      name="units_consumed_kwh"
                      type="number"
                      min="0"
                      step="0.001"
                      value={unitsKwh}
                      onChange={(e) => setUnitsKwh(e.target.value)}
                      disabled={confirming}
                      className="tabular-nums"
                    />
                  </FormField>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--ww-text-muted)]">
                      Amount confidence
                    </span>
                    <ConfidenceTag
                      value={totalAmount}
                      score={conf("total_amount")}
                    />
                  </div>
                  <FormField
                    id="review-amount"
                    label={`Total billed amount (${currency})`}
                    required
                    error={fieldErrors.total_amount}
                  >
                    <Input
                      name="total_amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      disabled={confirming}
                      className="tabular-nums"
                    />
                  </FormField>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  id="review-prev-reading"
                  label="Previous meter reading"
                  optionalLabel="Optional"
                  error={fieldErrors.previous_meter_reading}
                >
                  <Input
                    name="previous_meter_reading"
                    type="number"
                    min="0"
                    step="0.001"
                    value={prevReading}
                    onChange={(e) => setPrevReading(e.target.value)}
                    disabled={confirming}
                    className="tabular-nums"
                  />
                </FormField>

                <FormField
                  id="review-curr-reading"
                  label="Current meter reading"
                  optionalLabel="Optional"
                  error={fieldErrors.current_meter_reading}
                >
                  <Input
                    name="current_meter_reading"
                    type="number"
                    min="0"
                    step="0.001"
                    value={currReading}
                    onChange={(e) => setCurrReading(e.target.value)}
                    disabled={confirming}
                    className="tabular-nums"
                  />
                </FormField>

                <FormField
                  id="review-due-date"
                  label="Due date"
                  optionalLabel="Optional"
                  error={fieldErrors.due_date}
                >
                  <Input
                    name="due_date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    disabled={confirming}
                  />
                </FormField>
              </div>

              <FormField
                id="review-notes"
                label="Notes"
                optionalLabel="Optional"
                error={fieldErrors.notes}
              >
                <Textarea
                  name="notes"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={confirming}
                />
              </FormField>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link
                  href="/bills"
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--border)] px-4 text-sm font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]"
                >
                  Enter manually instead
                </Link>
                <Button type="submit" disabled={confirming}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {confirming
                    ? "Confirming..."
                    : "Confirm and save verified bill"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Pending extractions list */}
      {extractions.filter((e) => e.status !== "confirmed").length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Pending document reviews</CardTitle>
            <CardDescription>
              Unconfirmed uploads remain draft until you review and confirm them.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {extractions
              .filter((e) => e.status !== "confirmed")
              .map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--ww-text)]">
                      {item.original_filename}
                    </p>
                    <p className="text-xs text-[var(--ww-text-muted)]">
                      Status: {item.status} · Confidence:{" "}
                      {Math.round(item.overall_confidence * 100)}%
                    </p>
                  </div>
                  <Button
                    variant={
                      activeExtraction?.id === item.id ? "secondary" : "outline"
                    }
                    size="sm"
                    onClick={() => selectExtractionForReview(item)}
                  >
                    {activeExtraction?.id === item.id
                      ? "Reviewing"
                      : "Review"}
                  </Button>
                </div>
              ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
