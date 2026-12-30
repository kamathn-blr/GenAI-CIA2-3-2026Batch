"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastContextValue {
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, "id">) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<
  ToastTone,
  { border: string; icon: React.ReactNode; label: string }
> = {
  info: {
    border: "border-[var(--ww-accent)]/40",
    icon: <Info className="h-4 w-4 text-[var(--ww-accent)]" aria-hidden="true" />,
    label: "Information",
  },
  success: {
    border: "border-[var(--ww-success)]/40",
    icon: <CheckCircle2 className="h-4 w-4 text-[#4ade80]" aria-hidden="true" />,
    label: "Success",
  },
  warning: {
    border: "border-[var(--ww-warning)]/40",
    icon: <AlertTriangle className="h-4 w-4 text-[#fbbf24]" aria-hidden="true" />,
    label: "Warning",
  },
  error: {
    border: "border-[var(--ww-critical)]/40",
    icon: <AlertCircle className="h-4 w-4 text-[#f87171]" aria-hidden="true" />,
    label: "Error",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const dismissToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = React.useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      setToasts((prev) => [...prev, { ...toast, id }]);

      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5000);

      return id;
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ toasts, pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const tone = toast.tone ?? "info";
          const style = TONE_STYLES[tone];
          return (
            <div
              key={toast.id}
              role="status"
              className={cn(
                "ww-toast-arc-enter pointer-events-auto flex items-start gap-3 rounded-xl border bg-[var(--ww-surface-elevated)] p-4 shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)]",
                style.border,
              )}
            >
              <span
                className={cn(
                  "mt-0.5 shrink-0",
                  tone === "success" && "ww-peak-pop",
                )}
                title={style.label}
              >
                {style.icon}
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-medium text-[var(--ww-text)]">
                  {toast.title}
                </p>
                {toast.description ? (
                  <p className="text-xs text-[var(--ww-text-muted)]">
                    {toast.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={`Dismiss notification: ${toast.title}`}
                onClick={() => dismissToast(toast.id)}
                className="rounded-md p-1 text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface)] hover:text-[var(--ww-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
