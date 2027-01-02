import { generateResponse } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) { return generateResponse(request, false); }
