import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";

const allowed = new Set(["image/png", "image/jpeg", "image/webp"]);
export async function POST(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const { supabase } = await requireUser();
    const { data: { user } } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Your session expired. Sign in again." }, { status: 401 });
    const admin = createAdminClient();
    const form = await request.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    if (!allowed.has(file.type)) return NextResponse.json({ error: "Choose a PNG, JPG, or WebP image." }, { status: 415 });
    if (!file.size || file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "Image must be smaller than 10 MB." }, { status: 413 });
    const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await admin.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
    if (uploadError) return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 400 });
    const { data } = admin.storage.from("avatars").getPublicUrl(path);
    const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
    const { data: profile, error: updateError } = await admin.from("profiles").upsert({ id: user.id, avatar_url: avatarUrl }, { onConflict: "id" }).select("id,full_name,avatar_url,theme").single();
    if (updateError) {
      await admin.storage.from("avatars").remove([path]);
      return NextResponse.json({ error: `Profile save failed: ${updateError.message}` }, { status: 400 });
    }
    return NextResponse.json({ profile: { ...profile, email: user.email } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not upload profile photo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

