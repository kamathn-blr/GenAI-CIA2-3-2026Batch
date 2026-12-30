import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell, PRIMARY_NAV_ITEMS } from "@/components/layout/app-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

afterEach(() => {
  cleanup();
});

describe("AppShell", () => {
  it("renders skip link, heading, and all 9 primary navigation links", () => {
    render(
      <AppShell
        activeHref="/dashboard"
        pageTitle="Test Workspace"
        userEmail="user@example.com"
      >
        <div>Main content area</div>
      </AppShell>,
    );

    expect(
      screen.getByRole("link", { name: /skip to main content/i }),
    ).toHaveAttribute("href", "#main-content");
    expect(
      screen.getByRole("heading", { name: "Test Workspace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: /primary navigation/i }),
    ).toBeInTheDocument();

    for (const item of PRIMARY_NAV_ITEMS) {
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute(
        "href",
        item.href,
      );
    }

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "WattWise" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: "Back to main website" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: "Main website" }),
    ).toHaveAttribute("href", "/");
    expect(screen.getByText("user@example.com")).toBeInTheDocument();
    expect(screen.getByText("Main content area")).toBeInTheDocument();
  });

  it("opens mobile navigation drawer and closes it on Escape key", () => {
    render(
      <AppShell>
        <div>Body</div>
      </AppShell>,
    );

    const toggleButton = screen.getByRole("button", {
      name: /open navigation menu/i,
    });
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggleButton);

    const closeButton = screen.getByRole("button", {
      name: /close navigation menu/i,
    });
    expect(closeButton).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("dashboard-floating-nav")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.getByRole("button", { name: /open navigation menu/i }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});
