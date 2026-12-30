import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_FLOATING_MORPH_NAV_CONFIG,
  FloatingMorphNav,
} from "@/components/shared/floating-morph-nav";

afterEach(() => {
  cleanup();
});

describe("FloatingMorphNav", () => {
  it("starts as a closed bottom-center pill, opens into the expanded panel, and closes on outside click or Escape", () => {
    const { container } = render(
      <div>
        <div data-testid="outside-area">Outside</div>
        <FloatingMorphNav
          items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "Bills", href: "/bills" },
            { label: "Analytics", href: "/analytics" },
          ]}
          secondaryItems={[{ label: "Main website", href: "/" }]}
          activeHref="/dashboard"
        />
      </div>,
    );

    expect(DEFAULT_FLOATING_MORPH_NAV_CONFIG.openDuration).toBe(520);
    expect(DEFAULT_FLOATING_MORPH_NAV_CONFIG.closeDuration).toBe(680);
    expect(DEFAULT_FLOATING_MORPH_NAV_CONFIG.panelRadius).toBe(28);
    expect(DEFAULT_FLOATING_MORPH_NAV_CONFIG.closedRadius).toBe(28);
    expect(DEFAULT_FLOATING_MORPH_NAV_CONFIG.bottomOffset).toBe(36);

    const navWrapper = container.querySelector("[data-floating-nav]");
    expect(navWrapper).toHaveAttribute("data-open", "false");

    // Hidden links cannot receive keyboard focus when closed
    expect(screen.getByRole("link", { name: "Bills" })).toHaveAttribute(
      "tabindex",
      "-1",
    );

    // Open morph
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    expect(navWrapper).toHaveAttribute("data-open", "true");
    expect(screen.getByRole("link", { name: "Bills" })).toHaveAttribute(
      "tabindex",
      "0",
    );

    // Outside click closes smoothly
    fireEvent.pointerDown(screen.getByTestId("outside-area"));
    expect(navWrapper).toHaveAttribute("data-open", "false");

    // Re-open and close via Escape
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    expect(navWrapper).toHaveAttribute("data-open", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(navWrapper).toHaveAttribute("data-open", "false");
  });
});
