"use client";

import * as React from "react";
import Link from "next/link";
import {
  ClerkFailed,
  ClerkLoaded,
  ClerkLoading,
  SignIn,
  SignUp,
  useAuth,
  useClerk,
} from "@clerk/nextjs";
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { sanitizeRedirectPath } from "@/lib/validation/auth";

export const AUTH_REDIRECT_STATE_KEY = "ww_auth_redirect_state";
const AUTH_REDIRECT_WINDOW_MS = 15_000;

interface RedirectAttemptState {
  ts: number;
  count: number;
}

function readRedirectAttempts(): RedirectAttemptState {
  if (typeof window === "undefined") return { ts: 0, count: 0 };
  try {
    const raw = window.sessionStorage.getItem(AUTH_REDIRECT_STATE_KEY);
    if (!raw) return { ts: 0, count: 0 };
    const parsed = JSON.parse(raw) as Partial<RedirectAttemptState>;
    if (
      typeof parsed.ts === "number" &&
      typeof parsed.count === "number" &&
      Date.now() - parsed.ts <= AUTH_REDIRECT_WINDOW_MS
    ) {
      return { ts: parsed.ts, count: parsed.count };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ts: 0, count: 0 };
}

function writeRedirectAttempts(count: number): void {
  if (typeof window === "undefined") return;
  try {
    if (count <= 0) {
      window.sessionStorage.removeItem(AUTH_REDIRECT_STATE_KEY);
    } else {
      window.sessionStorage.setItem(
        AUTH_REDIRECT_STATE_KEY,
        JSON.stringify({ ts: Date.now(), count }),
      );
    }
  } catch {
    // Ignore storage write errors
  }
}

function navigateToTarget(
  targetUrl: string,
  routerReplace: (url: string) => void,
): void {
  if (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    !navigator.userAgent.toLowerCase().includes("jsdom")
  ) {
    // Full document navigation guarantees the newly synced __session cookie reaches proxy.ts
    // and bypasses any stale 307 redirect cached by Next.js App Router.
    window.location.assign(targetUrl);
    return;
  }
  routerReplace(targetUrl);
}

export function ClerkLoadingPlaceholder() {
  const [slowLoad, setSlowLoad] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setSlowLoad(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[340px] w-full flex-col justify-between gap-5 rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 shadow-sm"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-center gap-2.5 pt-1">
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--ww-accent)]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-[var(--ww-text)]">
            Preparing secure sign-in...
          </p>
        </div>

        {/* Structured auth card skeleton so the screen never looks blank while Clerk UI mounts */}
        <div aria-hidden="true" className="space-y-3 pt-1">
          <div className="h-10 w-full animate-pulse rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)]" />
          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <div className="h-2.5 w-6 rounded bg-[var(--ww-surface-elevated)]" />
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-24 rounded bg-[var(--ww-surface-elevated)]" />
            <div className="h-10 w-full animate-pulse rounded-lg border border-[var(--border)] bg-[var(--ww-surface-elevated)]" />
          </div>
          <div className="h-10 w-full animate-pulse rounded-lg bg-[#CDF22B]/30" />
        </div>
      </div>

      {slowLoad ? (
        <div className="space-y-2.5 border-t border-[var(--border)] pt-3.5 text-center text-xs text-[var(--ww-text-muted)]">
          <p>
            Taking longer than expected. If Safari&apos;s Privacy / cross-site
            tracking shield is active, disable it for{" "}
            <code>wattwise-amber.vercel.app</code> (or allow{" "}
            <code>clerk.accounts.dev</code>), or open in Chrome.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reload page</span>
            </button>
            <Link
              href="/"
              className="inline-flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]"
            >
              Back to home
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-center text-xs text-[var(--ww-text-muted)]">
          Connecting to Clerk authentication service
        </p>
      )}
    </div>
  );
}

