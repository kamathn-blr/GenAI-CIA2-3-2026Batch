import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth/admin-session";
import { generateApiKey } from "@/lib/auth/api-keys";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { createApiKeySchema } from "@/lib/validation/schemas";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Admin login required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase is not configured yet.",
      },
      { status: 503 }
    );
  }

  const { data: keys, error } = await supabase
    .from("api_keys")
    .select(
      "id, name, key_prefix, scopes, rate_limit_per_min, is_active, expires_at, last_used_at, created_at"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  // Fetch recent usage counts per key
  const { data: logs } = await supabase
    .from("api_usage_logs")
    .select("api_key_id, status_code, endpoint, method, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  const countMap = new Map<string, number>();
  for (const row of logs ?? []) {
    if (row.api_key_id) {
      countMap.set(row.api_key_id, (countMap.get(row.api_key_id) ?? 0) + 1);
    }
  }

  const enriched = (keys ?? []).map((k) => ({
    ...k,
    recent_requests: countMap.get(k.id) ?? 0,
  }));

  return NextResponse.json({
    keys: enriched,
    recentLogs: (logs ?? []).slice(0, 20),
  });
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "Admin login required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      {
        error: "SUPABASE_NOT_CONFIGURED",
        message: "Supabase is not configured yet.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = createApiKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "Please provide a valid key name and at least one scope.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { rawKey, keyPrefix, keyHash } = generateApiKey();
  const expiresAt = parsed.data.expiresInDays
    ? new Date(Date.now() + parsed.data.expiresInDays * 86_400_000).toISOString()
    : null;

  const { data, error } = await supabase
    .from("api_keys")
    .insert({
      name: parsed.data.name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: parsed.data.scopes,
      rate_limit_per_min: parsed.data.rateLimitPerMin,
      expires_at: expiresAt,
      is_active: true,
    })
    .select(
      "id, name, key_prefix, scopes, rate_limit_per_min, is_active, expires_at, created_at"
    )
    .single();

  if (error) {
    return NextResponse.json(
      { error: "DB_ERROR", message: error.message },
      { status: 500 }
    );
  }

  // Raw key is returned ONCE upon creation and never stored or shown again.
  return NextResponse.json(
    {
      apiKey: rawKey,
      record: data,
      notice: "Copy this API key now. For security, it will never be shown again.",
    },
    { status: 201 }
  );
}
