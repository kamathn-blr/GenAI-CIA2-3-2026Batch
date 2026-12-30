import { notFound } from "next/navigation";
import { BillDetailView } from "@/components/bills/bill-detail-view";
import { AppShell } from "@/components/layout/app-shell";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getBillById } from "@/lib/billing/bill-service";
import { uuidSchema } from "@/lib/validation/bills";

export default async function BillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  const { user, supabase } = await requireAuthenticatedUser(`/bills/${id}`);
  const bill = await getBillById(supabase, user.id, parsedId.data);

  if (!bill) {
    notFound();
  }

  return (
    <AppShell
      activeHref="/bills"
      pageTitle={bill.provider_name}
      pageSubtitle={`Bill for ${bill.billing_period_start} to ${bill.billing_period_end}`}
      userEmail={user.email ?? null}
    >
      <BillDetailView initialBill={bill} />
    </AppShell>
  );
}
