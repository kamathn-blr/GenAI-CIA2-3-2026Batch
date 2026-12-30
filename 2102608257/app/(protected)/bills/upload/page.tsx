import { BillUploadReview } from "@/components/bills/bill-upload-review";
import { AppShell } from "@/components/layout/app-shell";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  listExtractions,
  type ParsedExtractionRecord,
} from "@/lib/extraction/extraction-service";

export default async function UploadBillPage() {
  const { user, supabase } = await requireAuthenticatedUser("/bills/upload");

  let preferredCurrency = "INR";
  try {
    const profile = await getOwnProfile(supabase, user.id);
    preferredCurrency = profile.preferred_currency;
  } catch {
    // Fallback safely to INR
  }

  let initialExtractions: ParsedExtractionRecord[] = [];
  try {
    initialExtractions = await listExtractions(supabase, user.id, 10);
  } catch {
    initialExtractions = [];
  }

  return (
    <AppShell
      activeHref="/bills"
      pageTitle="Upload & Review Bill"
      pageSubtitle="Hybrid extraction with mandatory user review before verification"
      userEmail={user.email ?? null}
    >
      <BillUploadReview
        preferredCurrency={preferredCurrency}
        initialExtractions={initialExtractions}
      />
    </AppShell>
  );
}
