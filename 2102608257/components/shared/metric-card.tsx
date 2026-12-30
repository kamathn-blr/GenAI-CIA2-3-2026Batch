import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { NumberOdometer } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export interface MetricCardProps {
  label: string;
  value: string;
  unit?: string;
  caption?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  staggerIndex?: number;
  className?: string;
}

/**
 * Summary metric card using tabular numerals, layered depth, and subtle follow-through hover.
 */
export function MetricCard({
  label,
  value,
  unit,
  caption,
  icon,
  badge,
  staggerIndex,
  className,
}: MetricCardProps) {
  return (
    <Card
      style={
        staggerIndex !== undefined
          ? ({ "--stagger-index": staggerIndex } as React.CSSProperties)
          : undefined
      }
      className={cn(
        "group h-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[var(--ww-accent)]/45",
        staggerIndex !== undefined && "ww-stagger-item",
        className,
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--ww-text-muted)]">
            {label}
          </p>
          {icon ? (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)] text-[var(--ww-accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-transform duration-200 delay-[35ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-105 group-hover:-rotate-3">
              {icon}
            </span>
          ) : null}
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <NumberOdometer
            value={value}
            className="text-2xl font-semibold tracking-tight text-[var(--ww-text)] sm:text-3xl"
          />
          {unit ? (
            <span className="text-xs font-medium text-[var(--ww-text-muted)]">
              {unit}
            </span>
          ) : null}
        </div>
        {caption || badge ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {caption ? (
              <p className="text-xs text-[var(--ww-text-muted)]">{caption}</p>
            ) : (
              <span />
            )}
            {badge}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
