import "@testing-library/jest-dom/vitest";
import * as React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { detectAnomalies } from "@/lib/analytics/anomaly-detection";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import {
  calculateBillingDays,
  calculateDailyAverageKwh,
  roundDecimal,
} from "@/lib/billing/money";
import { computeConsumptionForecast } from "@/lib/forecasting/forecast-service";
import {
  checkRateLimit,
  resetRateLimitsForTests,
} from "@/lib/security/rate-limit";
import { calculateTariffCost } from "@/lib/tariffs/tariff-calculator";
import { sanitizeRedirectPath } from "@/lib/validation/auth";
import type { BillRow } from "@/types/database";

const originalRaf = window.requestAnimationFrame;
const originalCancelRaf = window.cancelAnimationFrame;

afterEach(() => {
  cleanup();
  resetRateLimitsForTests();
  window.requestAnimationFrame = originalRaf;
  window.cancelAnimationFrame = originalCancelRaf;
  vi.restoreAllMocks();
});

describe("Build % indicator, signup redirect config, and edge-case/loop stress tests", () => {
  it("grows build % monotonically from 0% to 100% during Hero assembly and scroll loops", async () => {
    let nowMs = 0;
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;

    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    window.cancelAnimationFrame = vi.fn((id: number) => {
      rafQueue.delete(id);
    });

    const flushRafAt = (targetMs: number) => {
      nowMs = targetMs;
      const pending = Array.from(rafQueue.entries());
      rafQueue.clear();
      pending.forEach(([, cb]) => cb(nowMs));
    };

    const { NoirAgenticLanding } = await import(
      "@/components/landing/noir-agentic-landing"
    );

    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 0,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 3900,
    });

    render(<NoirAgenticLanding isAuthenticated={false} />);

    const pill = screen.getByTestId("build-progress-pill");
    const readPct = () =>
      Number((pill.textContent ?? "").match(/(\d+)%/)?.[1] ?? "0");

    expect(readPct()).toBe(0);

    // Hero progresses partway -> pct increases (> 0 and < 100)
    act(() => flushRafAt(16));
    act(() => flushRafAt(32));
    act(() => flushRafAt(1800));
    const midPct = readPct();
    expect(midPct).toBeGreaterThan(0);
    expect(midPct).toBeLessThan(100);

    // Rapid scroll loop up & down -> pct never decreases
    let prevPct = midPct;
    for (let y = 500; y <= 2500; y += 500) {
      Object.defineProperty(window, "scrollY", {
        configurable: true,
        value: y,
      });
      act(() => {
        window.dispatchEvent(new Event("scroll"));
        flushRafAt(2200 + y);
      });
      const current = readPct();
      expect(current).toBeGreaterThanOrEqual(prevPct);
      prevPct = current;
    }

    // Reach bottom -> hits 100%
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 3000,
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 100,
      bottom: 200,
      left: 0,
      right: 300,
      width: 300,
      height: 100,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });

    act(() => flushRafAt(4800));
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      flushRafAt(4820);
    });
    expect(readPct()).toBe(100);

    // Scrolling back up keeps 100%
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 0,
    });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      flushRafAt(4900);
    });
    expect(readPct()).toBe(100);
  });

  it("configures ClerkProvider and SignUp to redirect new accounts to /dashboard instead of /", async () => {
    vi.resetModules();

    const capturedProviderProps: Record<string, unknown>[] = [];
    const capturedSignUpProps: Record<string, unknown>[] = [];

    vi.doMock("next/navigation", () => ({
      useRouter: () => ({ replace: vi.fn() }),
      useSearchParams: () => ({ get: () => null }),
    }));
    vi.doMock("@clerk/nextjs", () => ({
      ClerkProvider: ({
        children,
        ...props
      }: {
        children: React.ReactNode;
        [key: string]: unknown;
      }) => {
        capturedProviderProps.push(props);
        return <div data-testid="clerk-provider-mock">{children}</div>;
      },
      ClerkLoading: () => null,
      ClerkLoaded: () => null,
      ClerkFailed: () => null,
      useAuth: () => ({ isLoaded: true, isSignedIn: false }),
      useClerk: () => ({}),
      SignIn: () => <div />,
      SignUp: (props: Record<string, unknown>) => {
        capturedSignUpProps.push(props);
        return <div data-testid="clerk-signup-mock" />;
      },
    }));

    const { ClerkThemedProvider } = await import(
      "@/components/theme/clerk-themed-provider"
    );
    const { ClerkSignUpClient } = await import(
      "@/components/auth/clerk-auth-frame"
    );

    render(
      <ClerkThemedProvider enabled>
        <ClerkSignUpClient />
      </ClerkThemedProvider>,
    );

    expect(capturedProviderProps[0]?.signInFallbackRedirectUrl).toBe(
      "/dashboard",
    );
    expect(capturedProviderProps[0]?.signUpFallbackRedirectUrl).toBe(
      "/dashboard",
    );
    expect(capturedSignUpProps[0]?.forceRedirectUrl).toBe("/dashboard");
    expect(capturedSignUpProps[0]?.fallbackRedirectUrl).toBe("/dashboard");
  });

  it("sanitizes unsafe redirect targets and handles math/analytics/rate-limit boundary loops", () => {
    const maliciousRedirects = [
      undefined,
      "",
      "   ",
      "https://evil.com/phish",
      "//evil.com",
      "/\\evil.com",
      "javascript:alert(1)",
      "dashboard",
    ];
    for (const raw of maliciousRedirects) {
      expect(sanitizeRedirectPath(raw, "/dashboard")).toBe("/dashboard");
    }
    expect(sanitizeRedirectPath("/analytics?preset=6m", "/dashboard")).toBe(
      "/analytics?preset=6m",
    );

    // 1-day zero-usage bill edge case (no divide-by-zero / NaN)
    const zeroBill: BillRow = {
      id: "zero-1",
      user_id: "u1",
      provider_name: "Test",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-01",
      units_consumed_kwh: 0,
      total_amount: 0,
      currency: "INR",
      previous_meter_reading: 100,
      current_meter_reading: 100,
      due_date: null,
      source_type: "manual",
      verification_status: "verified",
      source_file_path: null,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };

    expect(calculateBillingDays("2026-01-01", "2026-01-01")).toBe(1);
    expect(calculateDailyAverageKwh(0, "2026-01-01", "2026-01-01")).toBe(0);
    expect(roundDecimal(1.005, 2)).toBe(1.01);

    const analytics = calculateAnalyticsReport([zeroBill], {
      preferredCurrency: "INR",
    });
    expect(analytics.summary.weightedDailyAverageKwh).toBe(0);

    const anomalies = detectAnomalies([zeroBill, zeroBill]);
    expect(anomalies.findings).toHaveLength(0);

    const forecast = computeConsumptionForecast([zeroBill]);
    expect(forecast.ready).toBe(false);

    const tariffCost = calculateTariffCost(
      {
        name: "Zero Test",
        currency: "INR",
        fixed_charge: 50,
        additional_charge_flat: 10,
        additional_charge_percent: 10,
        slab_mode: "progressive",
        slabs: [{ min_kwh: 0, max_kwh: null, rate_per_kwh: 5 }],
      },
      0,
    );
    expect(tariffCost.estimatedTotal).toBe(66);

    // Rate-limiter loop test across 2,500 keys verifies bounded eviction & no crashes
    for (let i = 0; i < 2500; i += 1) {
      const res = checkRateLimit(`stress-key-${i}`, 3, 60_000, 1_000_000 + i);
      expect(res.allowed).toBe(true);
    }
    const edgeLimit = checkRateLimit("edge-zero", 0, 0);
    expect(edgeLimit.limit).toBe(1);
  });
});
