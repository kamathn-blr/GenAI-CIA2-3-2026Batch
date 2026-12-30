import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { getOpenApiSpecification } from "@/lib/api/openapi";

export async function GET() {
  let serverUrl = "/";
  try {
    serverUrl = getServerEnv().APP_URL;
  } catch {
    serverUrl = "/";
  }

  return NextResponse.json(getOpenApiSpecification(serverUrl), {
    headers: {
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}
