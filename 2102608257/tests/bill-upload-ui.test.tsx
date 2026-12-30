import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BillUploadReview } from "@/components/bills/bill-upload-review";
import { ToastProvider } from "@/components/ui/toast";
import type { ParsedExtractionRecord } from "@/lib/extraction/extraction-service";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SAMPLE_EXTRACTION: ParsedExtractionRecord = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  user_id: "user-1",
  bill_id: null,
  file_path: "user-1/bills/doc.pdf",
  original_filename: "january-bill.pdf",
  mime_type: "application/pdf",
  file_size_bytes: 2048,
  status: "needs_review",
  fields: {
    provider_name: "BESCOM",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-31",
    units_consumed_kwh: 310,
    total_amount: null,
    currency: "INR",
    previous_meter_reading: null,
    current_meter_reading: null,
    due_date: null,
    notes: null,
  },
  confidence: {
    provider_name: 0.92,
    billing_period_start: 0.92,
    billing_period_end: 0.92,
    units_consumed_kwh: 0.92,
    total_amount: 0,
    currency: 0.6,
    previous_meter_reading: 0,
    current_meter_reading: 0,
    due_date: 0,
    notes: 0,
  },
  overall_confidence: 0.71,
  parser_name: "deterministic-text-bill-parser",
  parser_version: "1.0.0",
  safe_error_code: null,
  safe_error_message: null,
  warnings: ["Total amount missing; please enter from bill."],
  created_at: "2026-02-01T00:00:00Z",
  updated_at: "2026-02-01T00:00:00Z",
};

describe("BillUploadReview UI", () => {
  it("highlights missing/uncertain fields, allows editing, and confirms verified bill", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          bill: {
            id: "bill-verified-1",
            user_id: "user-1",
            provider_name: "BESCOM",
            billing_period_start: "2026-01-01",
            billing_period_end: "2026-01-31",
            units_consumed_kwh: 310,
            total_amount: 2350,
            currency: "INR",
            previous_meter_reading: null,
            current_meter_reading: null,
            due_date: null,
            source_type: "upload",
            verification_status: "verified",
            source_file_path: "user-1/bills/doc.pdf",
            notes: null,
            created_at: "2026-02-01T00:00:00Z",
            updated_at: "2026-02-01T00:00:00Z",
          },
          extraction: {
            ...SAMPLE_EXTRACTION,
            status: "confirmed",
            bill_id: "bill-verified-1",
          },
          warnings: [],
        }),
        { status: 201 },
      ),
    );

    render(
      <ToastProvider>
        <BillUploadReview
          preferredCurrency="INR"
          initialExtractions={[SAMPLE_EXTRACTION]}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/needs review/i)).toBeInTheDocument();
    expect(screen.getAllByText(/high confidence/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/uncertain — verify/i)).toBeInTheDocument();
    expect(screen.getByText(/^missing$/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/total billed amount/i), {
      target: { value: "2350" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /confirm and save verified bill/i }),
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/extractions/${SAMPLE_EXTRACTION.id}/confirm`,
        expect.objectContaining({ method: "POST" }),
      );
    });

    expect(
      await screen.findByText(/verified bill created from uploaded document/i),
    ).toBeInTheDocument();
  });
});
