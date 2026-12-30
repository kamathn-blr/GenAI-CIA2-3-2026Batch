import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NumberOdometer, TextDecode } from "@/components/ui/motion";

describe("NumberOdometer and TextDecode motion primitives", () => {
  it("renders NumberOdometer with full accessible text and rolling digit columns", () => {
    const { container } = render(<NumberOdometer value="₹1,425.00" />);

    expect(screen.getByText("₹1,425.00")).toBeTruthy();
    // 6 numeric digits -> 6 10-digit reels
    const reels = container.querySelectorAll("[style*='translateY']");
    expect(reels.length).toBe(6);
  });

  it("renders TextDecode with exact headline and resolves cleanly", async () => {
    render(<TextDecode text="Analytics" durationMs={40} />);

    expect(screen.getAllByText("Analytics").length).toBeGreaterThan(0);
    await waitFor(() => {
      const matches = screen.getAllByText("Analytics");
      expect(matches.length).toBe(2);
    });
  });
});
