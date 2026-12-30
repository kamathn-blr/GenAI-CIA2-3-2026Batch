import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  markNotificationReadState,
  NotificationNotFoundError,
} from "@/lib/notifications/notification-service";
import { uuidSchema } from "@/lib/validation/bills";
import { notificationReadUpdateSchema } from "@/lib/validation/notifications";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid notification identifier.",
        },
      },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 },
    );
  }

  const parsedBody = notificationReadUpdateSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Provide { read: boolean }.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const notification = await markNotificationReadState(
      auth.supabase,
      auth.user.id,
      parsedId.data,
      parsedBody.data.read,
    );
    return NextResponse.json({ notification });
  } catch (error) {
    if (error instanceof NotificationNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Notification not found.",
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        error: {
          code: "NOTIFICATION_UPDATE_FAILED",
          message: "Unable to update notification.",
        },
      },
      { status: 500 },
    );
  }
}
