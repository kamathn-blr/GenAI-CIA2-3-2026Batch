import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTimeBasedTheme,
  THEME_PREFERENCE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ThemeProvider,
  ThemeSelector,
  ThemeToggle,
} from "@/components/theme/theme-provider";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.removeItem(THEME_STORAGE_KEY);
  window.localStorage.removeItem(THEME_PREFERENCE_STORAGE_KEY);
});

describe("ThemeProvider, ThemeToggle, and ThemeSelector", () => {
  it("automatically applies light during daytime (6 AM – 5:59 PM) and dark at night (6 PM – 5:59 AM)", () => {
    expect(getTimeBasedTheme(new Date(2026, 11, 27, 6, 0, 0))).toBe("light");
    expect(getTimeBasedTheme(new Date(2026, 11, 27, 17, 59, 0))).toBe("light");
    expect(getTimeBasedTheme(new Date(2026, 11, 27, 18, 0, 0))).toBe("dark");
    expect(getTimeBasedTheme(new Date(2026, 11, 27, 1, 36, 0))).toBe("dark");

    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 1, 36, 0));

    render(
      <ThemeProvider>
        <ThemeToggle />
        <ThemeSelector />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.themeMode).toBe("auto");
    expect(
      screen.getByRole("radio", { name: /Auto · Time of day/i }),
    ).toHaveAttribute("aria-checked", "true");

    // Advance clock to 06:00 AM -> automatically switches to light Soft Ivory
    act(() => {
      vi.advanceTimersByTime(4 * 60 * 60 * 1000 + 25 * 60 * 1000);
    });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.themeMode).toBe("auto");
  });

  it("supports manual toggle overrides and switching back to time-based auto mode", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 10, 0, 0));

    render(
      <ThemeProvider>
        <ThemeToggle />
        <ThemeSelector />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe("light");

    const toggle = screen.getByRole("button", { name: "Switch to dark theme" });
    fireEvent.click(toggle);

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      "dark",
    );

    const lightRadio = screen.getByRole("radio", { name: /Light · Soft Ivory/i });
    fireEvent.click(lightRadio);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      "light",
    );

    // Move clock to night and re-enable Auto mode -> immediately adopts Dark
    vi.setSystemTime(new Date(2026, 11, 27, 22, 0, 0));
    fireEvent.click(
      screen.getByRole("radio", { name: /Auto · Time of day/i }),
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)).toBe(
      "auto",
    );
  });

  it("invokes View Transitions fluid marbled-ink animation when document.startViewTransition is supported", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 11, 0, 0));
    window.localStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, "light");
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    document.documentElement.dataset.theme = "light";

    const animateSpy = vi.fn(() => ({ cancel: vi.fn() }));
    Object.defineProperty(document.documentElement, "animate", {
      configurable: true,
      value: animateSpy,
    });

    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { ready: Promise.resolve(), skipTransition: vi.fn() };
    });
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      value: startViewTransition,
    });

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.theme).toBe("dark");

    await act(async () => {
      await Promise.resolve();
    });

    expect(animateSpy).toHaveBeenCalled();
    const [keyframes, timing] = animateSpy.mock.calls[0] as unknown as [
      Array<{ maskImage?: string }>,
      { duration?: number; pseudoElement?: string },
    ];
    expect(keyframes[0]?.maskImage).toMatch(/^url\("data:image\/(svg\+xml|png)/);
    expect(keyframes[0]?.maskImage).not.toContain("feTurbulence");
    expect(timing.duration).toBe(1550);
    expect(timing.pseudoElement).toBe("::view-transition-new(root)");

    // Instant second click back to light while transition is running
    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));

    expect(startViewTransition).toHaveBeenCalledTimes(2);
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
