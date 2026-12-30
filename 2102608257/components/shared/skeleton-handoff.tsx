"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type SkeletonHandoffPhase = "skeleton" | "handoff" | "settled";

export type SkeletonSlotKind =
  | "nav"
  | "heading"
  | "text"
  | "button"
  | "card"
  | "image";

export interface SkeletonHandoffConfig {
  /** Total handoff duration before settling (ms) */
  handoffDuration: number;
  /** Individual element reveal duration (ms) */
  elementRevealDuration: number;
  /** Stagger step between progressive reveal groups/items (ms) */
  staggerDelay: number;
  /** Directional mask + sharpen duration for images (ms) */
  imageRevealDuration: number;
  /** Final settle buffer after reveal completes (ms) */
  settleDuration: number;
  /** Shimmer sweep cycle duration (ms) */
  shimmerDuration: number;
  /** Subtle vertical settle distance (px) */
  revealDistance: number;
}

export const DEFAULT_SKELETON_HANDOFF_CONFIG: SkeletonHandoffConfig = {
  handoffDuration: 900,
  elementRevealDuration: 550,
  staggerDelay: 80,
  imageRevealDuration: 700,
  settleDuration: 200,
  shimmerDuration: 1800,
  revealDistance: 6,
};

interface SkeletonHandoffContextValue {
  phase: SkeletonHandoffPhase;
  ready: boolean;
  reducedMotion: boolean;
  config: SkeletonHandoffConfig;
}

const SkeletonHandoffContext =
  React.createContext<SkeletonHandoffContextValue>({
    phase: "settled",
    ready: true,
    reducedMotion: false,
    config: DEFAULT_SKELETON_HANDOFF_CONFIG,
  });

export function useSkeletonHandoff(): SkeletonHandoffContextValue {
  return React.useContext(SkeletonHandoffContext);
}

