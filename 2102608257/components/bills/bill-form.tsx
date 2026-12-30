"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { ErrorState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import type { DuplicateBillWarning } from "@/lib/billing/bill-service";
import { formatCurrency, formatKwh } from "@/lib/billing/money";
import {
  SAMPLE_BILL_PRESETS,
  type SampleBillPreset,
} from "@/lib/demo/sample-presets";
import { SUPPORTED_CURRENCIES } from "@/lib/validation/auth";
import { billInputSchema } from "@/lib/validation/bills";
import type { BillRow } from "@/types/database";

export interface BillFormProps {
  mode: "create" | "edit";
  defaultCurrency?: string;
  initialBill?: BillRow;
  onSuccess?: (result: {
    bill: BillRow;
    warnings: DuplicateBillWarning[];
  }) => void;
  onCancel?: () => void;
}

export function BillForm({
  mode,
  defaultCurrency = "INR",
  initialBill,
  onSuccess,
  onCancel,
}: BillFormProps) {
  const { pushToast } = useToast();

  const [providerName, setProviderName] = React.useState(
    initialBill?.provider_name ?? "",
  );
  const [periodStart, setPeriodStart] = React.useState(
    initialBill?.billing_period_start ?? "",
  );
  const [periodEnd, setPeriodEnd] = React.useState(
    initialBill?.billing_period_end ?? "",
  );
  const [unitsKwh, setUnitsKwh] = React.useState(
    initialBill ? String(initialBill.units_consumed_kwh) : "",
  );
  const [totalAmount, setTotalAmount] = React.useState(
    initialBill ? String(initialBill.total_amount) : "",
  );
  const [currency, setCurrency] = React.useState(
    initialBill?.currency ?? defaultCurrency,
  );
  const [prevReading, setPrevReading] = React.useState(
    initialBill?.previous_meter_reading !== null &&
      initialBill?.previous_meter_reading !== undefined
      ? String(initialBill.previous_meter_reading)
      : "",
  );
  const [currReading, setCurrReading] = React.useState(
    initialBill?.current_meter_reading !== null &&
      initialBill?.current_meter_reading !== undefined
      ? String(initialBill.current_meter_reading)
      : "",
  );
  const [dueDate, setDueDate] = React.useState(initialBill?.due_date ?? "");
  const [notes, setNotes] = React.useState(initialBill?.notes ?? "");

  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {},
  );
  const [formError, setFormError] = React.useState<string | null>(null);
  const [warnings, setWarnings] = React.useState<DuplicateBillWarning[]>([]);
  const [pending, setPending] = React.useState(false);

  const currencyOptions = React.useMemo(() => {
    const set = new Set<string>(SUPPORTED_CURRENCIES);
    if (currency) set.add(currency);
    return Array.from(set);
  }, [currency]);

  function applySampleBill(preset: SampleBillPreset) {
    setFieldErrors({});
    setFormError(null);
    setProviderName(preset.provider_name);
    setPeriodStart(preset.billing_period_start);
    setPeriodEnd(preset.billing_period_end);
    setUnitsKwh(String(preset.units_consumed_kwh));
    setTotalAmount(String(preset.total_amount));
    setCurrency(preset.currency);
    setPrevReading(String(preset.previous_meter_reading));
    setCurrReading(String(preset.current_meter_reading));
    setDueDate(preset.due_date);
    setNotes(preset.notes);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setWarnings([]);

    const payload = {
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

    const parsed = billInputSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please fix the highlighted bill fields.");
      return;
    }

    setPending(true);
    try {
      const url =
        mode === "create"
          ? "/api/v1/bills"
          : `/api/v1/bills/${initialBill?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const body = (await response.json()) as {
        bill?: BillRow;
        warnings?: DuplicateBillWarning[];
        error?: {
          message?: string;
          details?: Array<{ field: string; message: string }>;
        };
      };

      if (!response.ok || !body.bill) {
        const nextErrors: Record<string, string> = {};
        for (const detail of body.error?.details ?? []) {
          if (detail.field && !nextErrors[detail.field]) {
            nextErrors[detail.field] = detail.message;
          }
        }
        setFieldErrors(nextErrors);
        const msg = body.error?.message ?? "Unable to save bill.";
        setFormError(msg);
        pushToast({ title: "Bill not saved", description: msg, tone: "error" });
        return;
      }

      const returnedWarnings = body.warnings ?? [];
      setWarnings(returnedWarnings);

      pushToast({
        title: mode === "create" ? "Bill added" : "Bill updated",
        description:
          returnedWarnings.length > 0
            ? "Saved with potential duplicate warning."
            : `${body.bill.provider_name} · ${formatKwh(body.bill.units_consumed_kwh)}`,
        tone: returnedWarnings.length > 0 ? "warning" : "success",
      });

      if (mode === "create") {
        setProviderName("");
        setPeriodStart("");
        setPeriodEnd("");
        setUnitsKwh("");
        setTotalAmount("");
        setPrevReading("");
        setCurrReading("");
        setDueDate("");
        setNotes("");
      }

      onSuccess?.({ bill: body.bill, warnings: returnedWarnings });
    } catch {
      const msg = "Network error while saving bill. Please try again.";
      setFormError(msg);
      pushToast({ title: "Network error", description: msg, tone: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {formError ? (
        <ErrorState title="Validation error" description={formError} />
      ) : null}

      {warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-sm text-[var(--ww-text)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <p className="font-medium">Possible duplicate bill detected</p>
              <p className="text-xs text-[var(--ww-text-muted)]">
                Your bill was saved rather than overwriting existing records.
                Review overlapping bills below:
              </p>
              <ul className="space-y-1 text-xs">
                {warnings.map((w) => (
                  <li key={w.existingBillId}>
                    <Link
                      href={`/bills/${w.existingBillId}`}
                      className="font-medium text-[var(--ww-accent)] hover:underline"
                    >
                      {w.providerName} ({w.billingPeriodStart} to{" "}
                      {w.billingPeriodEnd} · {formatKwh(w.unitsConsumedKwh)} ·{" "}
                      {formatCurrency(w.totalAmount, w.currency)})
                    </Link>{" "}
                    — {w.reason}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      {mode === "create" ? (
        <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-3">
          <p className="text-xs font-medium text-[var(--ww-text-muted)]">
            Quick-fill sample entries (editable before saving):
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_BILL_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applySampleBill(preset)}
                disabled={pending}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="bill-provider"
          label="Electricity provider"
          required
          error={fieldErrors.provider_name}
        >
          <Input
            name="provider_name"
            type="text"
            value={providerName}
            onChange={(e) => setProviderName(e.target.value)}
            disabled={pending}
            placeholder="e.g. BESCOM, Tata Power, PG&E"
          />
        </FormField>

        <FormField
          id="bill-currency"
          label="Bill currency"
          required
          error={fieldErrors.currency}
        >
          <Select
            name="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            disabled={pending}
          >
            {currencyOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="bill-period-start"
          label="Billing period start"
          required
          error={fieldErrors.billing_period_start}
        >
          <Input
            name="billing_period_start"
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            disabled={pending}
          />
        </FormField>

        <FormField
          id="bill-period-end"
          label="Billing period end"
          required
          error={fieldErrors.billing_period_end}
        >
          <Input
            name="billing_period_end"
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            disabled={pending}
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="bill-kwh"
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
            disabled={pending}
            placeholder="e.g. 320"
            className="tabular-nums"
          />
        </FormField>

        <FormField
          id="bill-amount"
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
            disabled={pending}
            placeholder="e.g. 2450.00"
            className="tabular-nums"
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id="bill-prev-reading"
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
            disabled={pending}
            className="tabular-nums"
          />
        </FormField>

        <FormField
          id="bill-curr-reading"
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
            disabled={pending}
            className="tabular-nums"
          />
        </FormField>

        <FormField
          id="bill-due-date"
          label="Due date"
          optionalLabel="Optional"
          error={fieldErrors.due_date}
        >
          <Input
            name="due_date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            disabled={pending}
          />
        </FormField>
      </div>

      <FormField
        id="bill-notes"
        label="Notes"
        optionalLabel="Optional"
        error={fieldErrors.notes}
      >
        <Textarea
          name="notes"
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={pending}
          placeholder="Optional tariff note, meter note, or seasonal context"
        />
      </FormField>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending
            ? mode === "create"
              ? "Saving bill..."
              : "Updating bill..."
            : mode === "create"
              ? "Save manual bill"
              : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
