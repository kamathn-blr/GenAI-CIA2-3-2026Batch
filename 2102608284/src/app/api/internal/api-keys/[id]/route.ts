import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin-session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { z } from "zod";

const patchSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Admin login required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Expected { isActive: boolean }." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("api_keys")
    .update({ is_active: parsed.data.isActive })
    .eq("id", id)
    .select(
      "id, name, key_prefix, scopes, rate_limit_per_min, is_active, expires_at, last_used_at, created_at"
    )
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "API key not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ record: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Admin login required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const { error } = await supabase.from("api_keys").delete().eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: true });
}
