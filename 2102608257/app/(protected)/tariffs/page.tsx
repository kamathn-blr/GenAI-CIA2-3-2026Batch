import { AppShell } from "@/components/layout/app-shell";
import { TariffsWorkspace } from "@/components/tariffs/tariffs-workspace";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  listTariffProfiles,
  type TariffProfileWithSlabs,
} from "@/lib/tariffs/tariff-service";

export default async function TariffsPage() {
  const { user, supabase } = await requireAuthenticatedUser("/tariffs");

  let preferredCurrency = "INR";
  let initialTariffs: TariffProfileWithSlabs[] = [];
  let initialError: string | null = null;

  const [profileRes, tariffsRes] = await Promise.all([
    getOwnProfile(supabase, user.id).catch(() => null),
    listTariffProfiles(supabase, user.id).catch(() => null),
  ]);

  if (profileRes?.preferred_currency) {
    preferredCurrency = profileRes.preferred_currency;
  }

  if (tariffsRes) {
    initialTariffs = tariffsRes;
  } else {
    initialError =
      "Unable to load tariff profiles. Ensure the Phase 9 migration has been applied.";
  }

  return (
    <AppShell
      activeHref="/tariffs"
      pageTitle="Tariffs"
      pageSubtitle="Configurable progressive or flat slabs, fixed charges, and cost previews"
      userEmail={user.email ?? null}
    >
      <TariffsWorkspace
        preferredCurrency={preferredCurrency}
        initialTariffs={initialTariffs}
        initialError={initialError}
      />
    </AppShell>
  );
}
