export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json({
    ok: true,
    service: "ShellSmith API",
    version: "v1",
    status: "available",
    generationConfigured: Boolean(process.env.GEMINI_API_KEY),
    externalAuthenticationConfigured: Boolean(process.env.APP_API_KEY),
  }, { headers: { "cache-control": "no-store" } });
}
