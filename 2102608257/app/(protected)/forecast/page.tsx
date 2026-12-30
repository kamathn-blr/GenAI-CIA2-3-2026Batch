import { ForecastWorkspace } from "@/components/forecast/forecast-workspace";
import { AppShell } from "@/components/layout/app-shell";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import {
  computeConsumptionForecast,
  getAndPersistUserForecast,
  type ForecastWithCostResponse,
} from "@/lib/forecasting/forecast-service";

export default async function ForecastPage() {
  const { user, supabase } = await requireAuthenticatedUser("/forecast");

  let initialData: ForecastWithCostResponse = {
    forecast: computeConsumptionForecast([]),
    selectedTariff: null,
    availableTariffs: [],
    estimatedCost: null,
    persistedForecastId: null,
  };
  let initialError: string | null = null;

  try {
    initialData = await getAndPersistUserForecast({
      supabase,
      userId: user.id,
      targetDays: 30,
      persist: false,
    });
  } catch {
    initialError =
      "Unable to load forecast data. Ensure Phase 3 and Phase 9 migrations are applied.";
  }

  return (
    <AppShell
      activeHref="/forecast"
      pageTitle="Forecast"
      pageSubtitle="Deterministic consumption projections and tariff-based cost estimates"
      userEmail={user.email ?? null}
    >
      <ForecastWorkspace
        initialData={initialData}
        initialError={initialError}
      />
    </AppShell>
  );
}
