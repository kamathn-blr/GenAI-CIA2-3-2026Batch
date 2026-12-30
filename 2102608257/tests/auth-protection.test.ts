import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockGetSupabasePublicConfig = vi.fn();
const mockCreateServerClient = vi.fn();
const mockGetAuthenticatedApiContext = vi.fn();
const mockGetOwnProfile = vi.fn();
const mockUpdateOwnProfile = vi.fn();
const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

vi.mock("@/lib/supabase/config", () => ({
  getSupabasePublicConfig: () => mockGetSupabasePublicConfig(),
  isSupabaseConfigured: () => mockGetSupabasePublicConfig() !== null,
  getSupabaseServiceConfig: () => null,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => mockCreateServerClient(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

describe("route protection and auth boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateServerClient.mockReturnValue({
      auth: {
        getUser: mockGetUser,
      },
    });
  });

  it("blocks protected routes when Supabase is not configured (fails closed)", async () => {
    mockGetSupabasePublicConfig.mockReturnValue(null);
    const { updateSessionAndEnforceAuth } = await import(
      "@/lib/supabase/proxy"
    );

    const req = new NextRequest("http://localhost:3000/dashboard");
    const res = await updateSessionAndEnforceAuth(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login?redirectTo=%2Fdashboard",
    );
  });

  it("redirects unauthenticated users away from protected routes to login", async () => {
    mockGetSupabasePublicConfig.mockReturnValue({
      url: "https://example.supabase.co",
      anonKey: "anon-key",
    });
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { updateSessionAndEnforceAuth } = await import(
      "@/lib/supabase/proxy"
    );

    for (const path of [
      "/dashboard",
      "/bills",
      "/analytics",
      "/anomalies",
      "/assistant",
      "/forecast",
      "/tariffs",
      "/reports",
      "/settings",
    ]) {
      const req = new NextRequest(`http://localhost:3000${path}`);
      const res = await updateSessionAndEnforceAuth(req);
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(
        `http://localhost:3000/login?redirectTo=${encodeURIComponent(path)}`,
      );
    }
  });

  it("allows authenticated users onto protected routes and redirects them from /login", async () => {
    mockGetSupabasePublicConfig.mockReturnValue({
      url: "https://example.supabase.co",
      anonKey: "anon-key",
    });
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "user@example.com" } },
      error: null,
    });

    const { updateSessionAndEnforceAuth } = await import(
      "@/lib/supabase/proxy"
    );

    const dashRes = await updateSessionAndEnforceAuth(
      new NextRequest("http://localhost:3000/dashboard"),
    );
    expect(dashRes.status).toBe(200);

    const loginRes = await updateSessionAndEnforceAuth(
      new NextRequest("http://localhost:3000/login"),
    );
    expect(loginRes.status).toBe(307);
    expect(loginRes.headers.get("location")).toBe(
      "http://localhost:3000/dashboard",
    );
  });
});

describe("profile API route isolation and validation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("returns 401 on GET and PATCH /api/v1/profile when unauthenticated", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: false,
        response: new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED" } }),
          { status: 401 },
        ),
      }),
    }));

    const { GET, PATCH } = await import("@/app/api/v1/profile/route");

    const getRes = await GET();
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new NextRequest("http://localhost:3000/api/v1/profile", {
        method: "PATCH",
        body: JSON.stringify({
          display_name: "Hacker",
          preferred_currency: "USD",
          timezone: "UTC",
        }),
      }),
    );
    expect(patchRes.status).toBe(401);
  });

  it("returns 400 on invalid PATCH payload and scopes valid updates to auth.user.id", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-123", email: "user@example.com" },
      supabase: fakeSupabase,
    });
    mockGetOwnProfile.mockResolvedValue({
      id: "user-123",
      display_name: "Alex",
      preferred_currency: "INR",
      timezone: "Asia/Kolkata",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    });
    mockUpdateOwnProfile.mockResolvedValue({
      id: "user-123",
      display_name: "Alex Updated",
      preferred_currency: "USD",
      timezone: "UTC",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-02T00:00:00Z",
    });

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/auth/profile-service", () => ({
      getOwnProfile: mockGetOwnProfile,
      updateOwnProfile: mockUpdateOwnProfile,
    }));

    const { GET, PATCH } = await import("@/app/api/v1/profile/route");

    const getRes = await GET();
    expect(getRes.status).toBe(200);
    expect(mockGetOwnProfile).toHaveBeenCalledWith(fakeSupabase, "user-123");

    const badRes = await PATCH(
      new NextRequest("http://localhost:3000/api/v1/profile", {
        method: "PATCH",
        body: JSON.stringify({
          preferred_currency: "INVALID",
          timezone: "Bad/Zone",
        }),
      }),
    );
    expect(badRes.status).toBe(400);

    const okRes = await PATCH(
      new NextRequest("http://localhost:3000/api/v1/profile", {
        method: "PATCH",
        body: JSON.stringify({
          id: "other-user-id-ignored",
          display_name: "Alex Updated",
          preferred_currency: "usd",
          timezone: "UTC",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect(mockUpdateOwnProfile).toHaveBeenCalledWith(
      fakeSupabase,
      "user-123",
      {
        display_name: "Alex Updated",
        preferred_currency: "USD",
        timezone: "UTC",
      },
    );
  });
});
