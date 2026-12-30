import { describe, expect, it, vi } from "vitest";
import { getGroqModelCapabilities } from "@/lib/ai/capabilities";
import type { AIProvider } from "@/lib/ai/provider";
import { runHybridExtractionPipeline } from "@/lib/extraction/extraction-service";
import { parsePdfBill } from "@/lib/extraction/pdf-parser";
import { isExtractionSufficientlyComplete } from "@/lib/extraction/schema";
import { parseBillTextDeterministically } from "@/lib/extraction/text-bill-parser";

/**
 * Builds a minimal valid PDF 1.4 document with embedded text for testing unpdf extraction.
 */
function buildMinimalPdf(lines: string[]): Uint8Array {
  const escaped = lines
    .map((line) => `(${line.replace(/[()\\]/g, "\\$&")}) Tj 0 -16 Td`)
    .join(" ");
  const contentStream = `BT /F1 12 Tf 72 720 Td ${escaped} ET`;

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${contentStream.length} >> stream\n${contentStream}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

describe("deterministic text and PDF extraction", () => {
  it("extracts complete electricity bill fields deterministically with high confidence", () => {
    const sample = `
      Provider: BESCOM
      Billing Period: 01 Jan 2026 to 31 Jan 2026
      Previous Reading: 1200
      Current Reading: 1520.5
      Units Consumed: 320.5 kWh
      Total Amount: INR 2,450.75
      Due Date: 12 Feb 2026
    `;

    const result = parseBillTextDeterministically(sample, "INR");
    expect(result.fields.provider_name).toBe("BESCOM");
    expect(result.fields.billing_period_start).toBe("2026-01-01");
    expect(result.fields.billing_period_end).toBe("2026-01-31");
    expect(result.fields.units_consumed_kwh).toBe(320.5);
    expect(result.fields.total_amount).toBe(2450.75);
    expect(result.fields.currency).toBe("INR");
    expect(result.fields.previous_meter_reading).toBe(1200);
    expect(result.fields.current_meter_reading).toBe(1520.5);
    expect(result.fields.due_date).toBe("2026-02-12");
    expect(isExtractionSufficientlyComplete(result)).toBe(true);
  });

  it("handles incomplete or empty text honestly", () => {
    const partial = parseBillTextDeterministically("BESCOM Electricity Statement");
    expect(partial.fields.provider_name).toBe("BESCOM");
    expect(partial.fields.total_amount).toBeNull();
    expect(isExtractionSufficientlyComplete(partial)).toBe(false);

    const empty = parseBillTextDeterministically("   ");
    expect(empty.overallConfidence).toBe(0);
    expect(empty.warnings.length).toBeGreaterThan(0);
  });

  it("extracts text from a valid PDF and rejects corrupted PDF bytes safely", async () => {
    const validPdf = buildMinimalPdf([
      "Provider: Tata Power",
      "Billing Period: 2026-02-01 to 2026-02-28",
      "Units Consumed: 280 kWh",
      "Total Amount: INR 1950.00",
    ]);

    const parsed = await parsePdfBill(validPdf, "INR");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.result.fields.provider_name).toBe("Tata Power");
      expect(parsed.result.fields.units_consumed_kwh).toBe(280);
      expect(parsed.result.fields.total_amount).toBe(1950);
    }

    const corrupt = await parsePdfBill(
      new TextEncoder().encode("%PDF-1.4\nnot-valid-xref-corrupt"),
    );
    expect(corrupt.ok).toBe(false);
    if (!corrupt.ok) {
      expect(corrupt.errorCode).toBe("PDF_CORRUPTED");
    }
  });
});

describe("Groq capability registry and hybrid extraction pipeline", () => {
  it("distinguishes verified vision models from text-only and unknown models", () => {
    expect(
      getGroqModelCapabilities("meta-llama/llama-4-scout-17b-16e-instruct")
        .supportsVision,
    ).toBe(true);
    expect(getGroqModelCapabilities("qwen/qwen3.8-27b").supportsVision).toBe(
      true,
    );
    expect(
      getGroqModelCapabilities("llama-3.3-70b-versatile").supportsVision,
    ).toBe(false);
    expect(
      getGroqModelCapabilities("openai/gpt-oss-120b").supportsVision,
    ).toBe(false);
    expect(getGroqModelCapabilities("unknown-model").supportsVision).toBe(
      false,
    );
  });

  it("skips AI fallback when deterministic PDF parse is complete and always lands at needs_review", async () => {
    const completePdf = buildMinimalPdf([
      "Provider: BESCOM",
      "Billing Period: 2026-01-01 to 2026-01-31",
      "Units Consumed: 310 kWh",
      "Total Amount: INR 2100.00",
    ]);

    const extractSpy = vi.fn();
    const mockAi: AIProvider = {
      name: "mock",
      isConfigured: () => true,
      supportsVision: () => false,
      extractBill: extractSpy,
    };

    const outcome = await runHybridExtractionPipeline({
      bytes: completePdf,
      mimeType: "application/pdf",
      aiProvider: mockAi,
    });

    expect(outcome.status).toBe("needs_review");
    expect(extractSpy).not.toHaveBeenCalled();
  });

  it("invokes AI fallback for incomplete PDF text and guards image uploads when vision is unsupported", async () => {
    const partialPdf = buildMinimalPdf([
      "Electricity Bill Summary",
      "BESCOM",
    ]);

    const mockTextAi: AIProvider = {
      name: "mock",
      isConfigured: () => true,
      supportsVision: () => false,
      extractBill: vi.fn().mockResolvedValue({
        ok: true,
        result: {
          fields: {
            provider_name: "BESCOM",
            billing_period_start: "2026-03-01",
            billing_period_end: "2026-03-31",
            units_consumed_kwh: 240,
            total_amount: 1800,
            currency: "INR",
            previous_meter_reading: null,
            current_meter_reading: null,
            due_date: null,
            notes: null,
          },
          confidence: {
            provider_name: 0.8,
            billing_period_start: 0.75,
            billing_period_end: 0.75,
            units_consumed_kwh: 0.75,
            total_amount: 0.75,
            currency: 0.75,
            previous_meter_reading: 0,
            current_meter_reading: 0,
            due_date: 0,
            notes: 0,
          },
          overallConfidence: 0.76,
          parserName: "mock-ai",
          parserVersion: "1.0.0",
          warnings: ["AI used"],
        },
      }),
    };

    const pdfOutcome = await runHybridExtractionPipeline({
      bytes: partialPdf,
      mimeType: "application/pdf",
      aiProvider: mockTextAi,
    });
    expect(pdfOutcome.status).toBe("needs_review");
    expect(pdfOutcome.result.fields.total_amount).toBe(1800);

    // Valid PNG header
    const validPng = new Uint8Array(24);
    validPng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    validPng.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
    const view = new DataView(validPng.buffer);
    view.setUint32(16, 640, false);
    view.setUint32(20, 480, false);

    const imageOutcome = await runHybridExtractionPipeline({
      bytes: validPng,
      mimeType: "image/png",
      aiProvider: mockTextAi, // supportsVision() === false
    });
    expect(imageOutcome.status).toBe("needs_review");
    expect(imageOutcome.safeErrorCode).toBe("VISION_NOT_SUPPORTED");
  });
});
