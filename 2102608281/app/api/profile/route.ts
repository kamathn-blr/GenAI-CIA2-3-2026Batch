import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase-server";
import { errorResponse } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase-admin";
async function ensureProfile(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], user: NonNullable<Awaited<ReturnType<typeof requireUser>>["user"]>) {
  const { data, error } = await supabase.from("profiles").select("id,full_name,avatar_url,theme").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const { data: created, error: insertError } = await supabase.from("profiles").upsert({ id: user.id, full_name: String(user.user_metadata?.full_name || "") }, { onConflict: "id" }).select("id,full_name,avatar_url,theme").single();
  if (insertError) throw insertError;
  return created;
}
export async function GET(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const { supabase } = await requireUser();
    const { data: { user } } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const admin = createAdminClient();
    return NextResponse.json({ profile: { ...await ensureProfile(admin, user), email: user.email } });
  } catch (error) { return errorResponse(error); }
}
export async function PATCH(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const { supabase } = await requireUser();
    const { data: { user } } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const admin = createAdminClient();
    const body = await request.json();
    const patch: Record<string, string> = { id: user.id };
    if (typeof body.full_name === "string") patch.full_name = body.full_name.trim().slice(0, 100);
    if (["light", "dark", "system"].includes(body.theme)) patch.theme = body.theme;
    if (typeof body.avatar_url === "string" && body.avatar_url.length <= 1000) patch.avatar_url = body.avatar_url;
    if (Object.keys(patch).length === 1) return NextResponse.json({ error: "No profile changes were provided." }, { status: 400 });
    const { data, error } = await admin.from("profiles").upsert(patch, { onConflict: "id" }).select("id,full_name,avatar_url,theme").single();
    if (error) throw error;
    return NextResponse.json({ profile: { ...data, email: user.email } });
  } catch (error) { return errorResponse(error); }
}