const KIND_STAGE_ORDER: Record<SkeletonSlotKind, number> = {
  nav: 0,
  heading: 1,
  text: 2,
  button: 2.5,
  card: 3.5,
  image: 4,
};

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener?.("change", callback);
  return () => mq.removeEventListener?.("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function usePrefersReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}

export interface SkeletonHandoffProps {
  /** Content readiness trigger: false = Phase 1 skeleton, true = Phase 2-4 handoff */
  ready: boolean;
  /** Optional timing overrides */
  config?: Partial<SkeletonHandoffConfig>;
  /** Skip skeleton if content was already ready on initial mount (e.g. cached) */
  skipIfCached?: boolean;
  /** Optional callback whenever the handoff phase changes */
  onPhaseChange?: (phase: SkeletonHandoffPhase) => void;
  className?: string;
  children: React.ReactNode;
}

/**
 * Orchestrates a seamless 4-phase transition from layout-matched skeleton
 * placeholders into the live webpage without layout shifts or abrupt pops.
 */
export function SkeletonHandoff({
  ready,
  config: overrides,
  skipIfCached = false,
  onPhaseChange,
  className,
  children,
}: SkeletonHandoffProps) {
  const reducedMotion = usePrefersReducedMotion();
  const config = React.useMemo<SkeletonHandoffConfig>(
    () => ({ ...DEFAULT_SKELETON_HANDOFF_CONFIG, ...overrides }),
    [overrides],
  );

  const [settled, setSettled] = React.useState(() =>
    Boolean(ready && skipIfCached),
  );
  const [prevReady, setPrevReady] = React.useState(ready);

  if (ready !== prevReady) {
    setPrevReady(ready);
    if (!ready) {
      setSettled(false);
    }
  }

  const phase: SkeletonHandoffPhase = !ready
    ? "skeleton"
    : settled
      ? "settled"
      : "handoff";

  React.useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  React.useEffect(() => {
    if (!ready || settled) return;

    const settleMs = reducedMotion
      ? 140
      : config.handoffDuration + config.settleDuration;

    const timer = window.setTimeout(() => {
      setSettled(true);
    }, settleMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    ready,
    settled,
    reducedMotion,
    config.handoffDuration,
    config.settleDuration,
  ]);

  const contextValue = React.useMemo<SkeletonHandoffContextValue>(
    () => ({
      phase,
      ready,
      reducedMotion,
      config,
    }),
    [phase, ready, reducedMotion, config],
  );

  return (
    <SkeletonHandoffContext.Provider value={contextValue}>
      <div
        data-handoff-phase={phase}
        data-handoff-ready={ready ? "true" : "false"}
        className={cn("relative", className)}
        style={
          {
            "--sh-shimmer-duration": `${config.shimmerDuration}ms`,
          } as React.CSSProperties
        }
      >
        {children}
      </div>
    </SkeletonHandoffContext.Provider>
  );
}

export interface SkeletonShimmerBlockProps {
  className?: string;
  rounded?: "sm" | "md" | "lg" | "xl" | "full";
}

export function SkeletonShimmerBlock({
  className,
  rounded = "lg",
}: SkeletonShimmerBlockProps) {
  const radiusClass =
    rounded === "full"
      ? "rounded-full"
      : rounded === "xl"
        ? "rounded-xl"
        : rounded === "sm"
          ? "rounded"
          : rounded === "md"
            ? "rounded-md"
            : "rounded-lg";

  return (
    <div
      aria-hidden="true"
      className={cn("ww-skeleton-shimmer", radiusClass, className)}
    />
  );
}

export interface SkeletonHandoffSlotProps {
  /** Controls reveal priority: nav -> heading -> text -> button -> card -> image */
  kind?: SkeletonSlotKind;
  /** Optional stagger index within the same group */
  index?: number;
  /** Custom delay override in ms */
  delayMs?: number;
  /** Layout-matched skeleton placeholder rendered in-place while loading */
  skeleton?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Aligns a skeleton placeholder directly over its real UI slot and executes a
 * smooth directional + opacity handoff when the parent <SkeletonHandoff> is ready.
 */
export function SkeletonHandoffSlot({
  kind = "card",
  index = 0,
  delayMs,
  skeleton,
  className,
  children,
}: SkeletonHandoffSlotProps) {
  const { phase, reducedMotion, config } = useSkeletonHandoff();

  const computedDelay =
    delayMs ??
    Math.round((KIND_STAGE_ORDER[kind] + index * 0.85) * config.staggerDelay);

  const revealDuration =
    kind === "image"
      ? config.imageRevealDuration
      : kind === "nav"
        ? Math.round(config.elementRevealDuration * 0.72)
        : config.elementRevealDuration;

  const isSkeleton = phase === "skeleton";
  const isHandoff = phase === "handoff";
  const isSettled = phase === "settled";

  const contentStyle: React.CSSProperties = React.useMemo(() => {
    if (isSettled) {
      return {};
    }

    if (reducedMotion) {
      return {
        opacity: isSkeleton ? 0 : 1,
        transitionDuration: "140ms",
        transitionDelay: "0ms",
      };
    }

    const offsetPx =
      kind === "nav" ? Math.min(3, config.revealDistance) : config.revealDistance;

    if (kind === "image") {
      return {
        opacity: isSkeleton ? 0 : 1,
        transform: isSkeleton ? `translate3d(0, ${offsetPx}px, 0)` : "translate3d(0, 0, 0)",
        clipPath: isSkeleton
          ? "inset(0 0 18% 0 round 12px)"
          : "inset(0 0 0% 0 round 12px)",
        filter: isSkeleton ? "blur(4px)" : "blur(0px)",
        transitionDuration: `${revealDuration}ms`,
        transitionDelay: isHandoff ? `${computedDelay}ms` : "0ms",
      };
    }

    return {
      opacity: isSkeleton ? 0 : 1,
      transform: isSkeleton
        ? `translate3d(0, ${offsetPx}px, 0)`
        : "translate3d(0, 0, 0)",
      transitionDuration: `${revealDuration}ms`,
      transitionDelay: isHandoff ? `${computedDelay}ms` : "0ms",
    };
  }, [
    isSettled,
    isSkeleton,
    isHandoff,
    reducedMotion,
    kind,
    config.revealDistance,
    revealDuration,
    computedDelay,
  ]);

  const overlayDuration = Math.max(240, Math.round(revealDuration * 0.8));

  const defaultPlaceholder = (
    <SkeletonShimmerBlock
      rounded={kind === "button" || kind === "nav" ? "xl" : "lg"}
      className="h-full w-full min-h-[1.25rem]"
    />
  );

  return (
    <div className={cn("relative", className)}>
      <div
        className={cn(
          !isSettled && "ww-handoff-content",
          isSkeleton && "pointer-events-none select-none",
        )}
        style={contentStyle}
      >
        {children}
      </div>

      {!isSettled ? (
        <div
          aria-hidden="true"
          data-slot-skeleton={kind}
          className={cn(
            "ww-handoff-overlay pointer-events-none absolute inset-0 z-10",
            isHandoff ? "opacity-0" : "opacity-100",
          )}
          style={{
            transitionDuration: reducedMotion ? "120ms" : `${overlayDuration}ms`,
            transitionDelay:
              reducedMotion || !isHandoff ? "0ms" : `${computedDelay}ms`,
          }}
        >
          {skeleton ?? defaultPlaceholder}
        </div>
      ) : null}
    </div>
  );
}
