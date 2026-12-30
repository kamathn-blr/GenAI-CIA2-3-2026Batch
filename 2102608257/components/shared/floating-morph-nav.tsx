"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FloatingMorphNavItem {
  label: string;
  href: string;
}

export interface FloatingMorphNavConfig {
  openDuration: number;
  closeDuration: number;
  linkRevealDuration: number;
  linkStagger: number;
  linkRevealDelay: number;
  dividerDuration: number;
  socialRevealDuration: number;
  buttonLabelDuration: number;
  panelRadius: number;
  closedRadius: number;
  bottomOffset: number;
}

export const DEFAULT_FLOATING_MORPH_NAV_CONFIG: FloatingMorphNavConfig = {
  openDuration: 520,
  closeDuration: 680,
  linkRevealDuration: 480,
  linkStagger: 75,
  linkRevealDelay: 200,
  dividerDuration: 320,
  socialRevealDuration: 360,
  buttonLabelDuration: 220,
  panelRadius: 28,
  closedRadius: 28,
  bottomOffset: 36,
};

export interface FloatingMorphNavProps {
  items: readonly FloatingMorphNavItem[];
  secondaryItems?: readonly FloatingMorphNavItem[];
  activeHref?: string;
  brandHref?: string;
  brandLabel?: string;
  config?: Partial<FloatingMorphNavConfig>;
  panelId?: string;
  ariaLabel?: string;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

const EASE_ARCHITECTURAL = "cubic-bezier(0.22, 1, 0.36, 1)";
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

/**
 * Bottom-anchored floating pill navigation that fluidly morphs upward into an
 * architectural rounded panel with masked staggered link reveals and sibling-dimming
 * dash hover indicators.
 */
export function FloatingMorphNav({
  items,
  secondaryItems = [],
  activeHref,
  brandHref = "/",
  brandLabel = "WattWise",
  config: overrides,
  panelId = "floating-morph-nav-panel",
  ariaLabel = "Primary navigation",
  onOpenChange,
  className,
}: FloatingMorphNavProps) {
  const cfg = React.useMemo<FloatingMorphNavConfig>(
    () => ({ ...DEFAULT_FLOATING_MORPH_NAV_CONFIG, ...overrides }),
    [overrides],
  );

  const reducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );

  const [open, setOpen] = React.useState(false);
  const [contentVisible, setContentVisible] = React.useState(false);
  const [hoveredPrimary, setHoveredPrimary] = React.useState<string | null>(null);
  const [hoveredSecondary, setHoveredSecondary] = React.useState<string | null>(
    null,
  );
  const rootRef = React.useRef<HTMLDivElement>(null);
  const toggleBtnRef = React.useRef<HTMLButtonElement>(null);
  const closeTimerRef = React.useRef<number | null>(null);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = React.useCallback(() => {
    clearCloseTimer();
    setOpen(true);
    setContentVisible(true);
    onOpenChange?.(true);
  }, [clearCloseTimer, onOpenChange]);

  const closeMenu = React.useCallback(
    (restoreFocus = false) => {
      clearCloseTimer();
      setOpen(false);
      onOpenChange?.(false);
      setHoveredPrimary(null);
      setHoveredSecondary(null);
      if (restoreFocus) {
        toggleBtnRef.current?.focus();
      }
      const cleanupDelay = reducedMotion ? 120 : cfg.closeDuration + 40;
      closeTimerRef.current = window.setTimeout(() => {
        setContentVisible(false);
        closeTimerRef.current = null;
      }, cleanupDelay);
    },
    [clearCloseTimer, onOpenChange, reducedMotion, cfg.closeDuration],
  );

  const toggleMenu = React.useCallback(() => {
    if (open) {
      closeMenu(false);
    } else {
      openMenu();
    }
  }, [open, openMenu, closeMenu]);

