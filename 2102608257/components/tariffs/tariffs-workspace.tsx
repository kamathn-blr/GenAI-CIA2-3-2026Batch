"use client";

import * as React from "react";
import {
  Calculator,
  Edit3,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  EmptyState,
  ErrorState,
} from "@/components/shared/state-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NumberOdometer } from "@/components/ui/motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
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
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/billing/money";
import {
  SAMPLE_TARIFF_PRESETS,
  type SampleTariffPreset,
} from "@/lib/demo/sample-presets";
import {
  calculateTariffCost,
  type TariffCalculationSpec,
} from "@/lib/tariffs/tariff-calculator";
import type { TariffProfileWithSlabs } from "@/lib/tariffs/tariff-service";
import { SUPPORTED_CURRENCIES } from "@/lib/validation/auth";
import { tariffProfileInputSchema } from "@/lib/validation/tariffs";
import type { TariffSlabMode } from "@/types/database";

interface EditableSlab {
  min_kwh: string;
  max_kwh: string;
  rate_per_kwh: string;
}

const DEFAULT_SLABS: EditableSlab[] = [
  { min_kwh: "0", max_kwh: "100", rate_per_kwh: "4.50" },
  { min_kwh: "100", max_kwh: "300", rate_per_kwh: "6.50" },
  { min_kwh: "300", max_kwh: "", rate_per_kwh: "8.00" },
];

export interface TariffsWorkspaceProps {
  preferredCurrency: string;
  initialTariffs: TariffProfileWithSlabs[];
  initialError?: string | null;
}

