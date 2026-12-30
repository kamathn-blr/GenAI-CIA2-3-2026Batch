import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartPanel } from "@/components/shared/chart-panel";
import { MetricCard } from "@/components/shared/metric-card";
import { SeverityBadge, StatusBadge } from "@/components/shared/severity-badge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SuccessBanner,
} from "@/components/shared/state-views";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormField, Input } from "@/components/ui/form-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableContainer,
} from "@/components/ui/table";
import { ToastProvider, useToast } from "@/components/ui/toast";

afterEach(() => {
  cleanup();
});

function ToastDemo() {
  const { pushToast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        pushToast({
          title: "Bill saved",
          description: "Verified consumption updated.",
          tone: "success",
        })
      }
    >
      Trigger toast
    </button>
  );
}

describe("Shared UI and design system components", () => {
  it("renders MetricCard with tabular numerals and explicit unit", () => {
    render(
      <MetricCard
        label="Latest consumption"
        value="420.5"
        unit="kWh"
        caption="30-day billing period"
      />,
    );

    expect(screen.getByText("Latest consumption")).toBeInTheDocument();
    const val = screen.getByText("420.5");
    expect(val).toHaveClass("tabular-nums");
    expect(screen.getByText("kWh")).toBeInTheDocument();
    expect(screen.getByText("30-day billing period")).toBeInTheDocument();
  });

  it("renders severity and status badges with text labels alongside color", () => {
    render(
      <div>
        <SeverityBadge severity="low" />
        <SeverityBadge severity="medium" />
        <SeverityBadge severity="high" />
        <StatusBadge status="verified" />
        <StatusBadge status="needs_review" />
      </div>,
    );

    expect(screen.getByText("Low severity")).toBeInTheDocument();
    expect(screen.getByText("Medium severity")).toBeInTheDocument();
    expect(screen.getByText("High severity")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
  });

  it("connects FormField labels, hints, and errors via ARIA attributes", () => {
    render(
      <FormField
        id="kwh-input"
        label="Units consumed"
        hint="Enter kWh from your bill"
        error="Must be zero or greater"
        required
      >
        <Input type="number" defaultValue="-5" />
      </FormField>,
    );

    const input = screen.getByLabelText(/units consumed/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "kwh-input-hint kwh-input-error",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Must be zero or greater");
  });

  it("renders Table inside responsive container", () => {
    render(
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Period</TableHead>
              <TableHead>Usage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Jan 2026</TableCell>
              <TableCell className="tabular-nums">310 kWh</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>,
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Period" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "310 kWh" })).toBeInTheDocument();
  });

  it("renders loading, empty, error, and success states with retry action", () => {
    const onRetry = vi.fn();
    render(
      <div>
        <LoadingState label="Loading bills..." />
        <EmptyState title="No bills" description="Add your first bill." />
        <ErrorState description="Failed to fetch data." onRetry={onRetry} />
        <SuccessBanner title="Saved successfully" />
      </div>,
    );

    expect(screen.getByText("Loading bills...")).toBeInTheDocument();
    expect(screen.getByText("No bills")).toBeInTheDocument();
    expect(screen.getByText("Failed to fetch data.")).toBeInTheDocument();
    expect(screen.getByText("Saved successfully")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders ChartPanel with unit/range badges and accessible summary", () => {
    render(
      <ChartPanel
        title="Usage trend"
        unitLabel="kWh"
        rangeLabel="Last 6 months"
        summary="Average daily consumption is 12.4 kWh/day."
      >
        <div>Chart Canvas</div>
      </ChartPanel>,
    );

    expect(screen.getByText("Usage trend")).toBeInTheDocument();
    expect(screen.getByText("kWh")).toBeInTheDocument();
    expect(screen.getByText("Last 6 months")).toBeInTheDocument();
    expect(screen.getByText("Chart Canvas")).toBeInTheDocument();
  });

  it("supports ConfirmDialog keyboard Escape and confirm action", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete bill"
        description="This action cannot be undone."
        confirmLabel="Delete"
        destructive
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Delete bill" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("pushes and dismisses accessible toast notifications", () => {
    render(
      <ToastProvider>
        <ToastDemo />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger toast" }));
    expect(screen.getByText("Bill saved")).toBeInTheDocument();
    expect(screen.getByText("Verified consumption updated.")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /dismiss notification: bill saved/i }),
    );
    expect(screen.queryByText("Bill saved")).not.toBeInTheDocument();
  });
});
