"use client";

import * as React from "react";

/**
 * Minimal ambient electricity backdrop: two hairline stepped bus traces,
 * terminal node dots, subtle lightning glyphs, slow GPU current pulses,
 * and a soft pointer-following radial glow.
 * Purely decorative, pointer-events-none, and reduced-motion safe.
 */
export function TelemetryElectricityBackdrop() {
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        window.matchMedia("(pointer: coarse)").matches)
    ) {
      return;
    }

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    const flush = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      el.style.setProperty("--ww-px", `${latestX}px`);
      el.style.setProperty("--ww-py", `${latestY}px`);
      el.style.setProperty("--ww-p-opacity", "1");
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      latestX = e.clientX;
      latestY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const onLeave = () => {
      containerRef.current?.style.setProperty("--ww-p-opacity", "0");
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="telemetry-backdrop"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle pointer-following electrical aura */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: "var(--ww-p-opacity, 0)",
          background:
            "radial-gradient(420px circle at var(--ww-px, 50%) var(--ww-py, 30%), var(--ww-aura-primary), transparent 72%)",
        }}
      />

      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        fill="none"
      >
        {/* Upper-right stepped power bus trace */}
        <path
          d="M1100 0 V132 L1144 176 H1276 L1320 220 V352 H1440"
          stroke="var(--ww-elec-trace)"
          strokeWidth="1"
          strokeLinecap="square"
        />
        <path
          d="M1100 0 V132 L1144 176 H1276 L1320 220 V352 H1440"
          stroke="var(--ww-elec-pulse)"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="ww-elec-pulse"
        />
        <circle cx="1144" cy="176" r="2.25" fill="var(--ww-elec-pulse)" />
        <circle cx="1276" cy="176" r="2.25" fill="var(--ww-elec-trace)" />
        <circle cx="1320" cy="352" r="2.25" fill="var(--ww-elec-pulse)" />

        {/* Subtle lightning node glyph (upper-right) */}
        <g transform="translate(1267 148)" opacity="0.55">
          <path
            d="M9 1.5L3 9.5H8L7 15.5L13 7.5H8L9 1.5Z"
            stroke="var(--ww-elec-pulse)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </g>

        {/* Lower-left stepped power bus trace */}
        <path
          d="M0 616 H132 L176 660 V792 L220 836 V900"
          stroke="var(--ww-elec-trace)"
          strokeWidth="1"
          strokeLinecap="square"
        />
        <path
          d="M0 616 H132 L176 660 V792 L220 836 V900"
          stroke="var(--ww-elec-pulse)"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="ww-elec-pulse-delayed"
        />
        <circle cx="132" cy="616" r="2.25" fill="var(--ww-elec-pulse)" />
        <circle cx="176" cy="792" r="2.25" fill="var(--ww-elec-trace)" />

        {/* Subtle lightning node glyph (lower-left) */}
        <g transform="translate(148 764)" opacity="0.55">
          <path
            d="M9 1.5L3 9.5H8L7 15.5L13 7.5H8L9 1.5Z"
            stroke="var(--ww-elec-pulse)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  );
}