function ClerkLoadErrorCard() {
  return (
    <div
      role="alert"
      className="w-full space-y-3 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-surface)] p-6 text-left shadow-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ww-warning)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--ww-text)]">
            Unable to load Clerk sign-in widget
          </p>
          <p className="text-xs leading-relaxed text-[var(--ww-text-muted)]">
            Your browser or privacy shield blocked{" "}
            <code>clerk.accounts.dev</code>. In Safari, disable content blockers
            / cross-site tracking prevention for this site, or open in Chrome
            and try again.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--ww-lime-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reload page</span>
        </button>
        <Link
          href="/"
          className="inline-flex h-8 items-center rounded-md border border-[var(--border)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)]"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

/**
 * Unified Clerk fallback passed directly to <SignIn fallback={...} /> and <SignUp fallback={...} />
 * so the placeholder stays visible seamlessly AFTER clerk.browser.js loads while @clerk/ui mounts,
 * and swaps to the error banner if Clerk fails to initialize.
 */
function ClerkMountFallback() {
  return (
    <div className="w-full max-w-md">
      <ClerkFailed>
        <ClerkLoadErrorCard />
      </ClerkFailed>
      <ClerkLoading>
        <ClerkLoadingPlaceholder />
      </ClerkLoading>
      <ClerkLoaded>
        <ClerkLoadingPlaceholder />
      </ClerkLoaded>
    </div>
  );
}

function ClerkRedirectingCard({
  href,
  verified,
}: {
  href: string;
  verified: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[240px] w-full max-w-md flex-col items-center justify-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 text-center shadow-sm"
    >
      <Loader2
        className="h-5 w-5 animate-spin text-[var(--ww-accent)]"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[var(--ww-text)]">
          {verified
            ? "Session verified — opening dashboard"
            : "Verifying session..."}
        </p>
        <p className="text-xs text-[var(--ww-text-muted)]">
          {verified
            ? "Opening your WattWise telemetry workspace..."
            : "Confirming browser and server authentication before opening dashboard..."}
        </p>
      </div>
      <a
        href={href}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--ww-lime-hover)]"
      >
        <span>{verified ? "Continue to Dashboard" : "Open Dashboard"}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}

function ClerkResettingCard() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[240px] w-full max-w-md flex-col items-center justify-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 text-center shadow-sm"
    >
      <Loader2
        className="h-5 w-5 animate-spin text-[var(--ww-accent)]"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[var(--ww-text)]">
          Resetting session...
        </p>
        <p className="text-xs text-[var(--ww-text-muted)]">
          Clearing stale credentials and preparing a fresh sign-in screen.
        </p>
      </div>
    </div>
  );
}

type SessionIssueReason =
  | "missing_server_session"
  | "redirect_loop"
  | "auth_misconfigured";

function ClerkSessionSyncIssueCard({
  href,
  resetting,
  reason,
  onResetSession,
  onRetrySync,
}: {
  href: string;
  resetting: boolean;
  reason: SessionIssueReason;
  onResetSession: () => void;
  onRetrySync: () => void;
}) {
  const isLoop = reason === "redirect_loop";
  const isMisconfigured = reason === "auth_misconfigured";

  const title = isLoop
    ? "Unable to complete dashboard redirect"
    : isMisconfigured
      ? "Server authentication configuration issue"
      : "Browser session needs a fresh sign-in";

  const description = isLoop
    ? "Your session is active, but the dashboard redirected back to sign-in. Retry opening the dashboard or reset your session to sign in cleanly."
    : isMisconfigured
      ? "The server cannot verify Clerk sessions because CLERK_SECRET_KEY contains invalid or masked characters. Update the full sk_test_ / sk_live_ key in deployment settings, then retry."
      : "Your browser reported a signed-in Clerk session, but server verification confirmed the session cookie is missing or expired (common when Safari’s cross-site tracking shield blocks clerk.accounts.dev). Resetting your session will let you sign in cleanly.";

  return (
    <div
      role="alert"
      className="w-full max-w-md space-y-4 rounded-xl border border-[var(--ww-warning)]/40 bg-[var(--ww-surface)] p-6 text-left shadow-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ww-warning)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--ww-text)]">{title}</p>
          <p className="text-xs leading-relaxed text-[var(--ww-text-muted)]">
            {description}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={resetting}
          onClick={onResetSession}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--primary)] px-3.5 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--ww-lime-hover)] disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{resetting ? "Resetting..." : "Reset & Sign In Fresh"}</span>
        </button>
        <button
          type="button"
          disabled={resetting}
          onClick={onRetrySync}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3 text-xs font-medium text-[var(--ww-text)] hover:bg-[var(--ww-surface-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry Dashboard</span>
        </button>
        <a
          href={href}
          className="inline-flex h-9 items-center px-2 text-xs text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]"
        >
          Open directly
        </a>
      </div>
    </div>
  );
}

/**
 * Verifies the server-side Clerk session via /api/v1/auth/session (supporting HttpOnly
 * cookies invisible to document.cookie) without blocking on unnecessary FAPI token mints,
 * and protects against real /login <-> /dashboard redirect loops.
 */
