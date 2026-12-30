import { extractText } from "unpdf";
import type { NormalizedExtractionResult } from "@/lib/extraction/schema";
import { parseBillTextDeterministically } from "@/lib/extraction/text-bill-parser";

export type PdfExtractionOutput =
  | {
      ok: true;
      text: string;
      totalPages: number;
      result: NormalizedExtractionResult;
    }
  | {
      ok: false;
      errorCode: "PDF_CORRUPTED" | "PDF_NO_TEXT";
      message: string;
    };

/**
 * Extracts text from PDF bytes using unpdf and runs the deterministic bill parser.
 */
export async function parsePdfBill(
  pdfBytes: Uint8Array,
  defaultCurrency?: string,
): Promise<PdfExtractionOutput> {
  let extracted: { totalPages: number; text: string };
  try {
    const response = await extractText(new Uint8Array(pdfBytes), {
      mergePages: true,
    });
    extracted = {
      totalPages: response.totalPages,
      text: typeof response.text === "string" ? response.text : "",
    };
  } catch {
    return {
      ok: false,
      errorCode: "PDF_CORRUPTED",
      message:
        "Unable to read this PDF file. It may be corrupted, malformed, or password-protected.",
    };
  }

  const trimmed = extracted.text.trim();
  if (!trimmed) {
    return {
      ok: false,
      errorCode: "PDF_NO_TEXT",
      message:
        "No selectable text was found in this PDF (it may be a scanned image PDF). You can enter bill fields manually.",
    };
  }

  const result = parseBillTextDeterministically(trimmed, defaultCurrency);
  return {
    ok: true,
    text: trimmed,
    totalPages: extracted.totalPages,
    result,
  };
}
