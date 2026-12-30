"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%*";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface NumberOdometerProps {
  value: string | number;
  className?: string;
}

/**
 * Rolls each numeric digit vertically into place (never swaps abruptly) while
 * keeping an accessible screen-reader string of the full formatted value.
 */
export function NumberOdometer({ value, className }: NumberOdometerProps) {
  const formatted = String(value);
  const reduced = prefersReducedMotion();
  const [settled, setSettled] = React.useState(reduced);

  React.useEffect(() => {
    if (reduced) return;
    const raf = window.requestAnimationFrame(() => {
      setSettled(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [reduced]);

  let digitCounter = 0;

  return (
    <span className={cn("inline-flex items-baseline tabular-nums", className)}>
      <span className="sr-only tabular-nums">{formatted}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {Array.from(formatted).map((char, idx) => {
          const isDigit = char >= "0" && char <= "9";
          if (!isDigit) {
            return (
              <span key={`sep-${idx}-${char}`} className="inline-block">
                {char === " " ? "\u00A0" : char}
              </span>
            );
          }

          const target = Number(char);
          const staggerMs = digitCounter * 42;
          digitCounter += 1;
          const displayRow = settled ? target : 0;

          return (
            <span
              key={`digit-${idx}`}
              className="relative inline-block h-[1.15em] overflow-hidden align-bottom leading-[1.15em]"
            >
              <span
                className="flex flex-col"
                style={{
                  transform: `translateY(-${displayRow * 10}%)`,
                  transition: prefersReducedMotion()
                    ? "none"
                    : `transform 680ms cubic-bezier(0.22, 1, 0.36, 1) ${staggerMs}ms`,
                  willChange: "transform",
                }}
              >
                {DIGITS.map((d) => (
                  <span
                    key={d}
                    className="block h-[1.15em] leading-[1.15em] text-center"
                  >
                    {d}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

export interface TextDecodeProps {
  text: string;
  className?: string;
  durationMs?: number;
}

/**
 * Scrambles glyphs briefly and resolves left-to-right into the final headline
 * while exposing the exact unscrambled text immediately to screen readers.
 */
export function TextDecode({
  text,
  className,
  durationMs = 720,
}: TextDecodeProps) {
  const reduced = prefersReducedMotion();
  const [rendered, setRendered] = React.useState(text);

  React.useEffect(() => {
    if (!text || reduced) {
      return;
    }

    const totalFrames = Math.max(10, Math.round(durationMs / 36));
    let frame = 0;
    let timerId = 0;

    const tick = () => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      const lockedCount = Math.floor(progress * text.length);

      let next = "";
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (i < lockedCount || ch === " " || ch === "·" || ch === "—") {
          next += ch;
        } else {
          const scrambleIdx =
            (i * 7 + frame * 11) % SCRAMBLE_CHARS.length;
          next += SCRAMBLE_CHARS[scrambleIdx];
        }
      }
      setRendered(next);

      if (frame < totalFrames) {
        timerId = window.setTimeout(tick, 36);
      } else {
        setRendered(text);
      }
    };

    timerId = window.setTimeout(tick, 24);
    return () => window.clearTimeout(timerId);
  }, [text, durationMs, reduced]);

  const visibleText = reduced ? text : rendered;

  return (
    <span className={cn("inline-block", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{visibleText}</span>
    </span>
  );
}
