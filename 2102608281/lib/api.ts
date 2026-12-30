import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";
export function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  console.error("ResearchIQ API:", message);
  return NextResponse.json({ error: message }, { status: 500 });
}
export async function readJson<T>(request: Request, schema: ZodSchema<T>) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) throw new Error(parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; "));
  return parsed.data;
}
