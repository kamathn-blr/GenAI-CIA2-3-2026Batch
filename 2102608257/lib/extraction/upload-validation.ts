import type { BillUploadMimeType } from "@/types/database";

export const BILL_DOCUMENTS_BUCKET = "bill-documents";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

export const ALLOWED_UPLOAD_MIME_TYPES: readonly BillUploadMimeType[] = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const MIME_TO_EXT: Record<BillUploadMimeType, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

const EXT_TO_MIME: Record<string, BillUploadMimeType> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export class UploadValidationError extends Error {
  status: number;
  code: string;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "UploadValidationError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Inspects file magic bytes to detect supported PDF, JPEG, or PNG content
 * rather than trusting client-supplied filenames or MIME headers.
 */
export function detectMimeFromBytes(
  bytes: Uint8Array,
): BillUploadMimeType | null {
  if (bytes.length < 4) {
    return null;
  }

  // %PDF-
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // JPEG SOI marker: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
}

export function sanitizeDisplayFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "bill-document";
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").trim();
  return (cleaned || "bill-document").slice(0, 200);
}

export interface ValidatedUpload {
  bytes: Uint8Array;
  detectedMime: BillUploadMimeType;
  extension: string;
  sizeBytes: number;
  safeFilename: string;
}

/**
 * Validates size, content magic bytes, and declared MIME consistency.
 */
export function validateBillUpload(input: {
  bytes: Uint8Array;
  filename: string;
  declaredMime?: string | null;
}): ValidatedUpload {
  const { bytes, filename, declaredMime } = input;

  if (bytes.byteLength === 0) {
    throw new UploadValidationError(
      "EMPTY_FILE",
      "Uploaded file is empty.",
      400,
    );
  }

  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new UploadValidationError(
      "FILE_TOO_LARGE",
      "File exceeds the 10 MB upload limit.",
      413,
    );
  }

  const detectedMime = detectMimeFromBytes(bytes);
  if (!detectedMime) {
    throw new UploadValidationError(
      "UNSUPPORTED_FILE_TYPE",
      "Unsupported or corrupted file. Upload a valid PDF, JPEG, or PNG document.",
      415,
    );
  }

  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    declaredMime !== detectedMime &&
    !(declaredMime === "image/jpg" && detectedMime === "image/jpeg")
  ) {
    throw new UploadValidationError(
      "MIME_MISMATCH",
      "File contents do not match the declared file type.",
      415,
    );
  }

  const safeFilename = sanitizeDisplayFilename(filename);
  const dotIdx = safeFilename.lastIndexOf(".");
  if (dotIdx > 0 && dotIdx < safeFilename.length - 1) {
    const rawExt = safeFilename.slice(dotIdx + 1).toLowerCase();
    const expectedMime = EXT_TO_MIME[rawExt];
    if (!expectedMime || expectedMime !== detectedMime) {
      throw new UploadValidationError(
        "MIME_MISMATCH",
        "File extension does not match the detected file content.",
        415,
      );
    }
  }

  return {
    bytes,
    detectedMime,
    extension: MIME_TO_EXT[detectedMime],
    sizeBytes: bytes.byteLength,
    safeFilename,
  };
}

/**
 * Generates a private user-scoped object path `{userId}/bills/{randomId}.{ext}`.
 */
export function buildBillStoragePath(
  userId: string,
  extension: string,
  randomId: string = crypto.randomUUID(),
): string {
  return `${userId}/bills/${randomId}.${extension}`;
}
