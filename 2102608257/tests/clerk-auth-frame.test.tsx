import * as React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReplace = vi.fn();
const mockGetToken = vi.fn<() => Promise<string | null>>();
const mockSignOut = vi.fn<() => Promise<void>>();
let mockAuthState = { isLoaded: true, isSignedIn: false };
let mockClerkStatus: "loading" | "ready" | "error" = "ready";
let mockClerkLoaded = true;
let mockSearchRedirect: string | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => "/dashboard",
  useSearchParams: () => ({
    get: (key: string) => (key === "redirectTo" ? mockSearchRedirect : null),
  }),
}));

vi.mock("@clerk/nextjs", () => ({
  ClerkLoading: ({ children }: { children: React.ReactNode }) =>
    mockClerkStatus === "loading" ? <>{children}</> : null,
  ClerkLoaded: ({ children }: { children: React.ReactNode }) =>
    mockClerkLoaded && mockClerkStatus === "ready" ? <>{children}</> : null,
  ClerkFailed: ({ children }: { children: React.ReactNode }) =>
    mockClerkStatus === "error" ? <>{children}</> : null,
  useAuth: () => ({
    ...mockAuthState,
    getToken: mockGetToken,
  }),
  useClerk: () => ({
    signOut: mockSignOut,
  }),
  SignIn: ({
    fallback,
    fallbackRedirectUrl,
  }: {
    fallback?: React.ReactNode;
    fallbackRedirectUrl?: string;
  }) => (
    <div data-testid="clerk-signin-stub" data-redirect={fallbackRedirectUrl}>
      {fallback}
    </div>
  ),
  SignUp: ({ fallback }: { fallback?: React.ReactNode }) => (
    <div data-testid="clerk-signup-stub">{fallback}</div>
  ),
}));

import {
  AUTH_REDIRECT_STATE_KEY,
  ClerkLoadingPlaceholder,
  ClerkSignInClient,
  ClerkSignUpClient,
} from "@/components/auth/clerk-auth-frame";
import { AppShell } from "@/components/layout/app-shell";

describe("ClerkAuthFrame fallback & server-verified redirect behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockAuthState = { isLoaded: true, isSignedIn: false };
    mockClerkStatus = "ready";
    mockClerkLoaded = true;
    mockSearchRedirect = null;
    mockGetToken.mockResolvedValue("fresh-clerk-jwt");
    mockSignOut.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("keeps fallback skeleton visible after clerk-js loads while @clerk/ui mounts", () => {
    mockClerkStatus = "ready";
    mockClerkLoaded = true;
    render(<ClerkSignInClient />);

    expect(screen.getByTestId("clerk-signin-stub")).toBeTruthy();
    expect(screen.getByText("Preparing secure sign-in...")).toBeTruthy();
  });

  it("renders Safari troubleshooting & reload notice when Clerk fails to initialize", () => {
    mockClerkStatus = "error";
    mockClerkLoaded = false;
    render(<ClerkSignUpClient />);

    expect(
      screen.getByText("Unable to load Clerk sign-in widget"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
  });

  it("surfaces Safari privacy shield hint after 2.5s if Clerk UI is stalled", () => {
    vi.useFakeTimers();
    render(<ClerkLoadingPlaceholder />);

    expect(screen.queryByRole("button", { name: "Reload page" })).toBeNull();

    act(() => {
      vi.advanceTimersByTime(2600);
    });

    expect(screen.getByRole("button", { name: "Reload page" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" })).toBeTruthy();
  });

  it("redirects cleanly when HttpOnly cookie is invisible to document.cookie but server verifies session", async () => {
    mockAuthState = { isLoaded: true, isSignedIn: true };
    mockSearchRedirect = "/analytics";

    // Simulate HttpOnly cookie invisible to browser JS
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => "",
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ authenticated: true }), { status: 200 }),
      );

    render(<ClerkSignInClient />);

    await waitFor(() => {
      expect(mockGetToken).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith("/api/v1/auth/session", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      expect(mockReplace).toHaveBeenCalledWith("/analytics");
    });

    expect(
      screen.queryByText("Browser session needs a fresh sign-in"),
    ).toBeNull();
    expect(
      screen.getByText("Session verified — opening dashboard"),
    ).toBeTruthy();
  });

  it("shows recoverable warning only when server-side verification confirms missing or expired session", async () => {
    mockAuthState = { isLoaded: true, isSignedIn: true };
    mockSearchRedirect = "/dashboard";

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Auth required" } }),
        { status: 401 },
      ),
    );

    render(<ClerkSignInClient />);

    await waitFor(() => {
      expect(
        screen.getByText("Browser session needs a fresh sign-in"),
      ).toBeTruthy();
    });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Reset & Sign In Fresh/i }),
    ).toBeTruthy();
  });

  it("clears redirect-attempt state on protected route mount and ignores expired stale state", async () => {
    window.sessionStorage.setItem(
      AUTH_REDIRECT_STATE_KEY,
      JSON.stringify({ ts: Date.now(), count: 1 }),
    );

    render(
      <AppShell activeHref="/dashboard" pageTitle="Dashboard">
        <div>Workspace ready</div>
      </AppShell>,
    );

    await waitFor(() => {
      expect(window.sessionStorage.getItem(AUTH_REDIRECT_STATE_KEY)).toBeNull();
    });
    cleanup();

    // Expired stale state (>15s old) must not block a later valid sign-in
    window.sessionStorage.setItem(
      AUTH_REDIRECT_STATE_KEY,
      JSON.stringify({ ts: Date.now() - 30_000, count: 1 }),
    );
    mockAuthState = { isLoaded: true, isSignedIn: true };
    mockSearchRedirect = "/dashboard";

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ authenticated: true }), { status: 200 }),
    );

    render(<ClerkSignInClient />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("breaks real /login <-> /dashboard redirect loops without silently signing out authenticated users", async () => {
    mockAuthState = { isLoaded: true, isSignedIn: true };
    mockSearchRedirect = "/dashboard";
    window.sessionStorage.setItem(
      AUTH_REDIRECT_STATE_KEY,
      JSON.stringify({ ts: Date.now(), count: 1 }),
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    render(<ClerkSignInClient />);

    expect(
      screen.getByText("Unable to complete dashboard redirect"),
    ).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Reset & Sign In Fresh/i }),
    );

    expect(screen.getByText("Resetting session...")).toBeTruthy();

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
  });

  it("shows Verifying session before server confirms and surfaces AUTH_MISCONFIGURED cleanly without blaming browser cookies", async () => {
    mockAuthState = { isLoaded: true, isSignedIn: true };
    mockSearchRedirect = "/dashboard";

    let resolveFetch!: (res: Response) => void;
    const pendingFetch = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(pendingFetch);

    render(<ClerkSignInClient />);

    // Must not falsely claim "Session verified" while still checking server session
    await waitFor(() => {
      expect(screen.getByText("Verifying session...")).toBeTruthy();
    });
    expect(screen.queryByText("Session verified — opening dashboard")).toBeNull();

    await act(async () => {
      resolveFetch(
        new Response(
          JSON.stringify({
            error: {
              code: "AUTH_MISCONFIGURED",
              message: "Invalid secret key format",
            },
          }),
          { status: 503 },
        ),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText("Server authentication configuration issue"),
      ).toBeTruthy();
    });
    expect(
      screen.queryByText("Browser session needs a fresh sign-in"),
    ).toBeNull();
  });
});
