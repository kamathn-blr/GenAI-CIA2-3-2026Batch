import { NextResponse } from "next/server";
import { requireClerkSession } from "@/lib/auth/require-clerk";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { saveDatasetSchema } from "@/lib/validation/schemas";
import type { DatasetProfile } from "@/lib/profiler/types";

export async function GET() {
  const session = await requireClerkSession();
  if (!session.ok) return session.response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message:
          "Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable saved dataset history.",
        datasets: [],
      },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from("datasets")
    .select(
      "id, name, source, row_count, column_count, quality_score, missing_cells, duplicate_rows, ai_enriched, created_at, updated_at"
    )
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ datasets: data ?? [] });
}

export async function POST(req: Request) {
  const session = await requireClerkSession();
  if (!session.ok) return session.response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message:
          "Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to save dataset profiles.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = saveDatasetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "Invalid dataset save payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const profile = parsed.data.profile as unknown as Partial<DatasetProfile>;

  const { data, error } = await supabase
    .from("datasets")
    .insert({
      name: parsed.data.name,
      source: "ui",
      row_count: Number(profile.rowCount ?? 0),
      column_count: Number(profile.columnCount ?? 0),
      quality_score: Number(profile.quality?.overallScore ?? 0),
      missing_cells: Number(profile.missingCells ?? 0),
      duplicate_rows: Number(profile.duplicateRowCount ?? 0),
      ai_enriched: parsed.data.aiEnriched,
      profile_json: parsed.data.profile,
      dictionary_json: parsed.data.dictionary,
    })
    .select(
      "id, name, source, row_count, column_count, quality_score, missing_cells, duplicate_rows, ai_enriched, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ dataset: data }, { status: 201 });
}
