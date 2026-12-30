import { AppShell } from "@/components/layout/app-shell";
import { DashboardSkeletonLayout } from "@/components/shared/state-views";

export default function ProtectedLoading() {
  return (
    <AppShell
      pageTitle="Loading..."
      pageSubtitle="Preparing your energy workspace"
      sessionLoading
    >
      <DashboardSkeletonLayout />
    </AppShell>
  );
}
