"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Plus,
  Receipt,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { BillForm } from "@/components/bills/bill-form";
import { LoadSampleDatasetButton } from "@/components/shared/load-sample-dataset-button";
import { StatusBadge } from "@/components/shared/severity-badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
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
import type {
  BillListResult,
  DuplicateBillWarning,
} from "@/lib/billing/bill-service";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  formatCurrency,
  formatKwh,
} from "@/lib/billing/money";
import type { BillRow } from "@/types/database";

export interface BillsWorkspaceProps {
  preferredCurrency: string;
  initialResult: BillListResult;
  initialError?: string | null;
}

export function BillsWorkspace({
  preferredCurrency,
  initialResult,
  initialError = null,
}: BillsWorkspaceProps) {
  const { pushToast } = useToast();

  const [bills, setBills] = React.useState<BillRow[]>(initialResult.bills);
  const [pagination, setPagination] = React.useState(initialResult.pagination);
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [recentWarnings, setRecentWarnings] = React.useState<
    DuplicateBillWarning[]
  >([]);

  const [providerFilter, setProviderFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "verified" | "needs_review"
  >("all");
  const [fromFilter, setFromFilter] = React.useState("");
  const [toFilter, setToFilter] = React.useState("");

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError);

  const [billToDelete, setBillToDelete] = React.useState<BillRow | null>(null);
  const [collapsingBillId, setCollapsingBillId] = React.useState<string | null>(
    null,
  );
  const [deleting, setDeleting] = React.useState(false);

  const fetchBills = React.useCallback(
    async (
      page = 1,
      overrides?: {
        provider?: string;
        status?: "all" | "verified" | "needs_review";
        from?: string;
        to?: string;
      },
    ) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("pageSize", String(pagination.pageSize));
        const status = overrides?.status ?? statusFilter;
        const provider = overrides?.provider ?? providerFilter;
        const from = overrides?.from ?? fromFilter;
        const to = overrides?.to ?? toFilter;

        if (status && status !== "all") params.set("status", status);
        if (provider.trim()) params.set("provider", provider.trim());
        if (from) params.set("from", from);
        if (to) params.set("to", to);

        const response = await fetch(`/api/v1/bills?${params.toString()}`);
        const payload = (await response.json()) as BillListResult & {
          error?: { message?: string };
        };

        if (!response.ok || !payload.bills) {
          setError(payload.error?.message ?? "Failed to load bills.");
          return;
        }

        setBills(payload.bills);
        setPagination(payload.pagination);
      } catch {
        setError("Network error while loading bills.");
      } finally {
        setLoading(false);
      }
    },
    [pagination.pageSize, providerFilter, statusFilter, fromFilter, toFilter],
  );

  function handleApplyFilters(event: React.FormEvent) {
    event.preventDefault();
    void fetchBills(1);
  }

  function handleResetFilters() {
    setProviderFilter("");
    setStatusFilter("all");
    setFromFilter("");
    setToFilter("");
    void fetchBills(1, {
      provider: "",
      status: "all",
      from: "",
      to: "",
    });
  }

  async function handleConfirmDelete() {
    if (!billToDelete) return;
    const target = billToDelete;
    const prevBills = bills;
    const prevPagination = pagination;

    // Optimistic UI: close modal and collapse row immediately while DELETE runs
    setBillToDelete(null);
    setCollapsingBillId(target.id);
    setDeleting(true);

    const removeTimer = window.setTimeout(() => {
      setBills((prev) => prev.filter((item) => item.id !== target.id));
      setPagination((prev) => ({
        ...prev,
        total: Math.max(0, prev.total - 1),
      }));
      setCollapsingBillId(null);
    }, 220);

    try {
      const response = await fetch(`/api/v1/bills/${target.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        deleted?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !payload.deleted) {
        window.clearTimeout(removeTimer);
        setCollapsingBillId(null);
        setBills(prevBills);
        setPagination(prevPagination);
        pushToast({
          title: "Could not delete bill",
          description: payload.error?.message ?? "Delete failed.",
          tone: "error",
        });
        return;
      }

      pushToast({
        title: "Bill deleted",
        description: `${target.provider_name} (${target.billing_period_start} to ${target.billing_period_end}) removed.`,
        tone: "success",
      });
      if (prevBills.length === 1 && prevPagination.page > 1) {
        void fetchBills(prevPagination.page - 1);
      }
    } catch {
      window.clearTimeout(removeTimer);
      setCollapsingBillId(null);
      setBills(prevBills);
      setPagination(prevPagination);
      pushToast({
        title: "Network error",
        description: "Unable to delete bill right now.",
        tone: "error",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--ww-text-muted)]">
          Only verified bills feed primary consumption analytics and anomaly detection.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <LoadSampleDatasetButton
            onLoaded={() => void fetchBills(1)}
          />
          <Link
            href="/bills/upload"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-4 text-sm font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Upload bill
          </Link>
          <Button onClick={() => setShowAddForm((open) => !open)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showAddForm ? "Hide manual form" : "Add bill manually"}
          </Button>
        </div>
      </div>

      {showAddForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Add electricity bill manually</CardTitle>
            <CardDescription>
              Enter values exactly as printed on your electricity statement.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BillForm
              mode="create"
              defaultCurrency={preferredCurrency}
              onSuccess={({ warnings }) => {
                setRecentWarnings(warnings);
                if (warnings.length === 0) {
                  setShowAddForm(false);
                }
                void fetchBills(1);
              }}
              onCancel={() => setShowAddForm(false)}
            />
          </CardContent>
        </Card>
      ) : null}

      {!showAddForm && recentWarnings.length > 0 ? (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-warning)]/10 p-4 text-sm text-[var(--ww-text)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium">
                Saved with potential duplicate warning ({recentWarnings.length})
              </p>
              <p className="text-xs text-[var(--ww-text-muted)]">
                {recentWarnings[0]?.reason} Existing bills were kept untouched.
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRecentWarnings([])}
          >
            Dismiss
          </Button>
        </div>
      ) : null}

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <form
            onSubmit={handleApplyFilters}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <FormField id="filter-provider" label="Provider">
              <Input
                type="search"
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                placeholder="Search provider"
              />
            </FormField>

            <FormField id="filter-status" label="Verification">
              <Select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "all" | "verified" | "needs_review",
                  )
                }
              >
                <option value="all">All statuses</option>
                <option value="verified">Verified</option>
                <option value="needs_review">Needs review</option>
              </Select>
            </FormField>

            <FormField id="filter-from" label="Period from">
              <Input
                type="date"
                value={fromFilter}
                onChange={(e) => setFromFilter(e.target.value)}
              />
            </FormField>

            <FormField id="filter-to" label="Period to">
              <Input
                type="date"
                value={toFilter}
                onChange={(e) => setToFilter(e.target.value)}
              />
            </FormField>

            <div className="flex items-end gap-2">
              <Button type="submit" variant="secondary" className="flex-1">
                <Search className="h-4 w-4" aria-hidden="true" />
                Apply
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={handleResetFilters}
              >
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error ? (
        <ErrorState
          description={error}
          onRetry={() => void fetchBills(pagination.page)}
        />
      ) : loading ? (
        <LoadingState label="Loading electricity bills..." rows={5} />
      ) : bills.length === 0 ? (
        <EmptyState
          title="No matching electricity bills"
          description="Add your first electricity bill manually or adjust your active filters."
          icon={<Receipt className="h-5 w-5" aria-hidden="true" />}
          action={
            <Button onClick={() => setShowAddForm(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add manual bill
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Billing period</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Consumption</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bills.map((bill) => {
                  const days = calculateBillingDays(
                    bill.billing_period_start,
                    bill.billing_period_end,
                  );
                  const dailyAvg = calculateDailyAverageKwh(
                    bill.units_consumed_kwh,
                    bill.billing_period_start,
                    bill.billing_period_end,
                  );

                  return (
                    <TableRow
                      key={bill.id}
                      data-collapsing={
                        collapsingBillId === bill.id ? "true" : undefined
                      }
                    >
                      <TableCell>
                        <div className="font-medium tabular-nums">
                          {bill.billing_period_start} → {bill.billing_period_end}
                        </div>
                        <div className="text-xs tabular-nums text-[var(--ww-text-muted)]">
                          {days} {days === 1 ? "day" : "days"}
                        </div>
                      </TableCell>
                      <TableCell>{bill.provider_name}</TableCell>
                      <TableCell>
                        <div className="font-medium tabular-nums">
                          {formatKwh(bill.units_consumed_kwh)}
                        </div>
                        <div className="text-xs tabular-nums text-[var(--ww-text-muted)]">
                          {dailyAvg} kWh/day
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium tabular-nums">
                          {formatCurrency(bill.total_amount, bill.currency)}
                        </div>
                        <div className="text-xs text-[var(--ww-text-muted)]">
                          {bill.currency} · {bill.source_type}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={bill.verification_status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Link
                            href={`/bills/${bill.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          >
                            <span>View / Edit</span>
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete bill from ${bill.provider_name} (${bill.billing_period_start})`}
                            onClick={() => setBillToDelete(bill)}
                          >
                            <Trash2
                              className="h-4 w-4 text-[#f87171]"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--ww-text-muted)]">
            <p className="tabular-nums">
              Showing page {pagination.page} of {pagination.totalPages} (
              {pagination.total} total)
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page <= 1 || loading}
                onClick={() => void fetchBills(pagination.page - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => void fetchBills(pagination.page + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={billToDelete !== null}
        onClose={() => setBillToDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete electricity bill"
        description={
          billToDelete
            ? `Delete the ${billToDelete.provider_name} bill (${billToDelete.billing_period_start} to ${billToDelete.billing_period_end})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete bill"
        destructive
        pending={deleting}
      />
    </div>
  );
}
