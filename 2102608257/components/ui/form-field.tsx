import * as React from "react";
import { cn } from "@/lib/utils";

const baseControlClasses =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 text-sm text-[var(--ww-text)] placeholder:text-[var(--ww-text-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--ww-surface)] disabled:cursor-not-allowed disabled:opacity-60";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(baseControlClasses, "h-10", className)}
    {...props}
  />
));
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(baseControlClasses, "h-10", className)}
    {...props}
  />
));
Select.displayName = "Select";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(baseControlClasses, "min-h-24 py-2.5", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  optionalLabel?: string;
  children: React.ReactElement<{
    id?: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
  }>;
  className?: string;
}

/**
 * Accessible form field wrapper linking label, optional hint, and validation error via ARIA attributes.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  required,
  optionalLabel,
  children,
  className,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const enhancedChild = React.cloneElement(children, {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
  });

  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        htmlFor={id}
        className="flex items-center justify-between text-sm font-medium text-[var(--ww-text)]"
      >
        <span>
          {label}
          {required ? (
            <span className="ml-1 text-[var(--ww-accent)]" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        {optionalLabel ? (
          <span className="text-xs font-normal text-[var(--ww-text-muted)]">
            {optionalLabel}
          </span>
        ) : null}
      </label>

      {enhancedChild}

      {hint ? (
        <p id={hintId} className="text-xs text-[var(--ww-text-muted)]">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-[#f87171]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
