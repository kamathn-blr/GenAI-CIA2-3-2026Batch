import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        neutral:
          "border-[var(--border)] bg-[var(--ww-surface-elevated)] text-[var(--ww-text-muted)]",
        info:
          "border-[var(--border)] bg-[var(--ww-lime)]/25 text-[var(--ww-text)]",
        success:
          "border-[var(--ww-success)]/35 bg-[var(--ww-success)]/12 text-[var(--ww-success-text)]",
        warning:
          "border-[var(--ww-warning)]/35 bg-[var(--ww-warning)]/12 text-[var(--ww-warning-text)]",
        critical:
          "border-[var(--ww-critical)]/35 bg-[var(--ww-critical)]/12 text-[var(--ww-critical-text)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