function useClerkSessionRedirect(redirectTo: string) {
  const router = useRouter();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const clerk = useClerk();
  const [issueReason, setIssueReason] =
    React.useState<SessionIssueReason | null>(null);
  const [verified, setVerified] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);
  const attemptedRef = React.useRef(false);
  const resettingRef = React.useRef(false);

  const syncAndNavigate = React.useCallback(
    async (forceAttempt = false) => {
      if (!isLoaded || !isSignedIn || resettingRef.current) return;

      const currentAttempts = forceAttempt
        ? { ts: 0, count: 0 }
        : readRedirectAttempts();

      if (!forceAttempt && currentAttempts.count >= 1) {
        setVerified(false);
        setIssueReason("redirect_loop");
        return;
      }

      setIssueReason(null);
      setVerified(false);

      try {
        if (typeof getToken === "function") {
          const token = await getToken();
          if (!token) {
            setIssueReason("missing_server_session");
            return;
          }
        }

        if (resettingRef.current) return;

        const res = await fetch("/api/v1/auth/session", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) {
          let code: string | undefined;
          try {
            const errBody = (await res.json()) as {
              error?: { code?: string };
            };
            code = errBody?.error?.code;
          } catch {
            code = undefined;
          }
          setIssueReason(
            code === "AUTH_MISCONFIGURED"
              ? "auth_misconfigured"
              : "missing_server_session",
          );
          return;
        }
        const payload = (await res.json()) as { authenticated?: boolean };
        if (!payload.authenticated) {
          setIssueReason("missing_server_session");
          return;
        }
      } catch {
        if (!resettingRef.current) {
          setIssueReason("missing_server_session");
        }
        return;
      }

      if (resettingRef.current) return;

      setVerified(true);
      writeRedirectAttempts(currentAttempts.count + 1);
      navigateToTarget(redirectTo, (url) => router.replace(url));
    },
    [getToken, isLoaded, isSignedIn, redirectTo, router],
  );

  React.useEffect(() => {
    if (
      !isLoaded ||
      !isSignedIn ||
      attemptedRef.current ||
      resettingRef.current
    ) {
      return;
    }
    attemptedRef.current = true;
    void syncAndNavigate(false);
  }, [isLoaded, isSignedIn, syncAndNavigate]);

  const handleResetSession = React.useCallback(async () => {
    resettingRef.current = true;
    setResetting(true);
    setVerified(false);
    setIssueReason(null);
    writeRedirectAttempts(0);
    try {
      await fetch("/auth/signout", {
        method: "POST",
        credentials: "include",
      }).catch(() => undefined);
      if (typeof clerk?.signOut === "function") {
        await Promise.race([
          clerk.signOut({ redirectUrl: "/login" }),
          new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
        ]);
        return;
      }
    } catch {
      // Clear stale client-side Clerk keys on signOut failure and reload /login
      try {
        for (const key of Object.keys(window.localStorage)) {
          if (key.startsWith("__clerk")) {
            window.localStorage.removeItem(key);
          }
        }
      } catch {
        // Ignore storage access errors
      }
    }
    navigateToTarget("/login", (url) => router.replace(url));
  }, [clerk, router]);

  const handleRetrySync = React.useCallback(() => {
    resettingRef.current = false;
    attemptedRef.current = false;
    void syncAndNavigate(true);
  }, [syncAndNavigate]);

  return {
    isLoaded,
    isSignedIn,
    verified,
    issueReason,
    resetting,
    handleResetSession: () => void handleResetSession(),
    handleRetrySync,
  };
}

/**
 * Outer container around Clerk <SignIn /> / <SignUp /> widgets.
 */
export function ClerkAuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col items-center">
      {children}
    </div>
  );
}

export function ClerkSignInClient() {
  const searchParams = useSearchParams();
  const redirectTo = sanitizeRedirectPath(
    searchParams.get("redirectTo") ?? undefined,
    "/dashboard",
  );
  const sessionState = useClerkSessionRedirect(redirectTo);

  if (sessionState.resetting) {
    return (
      <ClerkAuthFrame>
        <ClerkResettingCard />
      </ClerkAuthFrame>
    );
  }

  if (sessionState.isLoaded && sessionState.isSignedIn) {
    return (
      <ClerkAuthFrame>
        {sessionState.issueReason ? (
          <ClerkSessionSyncIssueCard
            href={redirectTo}
            resetting={sessionState.resetting}
            reason={sessionState.issueReason}
            onResetSession={sessionState.handleResetSession}
            onRetrySync={sessionState.handleRetrySync}
          />
        ) : (
          <ClerkRedirectingCard
            href={redirectTo}
            verified={sessionState.verified}
          />
        )}
      </ClerkAuthFrame>
    );
  }

  return (
    <ClerkAuthFrame>
      <SignIn
        routing="hash"
        signUpUrl="/signup"
        fallbackRedirectUrl={redirectTo}
        signUpFallbackRedirectUrl={redirectTo}
        fallback={<ClerkMountFallback />}
      />
    </ClerkAuthFrame>
  );
}

export function ClerkSignUpClient() {
  const sessionState = useClerkSessionRedirect("/dashboard");

  if (sessionState.resetting) {
    return (
      <ClerkAuthFrame>
        <ClerkResettingCard />
      </ClerkAuthFrame>
    );
  }

  if (sessionState.isLoaded && sessionState.isSignedIn) {
    return (
      <ClerkAuthFrame>
        {sessionState.issueReason ? (
          <ClerkSessionSyncIssueCard
            href="/dashboard"
            resetting={sessionState.resetting}
            reason={sessionState.issueReason}
            onResetSession={sessionState.handleResetSession}
            onRetrySync={sessionState.handleRetrySync}
          />
        ) : (
          <ClerkRedirectingCard
            href="/dashboard"
            verified={sessionState.verified}
          />
        )}
      </ClerkAuthFrame>
    );
  }

  return (
    <ClerkAuthFrame>
      <SignUp
        routing="hash"
        signInUrl="/login"
        forceRedirectUrl="/dashboard"
        fallbackRedirectUrl="/dashboard"
        signInFallbackRedirectUrl="/dashboard"
        fallback={<ClerkMountFallback />}
      />
    </ClerkAuthFrame>
  );
}
