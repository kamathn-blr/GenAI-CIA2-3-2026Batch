import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRIMARY_NAV_ITEMS } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";

const mockRequireAuthenticatedUser = vi.fn();
const mockGetOwnProfile = vi.fn();
const mockListBills = vi.fn();
const mockListExtractions = vi.fn();
const mockGetUserAnalyticsReport = vi.fn();
const mockListAnomalies = vi.fn();
const mockLoadAssistantHistory = vi.fn();
const mockIsConfigured = vi.fn();
const mockListTariffProfiles = vi.fn();
const mockGetAndPersistUserForecast = vi.fn();
const mockListNotifications = vi.fn();
const mockListUserApiKeys = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock("@/lib/auth/session", () => ({
  requireAuthenticatedUser: (...args: unknown[]) =>
    mockRequireAuthenticatedUser(...args),
}));

vi.mock("@/lib/auth/profile-service", () => ({
  getOwnProfile: (...args: unknown[]) => mockGetOwnProfile(...args),
}));

vi.mock("@/lib/billing/bill-service", () => ({
  listBills: (...args: unknown[]) => mockListBills(...args),
}));

vi.mock("@/lib/extraction/extraction-service", () => ({
  listExtractions: (...args: unknown[]) => mockListExtractions(...args),
}));

vi.mock("@/lib/analytics/analytics-service", () => ({
  getUserAnalyticsReport: (...args: unknown[]) =>
    mockGetUserAnalyticsReport(...args),
}));

vi.mock("@/lib/analytics/anomaly-service", () => ({
  listAnomalies: (...args: unknown[]) => mockListAnomalies(...args),
}));

vi.mock("@/lib/ai/assistant-service", () => ({
  loadAssistantHistory: (...args: unknown[]) =>
    mockLoadAssistantHistory(...args),
}));

vi.mock("@/lib/extraction/ai-fallback", () => ({
  getConfiguredAIProvider: () => ({
    name: "groq",
    isConfigured: () => mockIsConfigured(),
    supportsVision: () => false,
  }),
}));

vi.mock("@/lib/tariffs/tariff-service", () => ({
  listTariffProfiles: (...args: unknown[]) => mockListTariffProfiles(...args),
}));

vi.mock("@/lib/notifications/notification-service", () => ({
  listNotifications: (...args: unknown[]) => mockListNotifications(...args),
}));

vi.mock("@/lib/security/api-key-service", () => ({
  listUserApiKeys: (...args: unknown[]) => mockListUserApiKeys(...args),
}));

vi.mock("@/lib/forecasting/forecast-service", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/forecasting/forecast-service")
  >("@/lib/forecasting/forecast-service");
  return {
    computeConsumptionForecast: actual.computeConsumptionForecast,
    getAndPersistUserForecast: (...args: unknown[]) =>
      mockGetAndPersistUserForecast(...args),
  };
});

afterEach(() => {
  cleanup();
});

describe("Primary protected routes shell coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({
      user: { id: "user-1", email: "user@example.com" },
      supabase: {},
    });
    mockGetOwnProfile.mockResolvedValue({
      id: "user-1",
      display_name: "Priya",
      preferred_currency: "INR",
      timezone: "Asia/Kolkata",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    });
    mockListBills.mockResolvedValue({
      bills: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    });
    mockListExtractions.mockResolvedValue([]);
    mockGetUserAnalyticsReport.mockResolvedValue({
      report: {
        summary: {
          verifiedBillCount: 0,
          excludedUnverifiedCount: 0,
          totalKwh: 0,
          totalDays: 0,
          weightedDailyAverageKwh: null,
          latestBill: null,
          currencyTotals: [],
          activeCurrency: "INR",
        },
        comparison: {
          hasComparison: false,
          currentPeriod: null,
          previousPeriod: null,
          kwhDelta: null,
          kwhChangePercent: null,
          dailyKwhDelta: null,
          dailyKwhChangePercent: null,
          note: "No verified bills.",
        },
        series: [],
        insights: [],
      },
      rangeLabel: "All verified periods",
      appliedRange: { preset: "all" },
    });
    mockListAnomalies.mockResolvedValue({
      anomalies: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
      openCount: 0,
      sufficiency: {
        verifiedBillCount: 0,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: ["Need at least 2 verified bills."],
      },
    });
    mockLoadAssistantHistory.mockResolvedValue([]);
    mockIsConfigured.mockReturnValue(false);
    mockListTariffProfiles.mockResolvedValue([]);
    mockListNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });
    mockListUserApiKeys.mockResolvedValue([]);
    mockGetAndPersistUserForecast.mockResolvedValue({
      forecast: {
        ready: false,
        reasonCode: "INSUFFICIENT_HISTORY",
        message: "At least 3 verified electricity bills are required.",
        verifiedBillCount: 0,
        requiredBillCount: 3,
        limitations: [],
      },
      selectedTariff: null,
      availableTariffs: [],
      estimatedCost: null,
      persistedForecastId: null,
    });
  });

  it("renders every primary route inside the authenticated AppShell", async () => {
    const pages = [
      {
        title: "Dashboard",
        loader: () => import("@/app/(protected)/dashboard/page"),
      },
      {
        title: "Bills",
        loader: () => import("@/app/(protected)/bills/page"),
      },
      {
        title: "Analytics",
        loader: () => import("@/app/(protected)/analytics/page"),
      },
      {
        title: "Anomalies",
        loader: () => import("@/app/(protected)/anomalies/page"),
      },
      {
        title: "AI Assistant",
        loader: () => import("@/app/(protected)/assistant/page"),
      },
      {
        title: "Forecast",
        loader: () => import("@/app/(protected)/forecast/page"),
      },
      {
        title: "Tariffs",
        loader: () => import("@/app/(protected)/tariffs/page"),
      },
      {
        title: "Reports",
        loader: () => import("@/app/(protected)/reports/page"),
      },
      {
        title: "Settings",
        loader: () => import("@/app/(protected)/settings/page"),
      },
    ];

    expect(pages).toHaveLength(PRIMARY_NAV_ITEMS.length);

    for (const entry of pages) {
      const mod = await entry.loader();
      const element = await (
        mod.default as (props?: {
          searchParams: Promise<Record<string, string | undefined>>;
        }) => Promise<React.ReactElement>
      )({ searchParams: Promise.resolve({}) });
      render(<ToastProvider>{element}</ToastProvider>);

      expect(
        screen.getByRole("heading", { name: entry.title }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("navigation", { name: /primary navigation/i }),
      ).toBeInTheDocument();

      cleanup();
    }
  });
});
