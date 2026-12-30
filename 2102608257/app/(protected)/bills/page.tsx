import { BillsWorkspace } from "@/components/bills/bills-workspace";
import { AppShell } from "@/components/layout/app-shell";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { listBills, type BillListResult } from "@/lib/billing/bill-service";

export default async function BillsPage() {
  const { user, supabase } = await requireAuthenticatedUser("/bills");

  let preferredCurrency = "INR";
  let initialResult: BillListResult = {
    bills: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
  };
  let initialError: string | null = null;

  const [profileRes, billsRes] = await Promise.all([
    getOwnProfile(supabase, user.id).catch(() => null),
    listBills(supabase, user.id, { page: 1, pageSize: 20 }).catch(() => null),
  ]);

  if (profileRes?.preferred_currency) {
    preferredCurrency = profileRes.preferred_currency;
  }

  if (billsRes) {
    initialResult = billsRes;
  } else {
    initialError =
      "Unable to load bills from Supabase. Ensure the Phase 3 bills migration has been applied.";
  }

  return (
    <AppShell
      activeHref="/bills"
      pageTitle="Bills"
      pageSubtitle="Manual entry, verification status, and bill history"
      userEmail={user.email ?? null}
    >
      <BillsWorkspace
        preferredCurrency={preferredCurrency}
        initialResult={initialResult}
        initialError={initialError}
      />
    </AppShell>
  );
}
