import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  listNotifications,
  markAllNotificationsRead,
} from "@/lib/notifications/notification-service";
import { notificationListQuerySchema } from "@/lib/validation/notifications";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const sp = request.nextUrl.searchParams;
  const parsed = notificationListQuerySchema.safeParse({
    unreadOnly: sp.get("unreadOnly") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid notification query parameters.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await listNotifications(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "NOTIFICATIONS_FETCH_FAILED",
          message: "Unable to load notifications.",
        },
      },
      { status: 500 },
    );
  }
}

export async function PATCH() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const result = await markAllNotificationsRead(auth.supabase, auth.user.id);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "NOTIFICATIONS_UPDATE_FAILED",
          message: "Unable to mark notifications as read.",
        },
      },
      { status: 500 },
    );
  }
}
