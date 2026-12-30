"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Receipt,
  Trash2,
  Zap,
} from "lucide-react";
import { BillForm } from "@/components/bills/bill-form";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/severity-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  formatCurrency,
  formatKwh,
} from "@/lib/billing/money";
import type { BillRow } from "@/types/database";

export function BillDetailView({ initialBill }: { initialBill: BillRow }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [bill, setBill] = React.useState(initialBill);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const days = calculateBillingDays(
    bill.billing_period_start,
    bill.billing_period_end,
  );
  const dailyAvg = calculateDailyAverageKwh(
    bill.units_consumed_kwh,
    bill.billing_period_start,
    bill.billing_period_end,
  );

  async function handleDelete() {
    setDeleting(true);
    try {
      const response = await fetch(`/api/v1/bills/${bill.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        deleted?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !payload.deleted) {
        pushToast({
          title: "Could not delete bill",
          description: payload.error?.message ?? "Delete failed.",
          tone: "error",
        });
        return;
      }

      pushToast({
        title: "Bill deleted",
        description: `${bill.provider_name} bill removed.`,
        tone: "success",
      });
      router.push("/bills");
      router.refresh();
    } catch {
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
        <Link
          href="/bills"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ww-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to bills
        </Link>
        <div className="flex items-center gap-2">
          <StatusBadge status={bill.verification_status} />
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete bill
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total consumption"
          value={formatKwh(bill.units_consumed_kwh).replace(" kWh", "")}
          unit="kWh"
          caption={`Source: ${bill.source_type}`}
          icon={<Zap className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Billed amount"
          value={formatCurrency(bill.total_amount, bill.currency)}
          caption={`Explicit currency: ${bill.currency}`}
          icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Daily average"
          value={String(dailyAvg)}
          unit="kWh/day"
          caption="Normalized over period days"
          icon={<Activity className="h-4 w-4" aria-hidden="true" />}
        />
        <MetricCard
          label="Billing period"
          value={String(days)}
          unit={days === 1 ? "day" : "days"}
          caption={`${bill.billing_period_start} → ${bill.billing_period_end}`}
          icon={<Calendar className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edit bill details</CardTitle>
          <CardDescription>
            Update provider details, dates, consumption, meter readings, or
            notes. Changes affect verified analytics.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BillForm
            mode="edit"
            initialBill={bill}
            onSuccess={({ bill: updated }) => {
              setBill(updated);
              router.refresh();
            }}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
        title="Delete electricity bill"
        description={`Delete the ${bill.provider_name} bill (${bill.billing_period_start} to ${bill.billing_period_end})? This action cannot be undone.`}
        confirmLabel="Delete bill"
        destructive
        pending={deleting}
      />
    </div>
  );
}
