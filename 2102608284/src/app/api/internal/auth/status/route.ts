import { connection, NextResponse } from "next/server";
import {
  isAdminAuthConfigured,
  isAdminAuthenticated,
} from "@/lib/auth/admin-session";
import { getGeminiModelName, isGeminiConfigured } from "@/lib/gemini/enrich";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({
    authenticated,
    config: {
      geminiConfigured: isGeminiConfigured(),
      geminiModel: getGeminiModelName(),
      supabaseConfigured: isSupabaseConfigured(),
      adminAuthConfigured: isAdminAuthConfigured(),
    },
  });
}
