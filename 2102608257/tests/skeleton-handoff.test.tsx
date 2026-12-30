import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SKELETON_HANDOFF_CONFIG,
  SkeletonHandoff,
  SkeletonHandoffSlot,
  SkeletonShimmerBlock,
} from "@/components/shared/skeleton-handoff";

beforeEach(() => {
  vi.useFakeTimers();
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

describe("SkeletonHandoff", () => {
  it("exposes expected cinematic timing defaults and transitions skeleton -> handoff -> settled", () => {
    expect(DEFAULT_SKELETON_HANDOFF_CONFIG).toEqual({
      handoffDuration: 900,
      elementRevealDuration: 550,
      staggerDelay: 80,
      imageRevealDuration: 700,
      settleDuration: 200,
      shimmerDuration: 1800,
      revealDistance: 6,
    });

    const onPhaseChange = vi.fn();
    const { container, rerender } = render(
      <SkeletonHandoff ready={false} onPhaseChange={onPhaseChange}>
        <SkeletonHandoffSlot
          kind="heading"
          skeleton={<SkeletonShimmerBlock className="h-8 w-48" />}
        >
          <h1>WattWise Telemetry</h1>
        </SkeletonHandoffSlot>
        <SkeletonHandoffSlot kind="image">
          <div data-testid="chart-surface">Chart Surface</div>
        </SkeletonHandoffSlot>
      </SkeletonHandoff>,
    );

    const root = container.querySelector("[data-handoff-phase]");
    expect(root).toHaveAttribute("data-handoff-phase", "skeleton");
    expect(screen.getByText("WattWise Telemetry")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-slot-skeleton]").length).toBe(2);

    rerender(
      <SkeletonHandoff ready={true} onPhaseChange={onPhaseChange}>
        <SkeletonHandoffSlot
          kind="heading"
          skeleton={<SkeletonShimmerBlock className="h-8 w-48" />}
        >
          <h1>WattWise Telemetry</h1>
        </SkeletonHandoffSlot>
        <SkeletonHandoffSlot kind="image">
          <div data-testid="chart-surface">Chart Surface</div>
        </SkeletonHandoffSlot>
      </SkeletonHandoff>,
    );

    expect(root).toHaveAttribute("data-handoff-phase", "handoff");

    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(root).toHaveAttribute("data-handoff-phase", "settled");
    expect(container.querySelectorAll("[data-slot-skeleton]").length).toBe(0);
  });

  it("skips unnecessary loading delay when skipIfCached is true and respects reduced motion", () => {
    const { container } = render(
      <SkeletonHandoff ready={true} skipIfCached>
        <SkeletonHandoffSlot kind="card">
          <div>Cached Card</div>
        </SkeletonHandoffSlot>
      </SkeletonHandoff>,
    );

    const root = container.querySelector("[data-handoff-phase]");
    expect(root).toHaveAttribute("data-handoff-phase", "settled");
    expect(container.querySelectorAll("[data-slot-skeleton]").length).toBe(0);

    cleanup();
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

    const reduced = render(
      <SkeletonHandoff ready={false}>
        <SkeletonHandoffSlot kind="text">
          <p>Reduced Motion Content</p>
        </SkeletonHandoffSlot>
      </SkeletonHandoff>,
    );

    reduced.rerender(
      <SkeletonHandoff ready={true}>
        <SkeletonHandoffSlot kind="text">
          <p>Reduced Motion Content</p>
        </SkeletonHandoffSlot>
      </SkeletonHandoff>,
    );

    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(
      reduced.container.querySelector("[data-handoff-phase]"),
    ).toHaveAttribute("data-handoff-phase", "settled");
  });
});
