import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin-session";
import { requireClerkSession } from "@/lib/auth/require-clerk";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireClerkSession();
  if (!session.ok) return session.response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "SUPABASE_NOT_CONFIGURED", message: "Supabase not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const { data, error } = await supabase
    .from("datasets")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }
  if (!data) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Dataset not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ dataset: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Admin login required to delete saved datasets." },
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
  const { error } = await supabase.from("datasets").delete().eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: true });
}
