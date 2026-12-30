"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "relative overflow-hidden inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:pointer-events-none disabled:opacity-50 hover:-translate-y-[1px] active:translate-y-[0.5px] active:scale-x-[1.015] active:scale-y-[0.97]",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_2px_10px_rgba(205,242,43,0.22)] hover:bg-[var(--ww-lime-hover)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_14px_rgba(205,242,43,0.34)]",
        secondary:
          "bg-[var(--secondary)] text-[var(--secondary-foreground)] border border-[var(--border)] shadow-sm hover:bg-[var(--ww-surface-hover)]",
        ghost:
          "text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-elevated)] hover:text-[var(--ww-text)]",
        outline:
          "border border-[var(--border)] bg-transparent text-[var(--ww-text)] hover:bg-[var(--ww-surface-elevated)]",
        destructive:
          "bg-[var(--destructive)] text-[var(--destructive-foreground)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_2px_10px_rgba(220,38,38,0.2)] hover:bg-[#dc2626]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-lg px-6",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

interface RipplePoint {
  id: number;
  x: number;
  y: number;
  size: number;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      type = "button",
      onPointerDown,
      onPointerCancel,
      onPointerLeave,
      children,
      ...props
    },
    ref,
  ) => {
    const [ripples, setRipples] = React.useState<RipplePoint[]>([]);

    function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      onPointerDown?.(event);
      if (props.disabled) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.width > 0 ? event.clientX - rect.left : rect.width / 2;
      const y = rect.height > 0 ? event.clientY - rect.top : rect.height / 2;
      const rippleSize = Math.max(rect.width, rect.height, 44) * 1.4;
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size: rippleSize }]);
    }

    // Interruptible motion: cancel lingering ripple if pointer leaves or cancels mid-press
    function clearRipples() {
      setRipples([]);
    }

    return (
      <button
        ref={ref}
        type={type}
        onPointerDown={handlePointerDown}
        onPointerCancel={(e) => {
          clearRipples();
          onPointerCancel?.(e);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
        }}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            aria-hidden="true"
            className="ww-origin-ripple"
            style={{
              left: `${ripple.x}px`,
              top: `${ripple.y}px`,
              width: `${ripple.size}px`,
              height: `${ripple.size}px`,
            }}
            onAnimationEnd={() =>
              setRipples((prev) => prev.filter((item) => item.id !== ripple.id))
            }
          />
        ))}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