  React.useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    if (open) {
      document.documentElement.setAttribute("data-nav-menu-open", "true");
    } else {
      document.documentElement.removeAttribute("data-nav-menu-open");
    }
    return () => {
      document.documentElement.removeAttribute("data-nav-menu-open");
    };
  }, [open]);

  // Close on Escape and outside pointer click
  React.useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !rootRef.current?.contains(target)) {
        closeMenu(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, closeMenu]);

  const containerDuration = reducedMotion
    ? 120
    : open
      ? cfg.openDuration
      : cfg.closeDuration;

  const containerStyle: React.CSSProperties = {
    bottom: `max(${cfg.bottomOffset}px, env(safe-area-inset-bottom, ${cfg.bottomOffset}px))`,
    width: open
      ? "min(540px, calc(100vw - 32px))"
      : "min(300px, calc(100vw - 32px))",
    height: open ? "min(620px, calc(100dvh - 76px))" : "56px",
    borderRadius: `${open ? cfg.panelRadius : cfg.closedRadius}px`,
    background: open
      ? "linear-gradient(180deg, rgba(21, 20, 20, 0.96) 0%, rgba(12, 13, 16, 0.94) 100%)"
      : "rgba(8, 9, 11, 0.95)",
    backdropFilter: "blur(18px) saturate(1.2)",
    WebkitBackdropFilter: "blur(18px) saturate(1.2)",
    boxShadow: open
      ? "0 24px 64px -18px rgba(8, 9, 11, 0.72), 0 0 0 1px rgba(250, 248, 243, 0.1)"
      : "0 14px 36px -10px rgba(8, 9, 11, 0.55), 0 0 0 1px rgba(250, 248, 243, 0.12)",
    transition: reducedMotion
      ? "opacity 120ms ease"
      : [
          `width ${containerDuration}ms ${EASE_ARCHITECTURAL}`,
          `height ${containerDuration}ms ${EASE_ARCHITECTURAL}`,
          `border-radius ${containerDuration}ms ${EASE_ARCHITECTURAL}`,
          `background ${containerDuration}ms ${EASE_ARCHITECTURAL}`,
          `box-shadow ${containerDuration}ms ${EASE_ARCHITECTURAL}`,
        ].join(", "),
  };

  const dividerDelay = open
    ? cfg.linkRevealDelay + Math.min(3, items.length) * cfg.linkStagger
    : 80;
  const socialBaseDelay = open ? dividerDelay + 80 : 0;

  return (
    <div
      ref={rootRef}
      data-floating-nav=""
      data-open={open ? "true" : "false"}
      className={cn(
        "fixed left-1/2 z-50 -translate-x-1/2 overflow-hidden text-[#FAF8F3]",
        className,
      )}
      style={containerStyle}
    >
      {/* Expanded Upper Content Area (masked inside panel above bottom bar) */}
      <div
        id={panelId}
        className={cn(
          "flex h-[calc(100%-56px)] flex-col justify-between overflow-y-auto px-7 pt-8 pb-4 sm:px-10 sm:pt-9",
          !open && !contentVisible ? "pointer-events-none" : "",
        )}
      >
        <nav
          aria-label={ariaLabel}
          onMouseLeave={() => setHoveredPrimary(null)}
          className="space-y-0.5"
        >
          <ul className="space-y-0.5 sm:space-y-1">
            {items.map((item, idx) => {
              const isActive = activeHref === item.href;
              const isHovered = hoveredPrimary === item.href;
              const isDimmed = hoveredPrimary !== null && !isHovered;
              const showDash = isHovered || (hoveredPrimary === null && isActive);
              const reverseIdx = items.length - 1 - idx;
              const revealDelay = open
                ? cfg.linkRevealDelay + idx * cfg.linkStagger
                : reverseIdx * 32;
              const revealDuration = reducedMotion
                ? 100
                : open
                  ? cfg.linkRevealDuration
                  : Math.round(cfg.linkRevealDuration * 0.85);

              return (
                <li key={item.href} className="overflow-hidden">
                  <Link
                    href={item.href}
                    tabIndex={open ? 0 : -1}
                    aria-current={isActive ? "page" : undefined}
                    onMouseEnter={() => setHoveredPrimary(item.href)}
                    onFocus={() => setHoveredPrimary(item.href)}
                    onBlur={() => setHoveredPrimary(null)}
                    onClick={() => closeMenu(false)}
                    className={cn(
                      "group flex items-center py-0.5 text-[24px] leading-[1.18] font-medium tracking-tight transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CDF22B] sm:text-[30px]",
                      isHovered || isActive
                        ? "text-[#FAF8F3]"
                        : "text-[#FAF8F3]/90",
                    )}
                    style={{
                      transform: reducedMotion
                        ? "none"
                        : open
                          ? "translate3d(0, 0%, 0)"
                          : "translate3d(0, 110%, 0)",
                      opacity: !open ? 0 : isDimmed ? 0.34 : 1,
                      transition: reducedMotion
                        ? "opacity 120ms ease"
                        : [
                            `transform ${revealDuration}ms ${EASE_ARCHITECTURAL} ${revealDelay}ms`,
                            `opacity ${open ? "200ms" : `${Math.round(revealDuration * 0.8)}ms`} ease ${open ? "0ms" : `${revealDelay}ms`}`,
                          ].join(", "),
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-block overflow-hidden whitespace-nowrap font-normal transition-all duration-200",
                        isActive ? "text-[#CDF22B]" : "text-[#CDF22B]",
                        showDash
                          ? "mr-2.5 w-4 opacity-100"
                          : "mr-0 w-0 opacity-0",
                      )}
                      style={{
                        transitionTimingFunction: EASE_ARCHITECTURAL,
                      }}
                    >
                      –
                    </span>
                    <span
                      className={cn(
                        "transition-colors duration-150",
                        isActive && !isHovered
                          ? "text-[#CDF22B]"
                          : isHovered
                            ? "text-[#FAF8F3]"
                            : "",
                      )}
                    >
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Divider & Secondary Links */}
        {secondaryItems.length > 0 ? (
          <div className="mt-5 space-y-3.5 pt-2">
            <div
              aria-hidden="true"
              className="h-px w-full origin-left bg-[rgba(250,248,243,0.18)]"
              style={{
                transform: open ? "scaleX(1)" : "scaleX(0)",
                opacity: open ? 1 : 0,
                transition: reducedMotion
                  ? "opacity 100ms ease"
                  : `transform ${open ? cfg.dividerDuration : 300}ms ${EASE_ARCHITECTURAL} ${dividerDelay}ms, opacity ${open ? cfg.dividerDuration : 260}ms ease ${dividerDelay}ms`,
              }}
            />

            <div
              onMouseLeave={() => setHoveredSecondary(null)}
              className="flex flex-wrap items-center gap-x-6 gap-y-2"
            >
              {secondaryItems.map((sec, idx) => {
                const secDelay = open ? socialBaseDelay + idx * 60 : 0;
                const secDuration = reducedMotion
                  ? 100
                  : open
                    ? cfg.socialRevealDuration
                    : 260;
                const isSecHovered = hoveredSecondary === sec.href;
                const isSecDimmed =
                  hoveredSecondary !== null && !isSecHovered;

                return (
                  <Link
                    key={sec.href}
                    href={sec.href}
                    tabIndex={open ? 0 : -1}
                    onMouseEnter={() => setHoveredSecondary(sec.href)}
                    onFocus={() => setHoveredSecondary(sec.href)}
                    onBlur={() => setHoveredSecondary(null)}
                    onClick={() => closeMenu(false)}
                    className="inline-flex items-center text-sm font-medium text-[#FAF8F3] transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CDF22B]"
                    style={{
                      transform: reducedMotion
                        ? "none"
                        : open
                          ? "translate3d(0, 0, 0)"
                          : "translate3d(0, 10px, 0)",
                      opacity: !open ? 0 : isSecDimmed ? 0.36 : 0.88,
                      transition: reducedMotion
                        ? "opacity 100ms ease"
                        : [
                            `transform ${secDuration}ms ${EASE_ARCHITECTURAL} ${secDelay}ms`,
                            `opacity 180ms ease ${open ? "0ms" : `${secDelay}ms`}`,
                          ].join(", "),
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-block overflow-hidden text-[#CDF22B] transition-all duration-200",
                        isSecHovered
                          ? "mr-1.5 w-2.5 opacity-100"
                          : "mr-0 w-0 opacity-0",
                      )}
                      style={{
                        transitionTimingFunction: EASE_ARCHITECTURAL,
                      }}
                    >
                      –
                    </span>
                    <span>{sec.label}</span>
                    <ArrowUpRight
                      className="ml-1 h-3.5 w-3.5 text-[#CDF22B]"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Anchored Persistent Bar (Brand Logo Left + Pill Menu/Close Right) */}
      <div className="absolute inset-x-0 bottom-0 flex h-[56px] items-center justify-between pr-2 pl-4">
        <Link
          href={brandHref}
          aria-label={brandLabel}
          onClick={() => closeMenu(false)}
          className="inline-flex items-center gap-2 rounded-full p-1 text-sm font-semibold tracking-tight text-[#FAF8F3] transition-opacity duration-150 hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CDF22B]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#CDF22B] text-[#08090B]">
            <Zap className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold tracking-tight sm:text-sm">
            {brandLabel}
          </span>
        </Link>

        <button
          ref={toggleBtnRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          onClick={toggleMenu}
          className="relative inline-flex h-10 min-w-[78px] items-center justify-center overflow-hidden rounded-full bg-[#FAF8F3] px-4 text-xs font-semibold tracking-wide text-[#08090B] transition-colors duration-150 hover:bg-[#CDF22B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CDF22B]"
        >
          <span
            aria-hidden={open}
            className="inline-block transition-all"
            style={{
              opacity: open ? 0 : 1,
              transform: reducedMotion
                ? "none"
                : open
                  ? "translateY(-100%)"
                  : "translateY(0%)",
              transitionDuration: `${cfg.buttonLabelDuration}ms`,
              transitionTimingFunction: EASE_ARCHITECTURAL,
            }}
          >
            Menu
          </span>
          <span
            aria-hidden={!open}
            className="absolute inset-0 flex items-center justify-center transition-all"
            style={{
              opacity: open ? 1 : 0,
              transform: reducedMotion
                ? "none"
                : open
                  ? "translateY(0%)"
                  : "translateY(100%)",
              transitionDuration: `${cfg.buttonLabelDuration}ms`,
              transitionTimingFunction: EASE_ARCHITECTURAL,
            }}
          >
            Close
          </span>
        </button>
      </div>
    </div>
  );
}
