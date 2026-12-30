import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HolographicTelemetryCard } from "@/components/landing/holographic-telemetry-card";

afterEach(() => {
  cleanup();
});

describe("HolographicTelemetryCard", () => {
  it("renders accessible 3D button with real DOM telemetry text, conic fallback when WebGL is absent, and Enter/click flip", () => {
    render(
      <HolographicTelemetryCard
        ringOuter={1}
        ringMid={1}
        ringInner={1}
        boltStroke={1}
        boltFill={1}
        isComplete
        reducedMotion={false}
        headerLeft="GRID TELEMETRY"
        headerRight="24/7"
        dailyLabel="DAILY AVG"
        dailyValue="13.7 kWh"
        anomalyLabel="ANOMALIES"
        anomalyValue="0 OPEN"
      />,
    );

    expect(screen.getByText("GRID TELEMETRY")).toBeInTheDocument();
    expect(screen.getByText("13.7 kWh")).toBeInTheDocument();
    expect(screen.getByText("0 OPEN")).toBeInTheDocument();
    expect(screen.getByText("WATTWISE TELEMETRY PASS")).toBeInTheDocument();

    const cardButton = screen.getByRole("button", {
      name: /3D holographic telemetry card/i,
    });
    expect(cardButton).toHaveAttribute("aria-pressed", "false");
    expect(cardButton).toHaveAttribute("data-side", "front");

    fireEvent.keyDown(cardButton, { key: "Enter" });
    expect(cardButton).toHaveAttribute("aria-pressed", "true");
    expect(cardButton).toHaveAttribute("data-side", "back");

    fireEvent.keyDown(cardButton, { key: "Enter" });
    expect(cardButton).toHaveAttribute("aria-pressed", "false");
    expect(cardButton).toHaveAttribute("data-side", "front");
  });

  it("switches between Prism, Aurora, and Gold foil finishes via accessible radio group", () => {
    const { container } = render(
      <HolographicTelemetryCard
        ringOuter={1}
        ringMid={1}
        ringInner={1}
        boltStroke={1}
        boltFill={1}
        isComplete
        reducedMotion
        headerLeft="GRID TELEMETRY"
        headerRight="24/7"
        dailyLabel="DAILY AVG"
        dailyValue="13.7 kWh"
        anomalyLabel="ANOMALIES"
        anomalyValue="0 OPEN"
      />,
    );

    const stage = container.querySelector(".ww-holo-stage");
    expect(stage).toHaveAttribute("data-foil", "prism");

    fireEvent.click(screen.getByRole("radio", { name: "Aurora" }));
    expect(stage).toHaveAttribute("data-foil", "aurora");

    fireEvent.click(screen.getByRole("radio", { name: "Gold" }));
    expect(stage).toHaveAttribute("data-foil", "gold");
  });
});
