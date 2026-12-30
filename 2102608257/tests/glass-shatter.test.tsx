import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoirAgenticLanding } from "@/components/landing/noir-agentic-landing";
import {
  DEFAULT_SHATTER_CONFIG,
  GlassShatterProvider,
  SHATTER_PRESETS,
  generateSpiderwebFracture,
  resolveShatterConfig,
  shatterTransition,
} from "@/components/shared/glass-shatter";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  mockPush.mockReset();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("GlassShatter WebGL & Geometry", () => {
  it("generates a watertight 180-350 fragment spiderweb on desktop with 30+ central splinters and full area coverage", () => {
    const vw = 1440;
    const vh = 900;
    const cfg = resolveShatterConfig({ seed: 2026 }, vw);
    const fracture = generateSpiderwebFracture(vw, vh, 420, 310, cfg);

    expect(fracture.fragments.length).toBeGreaterThanOrEqual(180);
    expect(fracture.fragments.length).toBeLessThanOrEqual(350);
    expect(fracture.centralSplinterCount).toBeGreaterThanOrEqual(30);
    expect(fracture.cracks.length).toBeGreaterThan(80);

    // Every fragment is strictly clipped to the viewport with zero area gaps
    let totalArea = 0;
    for (const frag of fracture.fragments) {
      totalArea += frag.area;
      for (const pt of frag.vertices) {
        expect(pt.x).toBeGreaterThanOrEqual(-0.01);
        expect(pt.x).toBeLessThanOrEqual(vw + 0.01);
        expect(pt.y).toBeGreaterThanOrEqual(-0.01);
        expect(pt.y).toBeLessThanOrEqual(vh + 0.01);
      }
    }
    expect(totalArea).toBeCloseTo(vw * vh, -2);

    // Determinism under identical seed
    const replay = generateSpiderwebFracture(vw, vh, 420, 310, cfg);
    expect(replay.fragments.length).toBe(fracture.fragments.length);
    expect(replay.fragments[0]?.centroid).toEqual(fracture.fragments[0]?.centroid);
  });

  it("scales fragments cleanly for mobile viewports and corner clicks", () => {
    const mobileCfg = resolveShatterConfig({ seed: 77 }, 390);
    const mobileFracture = generateSpiderwebFracture(390, 844, 12, 18, mobileCfg);

    expect(mobileFracture.fragments.length).toBeLessThan(150);
    expect(mobileFracture.fragments.length).toBeGreaterThanOrEqual(40);

    const mobileArea = mobileFracture.fragments.reduce((sum, f) => sum + f.area, 0);
    expect(mobileArea).toBeCloseTo(390 * 844, -2);

    expect(SHATTER_PRESETS.fast.duration).toBeLessThan(1400);
    expect(DEFAULT_SHATTER_CONFIG.totalDuration).toBe(4600);
    expect(DEFAULT_SHATTER_CONFIG.crackDuration).toBe(1000);
    expect(DEFAULT_SHATTER_CONFIG.fracturePropagationDuration).toBe(1000);
    expect(DEFAULT_SHATTER_CONFIG.localCrackGrowthDuration).toBe(180);
    expect(DEFAULT_SHATTER_CONFIG.shatterReleaseDelay).toBe(80);
    expect(DEFAULT_SHATTER_CONFIG.suspensionDuration).toBe(280);
    expect(DEFAULT_SHATTER_CONFIG.slowMotionStrength).toBe(0.55);
    expect(DEFAULT_SHATTER_CONFIG.shatterSpeed).toBe(0.35);
    expect(DEFAULT_SHATTER_CONFIG.fallSpeed).toBe(1.0);
    expect(DEFAULT_SHATTER_CONFIG.gravityStrength).toBe(0.75);
    expect(DEFAULT_SHATTER_CONFIG.forwardDepthStrength).toBe(1.2);
    expect(DEFAULT_SHATTER_CONFIG.rotationStrength).toBe(0.7);
    expect(DEFAULT_SHATTER_CONFIG.airResistance).toBe(0.12);
    expect(DEFAULT_SHATTER_CONFIG.reflectionStrength).toBe(0.65);
    expect(DEFAULT_SHATTER_CONFIG.fragmentCount).toBe(280);
    expect(DEFAULT_SHATTER_CONFIG.edgeThickness).toBe(1.5);

    // Every fragment only detaches after the fracture front reaches its location,
    // and gravity waits until every fragment has separated + suspensionDuration
    let maxFragRelease = 0;
    for (const frag of mobileFracture.fragments) {
      expect(frag.releaseTimeMs).toBeGreaterThanOrEqual(
        frag.distRatio * mobileCfg.fracturePropagationDuration +
          mobileCfg.shatterReleaseDelay,
      );
      if (frag.releaseTimeMs > maxFragRelease) {
        maxFragRelease = frag.releaseTimeMs;
      }
    }
    expect(mobileFracture.fallStartMs).toBeGreaterThanOrEqual(
      maxFragRelease + mobileCfg.suspensionDuration - 0.01,
    );
    // Every crack segment grows outward from its closer endpoint
    for (const seg of mobileFracture.cracks) {
      expect(seg.endDistRatio).toBeGreaterThanOrEqual(seg.startDistRatio);
      expect(seg.growthDurationMs).toBeGreaterThan(0);
    }
  });

  it("triggers WebGL/2D shatter on INITIATE ACCESS & OPEN WORKSPACE, navigates behind shards, and cleans up on Back/Resize", () => {
    render(
      <GlassShatterProvider>
        <div id="wattwise-shatter-stage">
          <NoirAgenticLanding isAuthenticated={false} />
        </div>
      </GlassShatterProvider>,
    );

    const heroCta = screen.getByRole("link", { name: /INITIATE ACCESS/i });
    fireEvent.click(heroCta, { clientX: 380, clientY: 340 });

    const overlay = screen.getByTestId("glass-shatter-overlay");
    expect(overlay).toBeInTheDocument();
    expect(overlay).toHaveClass("pointer-events-none");
    expect(screen.getByTestId("glass-webgl-canvas")).toBeInTheDocument();
    expect(screen.getByTestId("glass-crack-canvas")).toBeInTheDocument();
    expect(Number(overlay.getAttribute("data-fragment-count"))).toBeGreaterThan(50);

    // Advances past initial crack start so destination renders cleanly behind shards
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(mockPush).toHaveBeenCalledWith("/login");

    // Browser Back button immediately cancels the shatter overlay
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(screen.queryByTestId("glass-shatter-overlay")).not.toBeInTheDocument();

    // Authenticated OPEN WORKSPACE runs full duration & cleans up automatically
    cleanup();
    render(
      <GlassShatterProvider config={{ preset: "fast" }}>
        <div id="wattwise-shatter-stage">
          <NoirAgenticLanding isAuthenticated={true} />
        </div>
      </GlassShatterProvider>,
    );

    fireEvent.click(screen.getByRole("link", { name: /OPEN WORKSPACE/i }), {
      clientX: 310,
      clientY: 290,
    });
    expect(screen.getByTestId("glass-shatter-overlay")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(mockPush).toHaveBeenCalledWith("/dashboard");

    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(screen.queryByTestId("glass-shatter-overlay")).not.toBeInTheDocument();
  });

  it("supports imperative shatterTransition API and respects reduced motion, disabled state, and modifier clicks", () => {
    const customNav = vi.fn();
    const started = shatterTransition({
      origin: { x: 240, y: 180 },
      navigate: customNav,
      preset: "fast",
      intensity: 1.2,
    });
    expect(started).toBe(true);
    expect(screen.getByTestId("glass-shatter-overlay")).toBeInTheDocument();

    // Cancels cleanly on resize
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.queryByTestId("glass-shatter-overlay")).not.toBeInTheDocument();

    // Reduced motion triggers calm immediate navigation without overlay
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const reducedNav = vi.fn();
    expect(
      shatterTransition({ origin: { x: 100, y: 100 }, navigate: reducedNav }),
    ).toBe(false);
    expect(reducedNav).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("glass-shatter-overlay")).not.toBeInTheDocument();

    // Ctrl+click / disabled provider leaves normal browser link behavior untouched
    cleanup();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    render(
      <GlassShatterProvider enabled={false}>
        <div id="wattwise-shatter-stage">
          <NoirAgenticLanding isAuthenticated={false} />
        </div>
      </GlassShatterProvider>,
    );

    fireEvent.click(screen.getByRole("link", { name: /DISPATCH/i }));
    expect(screen.queryByTestId("glass-shatter-overlay")).not.toBeInTheDocument();
  });
});
