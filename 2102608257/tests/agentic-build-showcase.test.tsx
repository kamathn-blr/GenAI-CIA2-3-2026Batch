import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRandomizedBuildMap,
  HERO_ELEMENT_IDS,
  NoirAgenticLanding,
  SCROLL_ELEMENT_IDS,
} from "@/components/landing/noir-agentic-landing";

const originalMatchMedia = window.matchMedia;
const originalRaf = window.requestAnimationFrame;
const originalCancelRaf = window.cancelAnimationFrame;

afterEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: originalMatchMedia,
  });
  window.requestAnimationFrame = originalRaf;
  window.cancelAnimationFrame = originalCancelRaf;
  vi.restoreAllMocks();
});

describe("NoirAgenticLanding", () => {
  it("renders Soft Ivory hero, smooth section nav buttons, interactive layer inspector, and no bottom audio bar", () => {
    render(<NoirAgenticLanding isAuthenticated={false} />);

    expect(screen.getByText("Power, decoded.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "WATTWISE." })).toBeTruthy();
    expect(
      screen.getByText("WattWise — 6-Layer Energy Intelligence Stack"),
    ).toBeTruthy();
    expect(screen.queryByText(/tap for sound/i)).toBeNull();

    // Navbar controls scroll cleanly without hash navigation links
    expect(screen.getByRole("button", { name: "About" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Engine" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Matrix" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Access" })).toBeTruthy();

    // Clicking a layer tab updates the inspected panel
    fireEvent.click(screen.getByRole("tab", { name: "L4: Anomaly Rules" }));
    expect(
      screen.getByText("Explainable Spike, Baseline & Missing-Cycle Alerts"),
    ).toBeTruthy();
  });

  it("randomizes build order, agent assignments, spread origins, and trajectories per seed across ~49 elements with 4 agents", () => {
    const mapA = createRandomizedBuildMap(101);
    const mapB = createRandomizedBuildMap(9091);

    expect(mapA.agents).toHaveLength(4);
    expect(mapB.agents).toHaveLength(4);

    const allIds = [...HERO_ELEMENT_IDS, ...SCROLL_ELEMENT_IDS];
    expect(allIds.length).toBeGreaterThanOrEqual(48);

    allIds.forEach((id) => {
      expect(mapA.plans[id]).toBeDefined();
      expect(mapB.plans[id]).toBeDefined();
    });

    const differedCount = HERO_ELEMENT_IDS.filter(
      (id) =>
        mapA.plans[id].heroDelay !== mapB.plans[id].heroDelay ||
        mapA.plans[id].agentSlot !== mapB.plans[id].agentSlot ||
        mapA.plans[id].spreadFrom !== mapB.plans[id].spreadFrom,
    ).length;

    expect(differedCount).toBeGreaterThan(8);
  });

  it("caps active simultaneous cursors to <= 4 while building 49 elements and permanently hides cursors on completion", () => {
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

    render(<NoirAgenticLanding isAuthenticated={false} />);

    expect(
      document.querySelectorAll("[data-agent-buildable]").length,
    ).toBeGreaterThanOrEqual(48);

    // Mid-hero assembly: step frame-by-frame across separate acts so React commits & schedules RAFs cleanly
    act(() => flushRafAt(16));
    act(() => flushRafAt(32));
    act(() => flushRafAt(600));
    act(() => flushRafAt(616));
    act(() => flushRafAt(632));

    const midCursors = document.querySelectorAll("[data-agent-cursor]");
    const midWireframes = document.querySelectorAll("[data-agent-wireframe]");
    expect(midCursors.length).toBeGreaterThanOrEqual(1);
    expect(midCursors.length).toBeLessThanOrEqual(4);
    expect(midWireframes.length).toBeGreaterThan(0);

    // Simulate scrolling to the bottom of the page once Hero & Scroll complete
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 3000,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 3900,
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
    act(() => flushRafAt(4840));

    // Website build finished: ZERO cursors & ZERO wireframes remain
    expect(document.querySelectorAll("[data-agent-cursor]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-agent-wireframe]")).toHaveLength(0);

    // Scrolling back to top NEVER brings any cursors back
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 0,
    });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      flushRafAt(4900);
    });
    act(() => flushRafAt(4916));

    expect(document.querySelectorAll("[data-agent-cursor]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-agent-wireframe]")).toHaveLength(0);
  });

  it("shows completed state immediately with zero wireframe/cursor overlays under prefers-reduced-motion", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }),
    });

    render(<NoirAgenticLanding isAuthenticated userEmail="user@example.com" />);

    expect(screen.queryByText("547 × 61")).toBeNull();
    expect(document.querySelectorAll("[data-agent-cursor]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-agent-wireframe]")).toHaveLength(0);
    expect(screen.getByRole("link", { name: /open workspace/i })).toBeTruthy();
  });

  it("animates smooth button-triggered section scroll using instant per-frame updates clamped to max scroll", () => {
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

    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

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
      value: 2500,
    });

    render(<NoirAgenticLanding isAuthenticated={false} />);

    const accessEl = document.getElementById("access");
    expect(accessEl).toBeTruthy();
    vi.spyOn(accessEl!, "getBoundingClientRect").mockReturnValue({
      top: 2200,
      bottom: 2600,
      left: 0,
      right: 900,
      width: 900,
      height: 400,
      x: 0,
      y: 2200,
      toJSON: () => ({}),
    });

    fireEvent.click(screen.getByRole("button", { name: "Access" }));

    act(() => flushRafAt(16));
    act(() => flushRafAt(450));
    act(() => flushRafAt(1200));

    expect(scrollToSpy).toHaveBeenCalled();
    const calls = scrollToSpy.mock.calls.map((c) => c[0] as ScrollToOptions);
    expect(calls.every((arg) => arg.behavior === "instant")).toBe(true);
    // Max scroll is 2500 - 900 = 1600, never overshoots past bottom
    expect(calls[calls.length - 1]?.top).toBe(1600);
  });

  it("disables browser scroll restoration and resets to top Hero on reload", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    Object.defineProperty(window.history, "scrollRestoration", {
      configurable: true,
      writable: true,
      value: "auto",
    });

    const { unmount } = render(<NoirAgenticLanding isAuthenticated={false} />);

    expect(window.history.scrollRestoration).toBe("manual");
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 0,
      behavior: "instant",
    });

    unmount();
  });
});
