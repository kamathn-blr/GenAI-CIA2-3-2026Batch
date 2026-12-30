"use client";

import * as React from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

let lastPointerOrigin = "50% 50%";
const originListeners = new Set<() => void>();
let pointerHookInstalled = false;

function ensurePointerOriginListener() {
  if (pointerHookInstalled || typeof window === "undefined") return;
  pointerHookInstalled = true;
  window.addEventListener(
    "pointerdown",
    (event) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const xPct = Math.round((event.clientX / vw) * 100);
      const yPct = Math.round((event.clientY / vh) * 100);
      lastPointerOrigin = `${xPct}% ${yPct}%`;
      originListeners.forEach((cb) => cb());
    },
    { passive: true },
  );
}

function subscribePointerOrigin(cb: () => void) {
  ensurePointerOriginListener();
  originListeners.add(cb);
  return () => {
    originListeners.delete(cb);
  };
}

function getPointerOriginSnapshot() {
  return lastPointerOrigin;
}

function getServerPointerOriginSnapshot() {
  return "50% 50%";
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Accessible modal dialog with Escape-to-close, backdrop dismissal, and ARIA labeling.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: DialogProps) {
  const titleId = React.useId();
  const descriptionId = React.useId();
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const transformOrigin = React.useSyncExternalStore(
    subscribePointerOrigin,
    getPointerOriginSnapshot,
    getServerPointerOriginSnapshot,
  );

  React.useEffect(() => {
    if (!open) return;

    const previousFocused = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocused?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="ww-backdrop-enter fixed inset-0 bg-black/70 backdrop-blur-xs"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        style={{ transformOrigin }}
        className={cn(
          "ww-dialog-enter relative z-10 w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.06)]",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="text-lg font-semibold text-[var(--ww-text)]"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="text-sm text-[var(--ww-text-muted)]"
              >
                {description}
              </p>
            ) : null}
          </div>
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  pending = false,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button
          variant={destructive ? "destructive" : "default"}
          onClick={onConfirm}
          disabled={pending}
        >
          {pending ? "Processing..." : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
