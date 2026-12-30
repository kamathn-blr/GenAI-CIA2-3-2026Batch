import { NextResponse, type NextRequest } from "next/server";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  listExtractions,
  uploadAndExtractBill,
} from "@/lib/extraction/extraction-service";
import { UploadValidationError } from "@/lib/extraction/upload-validation";
import { checkRateLimit } from "@/lib/security/rate-limit";

const UPLOAD_RATE_LIMIT = 10;
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;

export async function GET() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const extractions = await listExtractions(auth.supabase, auth.user.id);
    return NextResponse.json({ extractions });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "EXTRACTIONS_FETCH_FAILED",
          message: "Unable to load bill extractions.",
        },
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const rate = checkRateLimit(
    `upload:${auth.user.id}`,
    UPLOAD_RATE_LIMIT,
    UPLOAD_WINDOW_MS,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Too many uploads. Retry in ${rate.retryAfterSeconds} seconds.`,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_MULTIPART",
          message: "Request must be multipart/form-data containing a file.",
        },
      },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (
    !file ||
    typeof file === "string" ||
    typeof file.arrayBuffer !== "function"
  ) {
    return NextResponse.json(
      {
        error: {
          code: "MISSING_FILE",
          message: "Select a PDF, JPEG, or PNG bill file to upload.",
        },
      },
      { status: 400 },
    );
  }

  let defaultCurrency = "INR";
  try {
    const profile = await getOwnProfile(auth.supabase, auth.user.id);
    defaultCurrency = profile.preferred_currency;
  } catch {
    // Non-fatal fallback
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const filename =
      "name" in file && typeof file.name === "string"
        ? file.name
        : "bill-document";
    const extraction = await uploadAndExtractBill({
      supabase: auth.supabase,
      userId: auth.user.id,
      bytes,
      filename,
      declaredMime: file.type,
      defaultCurrency,
    });
    return NextResponse.json({ extraction }, { status: 201 });
  } catch (error) {
    if (error instanceof UploadValidationError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "EXTRACTION_UPLOAD_FAILED",
          message: "Unable to process uploaded bill right now.",
        },
      },
      { status: 500 },
    );
  }
}
