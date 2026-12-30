import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { getOwnProfile, updateOwnProfile } from "@/lib/auth/profile-service";
import { updateProfileSchema } from "@/lib/validation/auth";

export async function GET() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const profile = await getOwnProfile(auth.supabase, auth.user.id);
    return NextResponse.json(
      {
        profile: {
          ...profile,
          email: auth.user.email ?? null,
        },
      },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "PROFILE_FETCH_FAILED",
          message: "Unable to load profile right now.",
        },
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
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

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid profile settings.",
          details: parsed.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  try {
    const profile = await updateOwnProfile(
      auth.supabase,
      auth.user.id,
      parsed.data,
    );
    return NextResponse.json({
      profile: {
        ...profile,
        email: auth.user.email ?? null,
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "PROFILE_UPDATE_FAILED",
          message: "Unable to update profile settings.",
        },
      },
      { status: 500 },
    );
  }
}
