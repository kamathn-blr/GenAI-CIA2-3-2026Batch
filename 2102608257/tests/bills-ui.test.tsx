import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BillForm } from "@/components/bills/bill-form";
import { BillsWorkspace } from "@/components/bills/bills-workspace";
import { ToastProvider } from "@/components/ui/toast";
import type { BillRow } from "@/types/database";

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

const SAMPLE_BILL: BillRow = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  user_id: "user-1",
  provider_name: "BESCOM",
  billing_period_start: "2026-01-01",
  billing_period_end: "2026-01-30",
  units_consumed_kwh: 300,
  total_amount: 2400,
  currency: "INR",
  previous_meter_reading: 1000,
  current_meter_reading: 1300,
  due_date: "2026-02-10",
  source_type: "manual",
  verification_status: "verified",
  source_file_path: null,
  notes: null,
  created_at: "2026-01-31T00:00:00Z",
  updated_at: "2026-01-31T00:00:00Z",
};

describe("BillForm and BillsWorkspace UI", () => {
  it("shows validation errors when submitting empty manual bill form", async () => {
    render(
      <ToastProvider>
        <BillForm mode="create" defaultCurrency="INR" />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /save manual bill/i }));

    expect(
      await screen.findByText(/electricity provider name is required/i),
    ).toBeInTheDocument();
  });

  it("displays duplicate warning banner when API returns duplicate warnings", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          bill: SAMPLE_BILL,
          warnings: [
            {
              existingBillId: "existing-id-1",
              providerName: "BESCOM",
              billingPeriodStart: "2026-01-01",
              billingPeriodEnd: "2026-01-30",
              unitsConsumedKwh: 300,
              totalAmount: 2400,
              currency: "INR",
              reason: "Same provider and identical billing period dates already exist.",
            },
          ],
        }),
        { status: 201 },
      ),
    );

    render(
      <ToastProvider>
        <BillForm mode="create" defaultCurrency="INR" />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText(/electricity provider/i), {
      target: { value: "BESCOM" },
    });
    fireEvent.change(screen.getByLabelText(/billing period start/i), {
      target: { value: "2026-01-01" },
    });
    fireEvent.change(screen.getByLabelText(/billing period end/i), {
      target: { value: "2026-01-30" },
    });
    fireEvent.change(screen.getByLabelText(/units consumed/i), {
      target: { value: "300" },
    });
    fireEvent.change(screen.getByLabelText(/total billed amount/i), {
      target: { value: "2400" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save manual bill/i }));

    expect(
      await screen.findByText(/possible duplicate bill detected/i),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("renders bill history and confirms before deleting a bill", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ deleted: true, id: SAMPLE_BILL.id }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            bills: [],
            pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
          }),
          { status: 200 },
        ),
      );

    render(
      <ToastProvider>
        <BillsWorkspace
          preferredCurrency="INR"
          initialResult={{
            bills: [SAMPLE_BILL],
            pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          }}
        />
      </ToastProvider>,
    );

    const table = screen.getByRole("table");
    expect(within(table).getByText("BESCOM")).toBeInTheDocument();
    expect(within(table).getByText("300 kWh")).toBeInTheDocument();
    expect(within(table).getByText("10 kWh/day")).toBeInTheDocument();
    expect(within(table).getByText("Verified")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /delete bill from bescom/i }),
    );

    const dialog = screen.getByRole("dialog", {
      name: /delete electricity bill/i,
    });
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^delete bill$/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/bills/${SAMPLE_BILL.id}`,
        { method: "DELETE" },
      );
    });
  });
});
