import { beforeEach, describe, expect, it } from "vitest";
import { inspectBillImageBytes } from "@/lib/extraction/image-parser";
import {
  buildBillStoragePath,
  detectMimeFromBytes,
  MAX_UPLOAD_BYTES,
  sanitizeDisplayFilename,
  UploadValidationError,
  validateBillUpload,
} from "@/lib/extraction/upload-validation";
import {
  checkRateLimit,
  resetRateLimitsForTests,
} from "@/lib/security/rate-limit";

describe("upload validation and magic byte inspection", () => {
  it("detects PDF, JPEG, and PNG magic bytes", () => {
    expect(
      detectMimeFromBytes(new TextEncoder().encode("%PDF-1.4\n...")),
    ).toBe("application/pdf");
    expect(
      detectMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00])),
    ).toBe("image/jpeg");
    expect(
      detectMimeFromBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    expect(
      detectMimeFromBytes(new TextEncoder().encode("MZ\x90\x00not-a-pdf")),
    ).toBeNull();
  });

  it("rejects empty, oversized, spoofed, and MIME-mismatched uploads", () => {
    expect(() =>
      validateBillUpload({
        bytes: new Uint8Array(0),
        filename: "empty.pdf",
      }),
    ).toThrow(UploadValidationError);

    expect(() =>
      validateBillUpload({
        bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1),
        filename: "huge.pdf",
      }),
    ).toThrow(/10 MB/);

    // Plain text renamed to .pdf
    expect(() =>
      validateBillUpload({
        bytes: new TextEncoder().encode("hello world"),
        filename: "fake.pdf",
        declaredMime: "application/pdf",
      }),
    ).toThrow(/Unsupported or corrupted/);

    // PNG bytes claiming to be PDF
    expect(() =>
      validateBillUpload({
        bytes: new Uint8Array([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
        ]),
        filename: "bill.pdf",
        declaredMime: "application/pdf",
      }),
    ).toThrow(/do not match/);
  });

  it("sanitizes filenames and builds user-scoped private storage paths", () => {
    expect(sanitizeDisplayFilename("../../etc/passwd?bad#.pdf")).toBe(
      "passwd_bad_.pdf",
    );
    expect(buildBillStoragePath("user-123", "pdf", "abc-uuid")).toBe(
      "user-123/bills/abc-uuid.pdf",
    );
  });

  it("inspects PNG IHDR and JPEG structural headers", () => {
    const validPng = new Uint8Array(24);
    validPng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    // IHDR chunk length & tag
    validPng.set([0x00, 0x00, 0x00, 0x0d], 8);
    validPng.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
    const view = new DataView(validPng.buffer);
    view.setUint32(16, 800, false);
    view.setUint32(20, 600, false);

    expect(inspectBillImageBytes(validPng, "image/png")).toEqual({
      valid: true,
      width: 800,
      height: 600,
    });

    expect(
      inspectBillImageBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "image/png")
        .valid,
    ).toBe(false);

    expect(
      inspectBillImageBytes(new Uint8Array([0xff, 0xd8, 0xff]), "image/jpeg")
        .valid,
    ).toBe(false);
  });
});

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it("enforces limit within window and resets after window passes", () => {
    const now = 1_000_000;
    expect(checkRateLimit("upload:u1", 2, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit("upload:u1", 2, 60_000, now + 1000).allowed).toBe(true);

    const blocked = checkRateLimit("upload:u1", 2, 60_000, now + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    expect(
      checkRateLimit("upload:u1", 2, 60_000, now + 61_000).allowed,
    ).toBe(true);
  });
});
