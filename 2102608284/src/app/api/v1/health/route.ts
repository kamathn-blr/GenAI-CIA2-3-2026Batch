import { apiSuccess } from "@/lib/api/responses";
import { getGeminiModelName, isGeminiConfigured } from "@/lib/gemini/enrich";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  return apiSuccess({
    status: "ok",
    service: "Dataset Profiling and Automatic Data Dictionary Generator API",
    submissionStatus: "pending_faculty_review",
    externalAccessCheckpoint:
      "Structured API key auth/authz must be reviewed and verified with Supabase before enabling external submission access.",
    dependencies: {
      gemini: isGeminiConfigured() ? "configured" : "not_configured",
      geminiModel: getGeminiModelName(),
      supabase: isSupabaseConfigured() ? "configured" : "not_configured",
    },
  });
}