export function TariffsWorkspace({
  preferredCurrency,
  initialTariffs,
  initialError = null,
}: TariffsWorkspaceProps) {
  const { pushToast } = useToast();
  const [tariffs, setTariffs] =
    React.useState<TariffProfileWithSlabs[]>(initialTariffs);
  const [error, setError] = React.useState<string | null>(initialError);

  const [showEditor, setShowEditor] = React.useState(initialTariffs.length === 0);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const [name, setName] = React.useState("");
  const [currency, setCurrency] = React.useState(preferredCurrency);
  const [slabMode, setSlabMode] = React.useState<TariffSlabMode>("progressive");
  const [fixedCharge, setFixedCharge] = React.useState("0");
  const [additionalFlat, setAdditionalFlat] = React.useState("0");
  const [additionalPercent, setAdditionalPercent] = React.useState("0");
  const [effectiveFrom, setEffectiveFrom] = React.useState("");
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [isDefault, setIsDefault] = React.useState(initialTariffs.length === 0);
  const [slabs, setSlabs] = React.useState<EditableSlab[]>(DEFAULT_SLABS);

  const [sampleKwh, setSampleKwh] = React.useState("250");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [collapsingTariffId, setCollapsingTariffId] = React.useState<
    string | null
  >(null);

  const [deleteTarget, setDeleteTarget] =
    React.useState<TariffProfileWithSlabs | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const currencyOptions = React.useMemo(() => {
    const set = new Set<string>(SUPPORTED_CURRENCIES);
    if (currency) set.add(currency);
    return Array.from(set);
  }, [currency]);

  function resetEditor(open = false) {
    setEditingId(null);
    setName("");
    setCurrency(preferredCurrency);
    setSlabMode("progressive");
    setFixedCharge("0");
    setAdditionalFlat("0");
    setAdditionalPercent("0");
    setEffectiveFrom("");
    setEffectiveTo("");
    setIsDefault(tariffs.length === 0);
    setSlabs(DEFAULT_SLABS);
    setFormError(null);
    setShowEditor(open);
  }

  function applySampleTariff(preset: SampleTariffPreset) {
    setFormError(null);
    setName(preset.name);
    setCurrency(preset.currency);
    setSlabMode(preset.slab_mode);
    setFixedCharge(preset.fixed_charge);
    setAdditionalFlat(preset.additional_charge_flat);
    setAdditionalPercent(preset.additional_charge_percent);
    setEffectiveFrom("");
    setEffectiveTo("");
    setIsDefault(preset.is_default || tariffs.length === 0);
    setSlabs(preset.slabs.map((s) => ({ ...s })));
  }

  function startEdit(tariff: TariffProfileWithSlabs) {
    setEditingId(tariff.id);
    setName(tariff.name);
    setCurrency(tariff.currency);
    setSlabMode(tariff.slab_mode);
    setFixedCharge(String(tariff.fixed_charge));
    setAdditionalFlat(String(tariff.additional_charge_flat));
    setAdditionalPercent(String(tariff.additional_charge_percent));
    setEffectiveFrom(tariff.effective_from ?? "");
    setEffectiveTo(tariff.effective_to ?? "");
    setIsDefault(tariff.is_default);
    setSlabs(
      tariff.slabs.map((s) => ({
        min_kwh: String(s.min_kwh),
        max_kwh: s.max_kwh !== null ? String(s.max_kwh) : "",
        rate_per_kwh: String(s.rate_per_kwh),
      })),
    );
    setFormError(null);
    setShowEditor(true);
  }

  function addSlabRow() {
    setSlabs((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      const prevStart = Number(last?.min_kwh || 0);
      const suggestedBoundary = String(prevStart + 100);
      if (last && last.max_kwh === "") {
        next[next.length - 1] = { ...last, max_kwh: suggestedBoundary };
      }
      const nextMin = next[next.length - 1]?.max_kwh || suggestedBoundary;
      next.push({
        min_kwh: nextMin,
        max_kwh: "",
        rate_per_kwh: last?.rate_per_kwh || "8.00",
      });
      return next;
    });
  }

  function removeSlabRow(index: number) {
    setSlabs((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== index);
      // Ensure last slab stays open-ended
      next[next.length - 1] = { ...next[next.length - 1], max_kwh: "" };
      return next;
    });
  }

  const livePreview = React.useMemo(() => {
    const parsedSpec = tariffProfileInputSchema.safeParse({
      name: name.trim() || "Preview Tariff",
      currency,
      fixed_charge: fixedCharge || "0",
      additional_charge_flat: additionalFlat || "0",
      additional_charge_percent: additionalPercent || "0",
      slab_mode: slabMode,
      effective_from: effectiveFrom || null,
      effective_to: effectiveTo || null,
      is_default: isDefault,
      slabs,
    });

    const kwhNum = Number(sampleKwh);
    if (!parsedSpec.success || !Number.isFinite(kwhNum) || kwhNum < 0) {
      return {
        valid: false as const,
        reason: !parsedSpec.success
          ? parsedSpec.error.issues[0]?.message ?? "Fix slab configuration to preview."
          : "Enter a non-negative kWh value to preview.",
      };
    }

    const spec: TariffCalculationSpec = parsedSpec.data;
    return {
      valid: true as const,
      result: calculateTariffCost(spec, kwhNum),
    };
  }, [
    name,
    currency,
    fixedCharge,
    additionalFlat,
    additionalPercent,
    slabMode,
    effectiveFrom,
    effectiveTo,
    isDefault,
    slabs,
    sampleKwh,
  ]);

  async function refreshTariffs() {
    const res = await fetch("/api/v1/tariffs");
    const payload = (await res.json()) as {
      tariffs?: TariffProfileWithSlabs[];
      error?: { message?: string };
    };
    if (!res.ok || !payload.tariffs) {
      setError(payload.error?.message ?? "Unable to load tariff profiles.");
      return;
    }
    setTariffs(payload.tariffs);
    setError(null);
  }

  async function handleSaveTariff(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = tariffProfileInputSchema.safeParse({
      name,
      currency,
      fixed_charge: fixedCharge,
      additional_charge_flat: additionalFlat,
      additional_charge_percent: additionalPercent,
      slab_mode: slabMode,
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
      is_default: isDefault,
      slabs,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Invalid tariff configuration.",
      );
      return;
    }

    const prevTariffs = tariffs;
    const optimisticId = editingId ?? `optimistic-tariff-${Date.now()}`;
    const optimisticTariff: TariffProfileWithSlabs = {
      id: optimisticId,
      user_id: prevTariffs[0]?.user_id ?? "",
      name: parsed.data.name,
      currency: parsed.data.currency,
      fixed_charge: parsed.data.fixed_charge,
      additional_charge_flat: parsed.data.additional_charge_flat,
      additional_charge_percent: parsed.data.additional_charge_percent,
      slab_mode: parsed.data.slab_mode,
      effective_from: parsed.data.effective_from,
      effective_to: parsed.data.effective_to,
      is_default: parsed.data.is_default,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      slabs: parsed.data.slabs.map((slab, idx) => ({
        id: `optimistic-slab-${idx}`,
        tariff_profile_id: optimisticId,
        min_kwh: slab.min_kwh,
        max_kwh: slab.max_kwh,
        rate_per_kwh: slab.rate_per_kwh,
        sort_order: idx,
        created_at: new Date().toISOString(),
      })),
    };

    // Optimistic UI: insert/update tariff card immediately before server responds
    setTariffs((prev) => {
      const normalized = parsed.data.is_default
        ? prev.map((item) => ({ ...item, is_default: false }))
        : prev;
      if (editingId) {
        return normalized.map((item) =>
          item.id === editingId ? optimisticTariff : item,
        );
      }
      return [optimisticTariff, ...normalized];
    });
    setSaving(true);

    try {
      const url = editingId
        ? `/api/v1/tariffs/${editingId}`
        : "/api/v1/tariffs";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await res.json()) as {
        tariff?: TariffProfileWithSlabs;
        error?: { message?: string; details?: Array<{ message: string }> };
      };

      if (!res.ok || !body.tariff) {
        setTariffs(prevTariffs);
        const msg =
          body.error?.details?.[0]?.message ??
          body.error?.message ??
          "Could not save tariff.";
        setFormError(msg);
        return;
      }

      setTariffs((prev) =>
        prev.map((item) => (item.id === optimisticId ? body.tariff! : item)),
      );
      pushToast({
        title: editingId ? "Tariff updated" : "Tariff created",
        description: `${body.tariff.name} (${body.tariff.currency})`,
        tone: "success",
      });
      resetEditor(false);
    } catch {
      setTariffs(prevTariffs);
      setFormError("Network error while saving tariff profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const prevTariffs = tariffs;

    // Optimistic UI: close confirm dialog and collapse card immediately
    setDeleteTarget(null);
    setCollapsingTariffId(target.id);
    setDeleting(true);

    const removeTimer = window.setTimeout(() => {
      setTariffs((prev) => prev.filter((item) => item.id !== target.id));
      setCollapsingTariffId(null);
    }, 220);

    try {
      const res = await fetch(`/api/v1/tariffs/${target.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        window.clearTimeout(removeTimer);
        setCollapsingTariffId(null);
        setTariffs(prevTariffs);
        pushToast({ title: "Could not delete tariff", tone: "error" });
        return;
      }
      pushToast({
        title: "Tariff deleted",
        description: target.name,
        tone: "success",
      });
    } catch {
      window.clearTimeout(removeTimer);
      setCollapsingTariffId(null);
      setTariffs(prevTariffs);
      pushToast({ title: "Network error", tone: "error" });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--ww-text-muted)]">
          WattWise never assumes an official utility tariff. Configure your own
          slabs, fixed charges, and currency to estimate forecast costs.
        </p>
        <Button
          onClick={() =>
            showEditor ? resetEditor(false) : resetEditor(true)
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showEditor ? "Close editor" : "New tariff profile"}
        </Button>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void refreshTariffs()} />
      ) : null}

      {showEditor ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Tariff Form */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>
                {editingId ? "Edit tariff profile" : "Create tariff profile"}
              </CardTitle>
              <CardDescription>
                Define contiguous energy slabs starting at 0 kWh with an
                open-ended final slab.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveTariff} className="space-y-5" noValidate>
                {!editingId ? (
                  <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-3">
                    <p className="text-xs font-medium text-[var(--ww-text-muted)]">
                      Quick-fill sample tariff presets:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {SAMPLE_TARIFF_PRESETS.map((preset) => (
                        <Button
                          key={preset.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => applySampleTariff(preset)}
                          disabled={saving}
                        >
                          {preset.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {formError ? (
                  <ErrorState
                    title="Invalid tariff configuration"
                    description={formError}
                  />
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="tariff-name" label="Tariff profile name" required>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Home LT-2 Domestic"
                    />
                  </FormField>

                  <FormField id="tariff-currency" label="Currency" required>
                    <Select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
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
                    id="tariff-slab-mode"
                    label="Slab calculation mode"
                    hint={
                      slabMode === "progressive"
                        ? "Progressive: each slab rate applies only to units inside that bracket."
                        : "Flat: the single slab covering total kWh applies to all consumed units."
                    }
                  >
                    <Select
                      value={slabMode}
                      onChange={(e) =>
                        setSlabMode(e.target.value as TariffSlabMode)
                      }
                    >
                      <option value="progressive">Progressive (tiered brackets)</option>
                      <option value="flat">Flat (single rate by total kWh)</option>
                    </Select>
                  </FormField>

                  <div className="flex items-center gap-2.5 pt-6">
                    <input
                      id="tariff-default"
                      type="checkbox"
                      checked={isDefault}
                      onChange={(e) => setIsDefault(e.target.checked)}
                      className="h-4 w-4 rounded border-[var(--border)] bg-[var(--ww-bg)] text-[var(--ww-accent)]"
                    />
                    <label
                      htmlFor="tariff-default"
                      className="text-sm font-medium text-[var(--ww-text)]"
                    >
                      Use as default tariff for forecasts
                    </label>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField
                    id="tariff-fixed"
                    label={`Fixed charge (${currency})`}
                  >
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={fixedCharge}
                      onChange={(e) => setFixedCharge(e.target.value)}
                      className="tabular-nums"
                    />
                  </FormField>

                  <FormField
                    id="tariff-add-flat"
                    label={`Additional flat (${currency})`}
                  >
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={additionalFlat}
                      onChange={(e) => setAdditionalFlat(e.target.value)}
                      className="tabular-nums"
                    />
                  </FormField>

                  <FormField
                    id="tariff-add-pct"
                    label="Tax / duty (%)"
                  >
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={additionalPercent}
                      onChange={(e) => setAdditionalPercent(e.target.value)}
                      className="tabular-nums"
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="tariff-eff-from"
                    label="Effective from"
                    optionalLabel="Optional"
                  >
                    <Input
                      type="date"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                    />
                  </FormField>

                  <FormField
                    id="tariff-eff-to"
                    label="Effective to"
                    optionalLabel="Optional"
                  >
                    <Input
                      type="date"
                      value={effectiveTo}
                      onChange={(e) => setEffectiveTo(e.target.value)}
                    />
                  </FormField>
                </div>

                {/* Slabs Editor */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[var(--ww-text)]">
                      Energy slabs (kWh)
                    </h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addSlabRow}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add slab
                    </Button>
                  </div>

                  <div className="space-y-2.5">
                    {slabs.map((slab, idx) => (
                      <div
                        key={idx}
                        className="grid items-end gap-2 rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] p-3 sm:grid-cols-10"
                      >
                        <div className="sm:col-span-3">
                          <FormField
                            id={`slab-min-${idx}`}
                            label="Min kWh"
                          >
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              value={slab.min_kwh}
                              onChange={(e) =>
                                setSlabs((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, min_kwh: e.target.value }
                                      : row,
                                  ),
                                )
                              }
                              className="tabular-nums"
                            />
                          </FormField>
                        </div>

                        <div className="sm:col-span-3">
                          <FormField
                            id={`slab-max-${idx}`}
                            label={
                              idx === slabs.length - 1
                                ? "Max (open-ended)"
                                : "Max kWh"
                            }
                          >
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              placeholder={
                                idx === slabs.length - 1 ? "∞" : "e.g. 100"
                              }
                              disabled={idx === slabs.length - 1}
                              value={slab.max_kwh}
                              onChange={(e) =>
                                setSlabs((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, max_kwh: e.target.value }
                                      : row,
                                  ),
                                )
                              }
                              className="tabular-nums"
                            />
                          </FormField>
                        </div>

                        <div className="sm:col-span-3">
                          <FormField
                            id={`slab-rate-${idx}`}
                            label={`Rate / kWh (${currency})`}
                          >
                            <Input
                              type="number"
                              min="0"
                              step="0.0001"
                              value={slab.rate_per_kwh}
                              onChange={(e) =>
                                setSlabs((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, rate_per_kwh: e.target.value }
                                      : row,
                                  ),
                                )
                              }
                              className="tabular-nums"
                            />
                          </FormField>
                        </div>

                        <div className="flex justify-end sm:col-span-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={slabs.length <= 1}
                            aria-label={`Remove slab ${idx + 1}`}
                            onClick={() => removeSlabRow(idx)}
                          >
                            <Trash2
                              className="h-4 w-4 text-[#f87171]"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => resetEditor(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Update tariff"
                        : "Save tariff"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Live Calculation Preview */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />
                  Live cost estimate preview
                </CardTitle>
                <Badge variant="neutral">Estimate</Badge>
              </div>
              <CardDescription>
                Test how this tariff prices any sample kWh usage (separate from
                actual utility bills).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField id="preview-sample-kwh" label="Sample consumption (kWh)">
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={sampleKwh}
                  onChange={(e) => setSampleKwh(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>

              {!livePreview.valid ? (
                <p className="text-xs text-[#fbbf24]">{livePreview.reason}</p>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-4">
                    <p className="text-xs text-[var(--ww-text-muted)]">
                      Estimated total ({livePreview.result.slabMode} mode)
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ww-accent)]">
                      <NumberOdometer
                        value={formatCurrency(
                          livePreview.result.estimatedTotal,
                          livePreview.result.currency,
                        )}
                      />
                    </p>
                  </div>

                  <dl className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <dt className="text-[var(--ww-text-muted)]">Energy charge</dt>
                      <dd className="text-[var(--ww-text)]">
                        <NumberOdometer
                          value={formatCurrency(
                            livePreview.result.energyCharge,
                            livePreview.result.currency,
                          )}
                        />
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--ww-text-muted)]">Fixed charge</dt>
                      <dd className="text-[var(--ww-text)]">
                        <NumberOdometer
                          value={formatCurrency(
                            livePreview.result.fixedCharge,
                            livePreview.result.currency,
                          )}
                        />
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--ww-text-muted)]">
                        Additional flat charge
                      </dt>
                      <dd className="text-[var(--ww-text)]">
                        <NumberOdometer
                          value={formatCurrency(
                            livePreview.result.additionalFlatCharge,
                            livePreview.result.currency,
                          )}
                        />
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[var(--ww-text-muted)]">
                        Percentage duty ({livePreview.result.additionalPercentRate}%)
                      </dt>
                      <dd className="text-[var(--ww-text)]">
                        <NumberOdometer
                          value={formatCurrency(
                            livePreview.result.percentageCharge,
                            livePreview.result.currency,
                          )}
                        />
                      </dd>
                    </div>
                  </dl>

                  <TableContainer>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Bracket</TableHead>
                          <TableHead>Units</TableHead>
                          <TableHead>Rate</TableHead>
                          <TableHead className="text-right">Cost</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {livePreview.result.slabBreakdown.map((b) => (
                          <TableRow key={b.slabIndex}>
                            <TableCell className="tabular-nums text-xs">
                              {b.minKwh}–{b.maxKwh ?? "∞"}
                            </TableCell>
                            <TableCell className="tabular-nums text-xs">
                              {b.unitsAppliedKwh}
                            </TableCell>
                            <TableCell className="tabular-nums text-xs">
                              {b.ratePerKwh}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-xs">
                              {formatCurrency(
                                b.slabEnergyCost,
                                livePreview.result.currency,
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>

                  <p className="text-[11px] text-[var(--ww-text-muted)]">
                    {livePreview.result.roundingRule}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Saved Tariffs List */}
      {tariffs.length === 0 ? (
        <EmptyState
          title="No tariff profiles saved yet"
          description="Create a tariff profile with your electricity provider's slabs and fixed charges to calculate forecast cost estimates."
          icon={<SlidersHorizontal className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tariffs.map((t) => (
            <Card
              key={t.id}
              data-collapsing={
                collapsingTariffId === t.id ? "true" : undefined
              }
              className="ww-collapsible-card"
            >
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{t.name}</CardTitle>
                    {t.is_default ? <Badge variant="info">Default</Badge> : null}
                    <Badge variant="neutral">{t.slab_mode}</Badge>
                  </div>
                  <CardDescription className="mt-1 tabular-nums">
                    Currency: {t.currency} · Fixed:{" "}
                    {formatCurrency(t.fixed_charge, t.currency)} ·{" "}
                    {t.slabs.length} {t.slabs.length === 1 ? "slab" : "slabs"}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${t.name}`}
                    onClick={() => startEdit(t)}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${t.name}`}
                    onClick={() => setDeleteTarget(t)}
                  >
                    <Trash2
                      className="h-4 w-4 text-[#f87171]"
                      aria-hidden="true"
                    />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-[var(--ww-text-muted)] tabular-nums">
                {t.slabs.map((s) => `${s.min_kwh}–${s.max_kwh ?? "∞"} @ ${s.rate_per_kwh}`).join(" · ")}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete tariff profile"
        description={
          deleteTarget
            ? `Delete tariff profile "${deleteTarget.name}"? Existing verified bills are unaffected.`
            : ""
        }
        confirmLabel="Delete tariff"
        destructive
        pending={deleting}
      />
    </div>
  );
}
