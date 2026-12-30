"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { AUTH_REDIRECT_STATE_KEY } from "@/components/auth/clerk-auth-frame";
import { FloatingMorphNav } from "@/components/shared/floating-morph-nav";
import {
  SkeletonHandoff,
  SkeletonHandoffSlot,
  SkeletonShimmerBlock,
} from "@/components/shared/skeleton-handoff";
import { ThemeToggle } from "@/components/theme/theme-provider";
import { TextDecode } from "@/components/ui/motion";
import type { NavItem } from "@/types";

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", href: "/dashboard", iconName: "layout-dashboard" },
  { label: "Bills", href: "/bills", iconName: "receipt" },
  { label: "Analytics", href: "/analytics", iconName: "bar-chart-3" },
  { label: "Anomalies", href: "/anomalies", iconName: "alert-triangle" },
  { label: "AI Assistant", href: "/assistant", iconName: "bot" },
  { label: "Forecast", href: "/forecast", iconName: "trending-up" },
  { label: "Tariffs", href: "/tariffs", iconName: "sliders-horizontal" },
  { label: "Reports", href: "/reports", iconName: "file-text" },
  { label: "Settings", href: "/settings", iconName: "settings" },
];

const SECONDARY_NAV_ITEMS = [
  { label: "Main website", href: "/" },
  { label: "API Docs", href: "/api-docs" },
] as const;

export interface AppShellProps {
  children: React.ReactNode;
  activeHref?: string;
  pageTitle?: string;
  pageSubtitle?: string;
  userEmail?: string | null;
  sessionLoading?: boolean;
}

/**
 * Responsive application shell with clean top utility header and the
 * bottom-center floating morphing navigation pill.
 */
export function AppShell({
  children,
  activeHref,
  pageTitle = "WattWise",
  pageSubtitle = "Electricity bill analysis and consumption anomaly detection",
  userEmail = null,
  sessionLoading = false,
}: AppShellProps) {
  const pathname = usePathname();
  const currentHref = activeHref ?? pathname ?? "/dashboard";
  const [menuOpen, setMenuOpen] = React.useState(false);

  const activeNavHref = React.useMemo(
    () =>
      PRIMARY_NAV_ITEMS.find(
        (item) =>
          currentHref === item.href ||
          (item.href !== "/" && currentHref.startsWith(`${item.href}/`)),
      )?.href,
    [currentHref],
  );

  React.useEffect(() => {
    try {
      window.sessionStorage.removeItem(AUTH_REDIRECT_STATE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip text-[var(--foreground)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--primary-foreground)]"
      >
        Skip to main content
      </a>

      <div
        data-menu-backdrop-target=""
        data-menu-open={menuOpen ? "true" : "false"}
        className="relative z-10 flex min-h-screen origin-center flex-col"
        style={{
          transform: menuOpen ? "scale(0.975)" : "scale(1)",
          filter: menuOpen ? "blur(1.75px)" : "blur(0px)",
          opacity: menuOpen ? 0.92 : 1,
          transition: menuOpen
            ? "transform 520ms cubic-bezier(0.22, 1, 0.36, 1), filter 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease"
            : "transform 680ms cubic-bezier(0.22, 1, 0.36, 1), filter 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 680ms ease",
        }}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--ww-surface)]/95 px-4 backdrop-blur sm:px-6">
          <div className="min-w-0">
            <SkeletonHandoff ready={!sessionLoading} skipIfCached>
              <SkeletonHandoffSlot
                kind="heading"
                skeleton={<SkeletonShimmerBlock className="h-6 w-40" />}
              >
                <h1 className="truncate text-lg font-semibold tracking-tight text-[var(--ww-text)] sm:text-xl">
                  <TextDecode text={pageTitle} />
                </h1>
              </SkeletonHandoffSlot>
              <SkeletonHandoffSlot
                kind="text"
                skeleton={
                  <SkeletonShimmerBlock className="mt-1 hidden h-3.5 w-64 sm:block" />
                }
              >
                <p className="hidden truncate text-xs text-[var(--ww-text-muted)] sm:block">
                  {pageSubtitle}
                </p>
              </SkeletonHandoffSlot>
            </SkeletonHandoff>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {userEmail ? (
              <span
                className="hidden max-w-[200px] truncate text-xs font-medium text-[var(--ww-text-muted)] md:inline"
                title={userEmail}
              >
                {userEmail}
              </span>
            ) : null}

            <Link
              href="/"
              aria-label="Back to main website"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2.5 text-xs font-medium text-[var(--ww-text-muted)] transition-colors hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Main website</span>
            </Link>

            <ThemeToggle />

            {userEmail ? (
              <SignOutButton variant="outline" size="sm" />
            ) : sessionLoading ? null : (
              <Link
                href="/login"
                className="inline-flex h-8 items-center justify-center rounded-md border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 focus:outline-none sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>

      <FloatingMorphNav
        items={PRIMARY_NAV_ITEMS}
        secondaryItems={SECONDARY_NAV_ITEMS}
        activeHref={activeNavHref}
        brandHref="/"
        brandLabel="WattWise"
        panelId="dashboard-floating-nav"
        onOpenChange={setMenuOpen}
      />
    </div>
  );
}
