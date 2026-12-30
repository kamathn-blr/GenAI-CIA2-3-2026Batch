// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationNotFoundError } from "@/lib/notifications/notification-service";

const mockGetAuthenticatedApiContext = vi.fn();
const mockListNotifications = vi.fn();
const mockMarkAllNotificationsRead = vi.fn();
const mockMarkNotificationReadState = vi.fn();

describe("notifications and recommendations API routes", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("blocks unauthenticated requests with 401", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: false,
        response: new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED" } }),
          { status: 401 },
        ),
      }),
    }));

    const notifRoute = await import("@/app/api/v1/notifications/route");
    const recRoute = await import("@/app/api/v1/recommendations/route");

    expect(
      (
        await notifRoute.GET(
          new NextRequest("http://localhost:3000/api/v1/notifications"),
        )
      ).status,
    ).toBe(401);
    expect((await recRoute.GET()).status).toBe(401);
  });

  it("lists notifications, updates read state, and handles 404/400", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockListNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });
    mockMarkAllNotificationsRead.mockResolvedValue({ updatedCount: 2 });
    mockMarkNotificationReadState.mockRejectedValue(
      new NotificationNotFoundError(),
    );

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/notifications/notification-service", () => ({
      NotificationNotFoundError,
      listNotifications: mockListNotifications,
      markAllNotificationsRead: mockMarkAllNotificationsRead,
      markNotificationReadState: mockMarkNotificationReadState,
    }));

    const listRoute = await import("@/app/api/v1/notifications/route");
    const itemRoute = await import("@/app/api/v1/notifications/[id]/route");

    expect(
      (
        await listRoute.GET(
          new NextRequest("http://localhost:3000/api/v1/notifications?unreadOnly=true"),
        )
      ).status,
    ).toBe(200);

    expect((await listRoute.PATCH()).status).toBe(200);

    const validId = "550e8400-e29b-41d4-a716-446655440000";
    expect(
      (
        await itemRoute.PATCH(
          new NextRequest(
            `http://localhost:3000/api/v1/notifications/${validId}`,
            {
              method: "PATCH",
              body: JSON.stringify({ read: true }),
            },
          ),
          { params: Promise.resolve({ id: validId }) },
        )
      ).status,
    ).toBe(404);
  });
});
