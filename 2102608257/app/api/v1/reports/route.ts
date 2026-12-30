import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  buildUserEnergyReportData,
  generateUserPdfReport,
  ReportValidationError,
} from "@/lib/reports/report-service";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { reportQuerySchema } from "@/lib/validation/reports";

const REPORTS_RATE_LIMIT = 20;
const REPORTS_RATE_WINDOW_MS = 60_000;

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "reports:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const limitResult = checkRateLimit(
    `reports:${auth.user.id}`,
    REPORTS_RATE_LIMIT,
    REPORTS_RATE_WINDOW_MS,
  );
  if (!limitResult.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message:
            "Too many report generation requests. Please wait a moment and retry.",
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limitResult.retryAfterSeconds),
        },
      },
    );
  }

  const sp = request.nextUrl.searchParams;
  const rawQuery: Record<string, unknown> = {
    preset: sp.get("preset") ?? undefined,
    from: sp.get("from"),
    to: sp.get("to"),
    currency: sp.get("currency") ?? undefined,
    sections: sp.get("sections") ?? undefined,
    tariffId: sp.get("tariffId") ?? undefined,
    targetDays: sp.get("targetDays") ?? undefined,
    format: sp.get("format") ?? undefined,
  };

  const parsed = reportQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid report query parameters.",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  try {
    if (parsed.data.format === "json") {
      const report = await buildUserEnergyReportData(
        auth.supabase,
        auth.user.id,
        rawQuery,
      );
      return NextResponse.json(
        { report },
        {
          headers: {
            "Cache-Control": "private, no-store, max-age=0",
          },
        },
      );
    }

    const { pdfBytes, filename } = await generateUserPdfReport(
      auth.supabase,
      auth.user.id,
      rawQuery,
    );
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(pdfBytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: err.message,
            details: err.details,
          },
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "REPORT_GENERATION_FAILED",
          message: "Unable to generate your PDF report right now.",
        },
      },
      { status: 500 },
    );
  }
}
