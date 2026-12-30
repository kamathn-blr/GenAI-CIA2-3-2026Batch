import type { BillUploadMimeType } from "@/types/database";

export interface ImageInspectionResult {
  valid: boolean;
  width?: number;
  height?: number;
  errorCode?: "IMAGE_CORRUPTED";
  message?: string;
}

/**
 * Performs deterministic structural validation on JPEG and PNG headers before AI/manual processing.
 */
export function inspectBillImageBytes(
  bytes: Uint8Array,
  mimeType: Extract<BillUploadMimeType, "image/jpeg" | "image/png">,
): ImageInspectionResult {
  if (mimeType === "image/png") {
    // PNG must start with 8-byte signature + IHDR chunk (at least 24 bytes)
    if (bytes.length < 24) {
      return {
        valid: false,
        errorCode: "IMAGE_CORRUPTED",
        message: "PNG image is truncated or malformed.",
      };
    }

    const ihdrTag = String.fromCharCode(
      bytes[12],
      bytes[13],
      bytes[14],
      bytes[15],
    );
    if (ihdrTag !== "IHDR") {
      return {
        valid: false,
        errorCode: "IMAGE_CORRUPTED",
        message: "PNG header is malformed.",
      };
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width === 0 || height === 0) {
      return {
        valid: false,
        errorCode: "IMAGE_CORRUPTED",
        message: "PNG dimensions are invalid.",
      };
    }

    return { valid: true, width, height };
  }

  // JPEG: must start with FFD8FF and have enough bytes to contain an image segment
  if (
    bytes.length < 16 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff
  ) {
    return {
      valid: false,
      errorCode: "IMAGE_CORRUPTED",
      message: "JPEG image is truncated or malformed.",
    };
  }

  return { valid: true };
}
