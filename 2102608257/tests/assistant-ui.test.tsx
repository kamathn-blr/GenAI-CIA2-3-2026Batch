import "@testing-library/jest-dom/vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspace } from "@/components/assistant/assistant-workspace";
import { SafeAnswerText } from "@/components/assistant/safe-answer-text";
import { ToastProvider } from "@/components/ui/toast";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SafeAnswerText and AssistantWorkspace UI", () => {
  it("renders markdown-like text safely without injecting arbitrary HTML", () => {
    const { container } = render(
      <SafeAnswerText
        content={
          "Summary **300 kWh** used.\n\n- Tip one\n- <script>alert('xss')</script>"
        }
      />,
    );

    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText("300 kWh")).toBeInTheDocument();
    expect(
      screen.getByText("<script>alert('xss')</script>"),
    ).toBeInTheDocument();
  });

  it("preserves user question on provider failure and succeeds on retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "AI_TIMEOUT",
              message: "The AI assistant timed out. Your question was preserved — please retry.",
            },
          }),
          { status: 504 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reply: {
              answer: "Your average was 10 kWh/day.",
              caveats: ["Based on 1 verified bill."],
              referencedPeriods: ["2026-01-01 to 2026-01-30"],
              model: "llama-3.3-70b-versatile",
              provider: "groq",
            },
            userMessageId: "u1",
            assistantMessageId: "a1",
          }),
          { status: 200 },
        ),
      );

    render(
      <ToastProvider>
        <AssistantWorkspace initialMessages={[]} aiConfigured />
      </ToastProvider>,
    );

    const input = screen.getByLabelText(/ask a question/i);
    fireEvent.change(input, {
      target: { value: "What is my daily average?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /ask assistant/i }));

    expect(
      await screen.findByText(/timed out/i),
    ).toBeInTheDocument();
    expect(input).toHaveValue("What is my daily average?");

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Your average was 10 kWh/day."),
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
