import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssistantWorkspace } from "@/components/assistant/assistant-workspace";
import { ToastProvider } from "@/components/ui/toast";
import {
  detectVoiceCapabilities,
  formatTextForSpeech,
  mapSpeechErrorMessage,
  stripMarkdownForSpeech,
} from "@/lib/voice/speech-support";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  const win = window as unknown as Record<string, unknown>;
  delete win.SpeechRecognition;
  delete win.webkitSpeechRecognition;
  delete win.speechSynthesis;
  delete win.SpeechSynthesisUtterance;
});

describe("Voice assistant feature detection and graceful fallbacks", () => {
  it("detects voice support accurately and maps speech errors + markdown cleanup", () => {
    expect(detectVoiceCapabilities()).toEqual({
      recognitionSupported: false,
      synthesisSupported: false,
    });

    expect(mapSpeechErrorMessage("not-allowed")).toMatch(/permission was denied/i);
    expect(mapSpeechErrorMessage("no-speech")).toMatch(/no speech/i);
    expect(stripMarkdownForSpeech("**300 kWh** used.\n\n- Tip 1")).toBe(
      "300 kWh used. Tip 1",
    );
  });

  it("formats energy units, rates, currencies, shorthand, and markdown naturally for speech without corrupting ordinary words", () => {
    // Energy units (singular, plural, bare, attached, mixed-case) & rate denominators
    expect(formatTextForSpeech("1 kWh")).toBe("1 kilo watt hour");
    expect(formatTextForSpeech("1kWh")).toBe("1 kilo watt hour");
    expect(formatTextForSpeech("kWh")).toBe("kilo watt hour");
    expect(formatTextForSpeech("kwh")).toBe("kilo watt hour");
    expect(formatTextForSpeech("300 kWh and 450kWh")).toBe(
      "300 kilo watt hours and 450 kilo watt hours",
    );
    expect(formatTextForSpeech("10 kWh/day vs 1 kWh/day")).toBe(
      "10 kilo watt hours per day versus 1 kilo watt hour per day",
    );
    expect(formatTextForSpeech("10 kWh/month, 5 kWh/week, 1200 kWh/yr, 1200 kWh/year")).toBe(
      "10 kilo watt hours per month, 5 kilo watt hours per week, 1200 kilo watt hours per year, 1200 kilo watt hours per year",
    );
    expect(formatTextForSpeech("1 kW load, 5 kW peak, 1 MWh and 2.5 MWh")).toBe(
      "1 kilo watt load, 5 kilo watts peak, 1 mega watt hour and 2.5 mega watt hours",
    );
    expect(formatTextForSpeech("₹8/kWh or $0.15/kWh")).toBe(
      "8 indian rupees per kilo watt hour or 0.15 US dollars per kilo watt hour",
    );

    // Currencies (INR, ₹, Rs., USD, $, EUR, €, GBP, £)
    expect(formatTextForSpeech("INR 1,250, 1,250 INR, and totals in INR")).toBe(
      "1,250 indian rupees, 1,250 indian rupees, and totals in indian rupees",
    );
    expect(formatTextForSpeech("₹500, ₹1,25,000, Rs. 500, and Rs 500")).toBe(
      "500 indian rupees, 1,25,000 indian rupees, 500 indian rupees, and 500 indian rupees",
    );
    expect(formatTextForSpeech("USD, $50, $1, and it cost us $2")).toBe(
      "US dollars, 50 US dollars, 1 US dollar, and it cost us 2 US dollars",
    );
    expect(formatTextForSpeech("EUR, €50, €1, GBP, £50, £1")).toBe(
      "euros, 50 euros, 1 euro, British pounds, 50 British pounds, 1 British pound",
    );

    // Assistant markdown & shorthand
    expect(
      formatTextForSpeech(
        "# Monthly Summary\n\nUp **15% MoM** and 8% YoY (approx. 210 kg CO2, e.g. cooling). See [bill details](https://wattwise.app/bills/1) for `10 kWh/day`.",
      ),
    ).toBe(
      "Monthly Summary. Up 15 percent month over month and 8 percent year over year (approximately 210 kg carbon dioxide, for example cooling). See bill details for 10 kilo watt hours per day.",
    );

    // Ordinary words and non-target tokens remain untouched
    const ordinaryText =
      "My mom had an awkward moment in Europe regarding keyword revs, approximately 2 hours with Mrs. Smith, egg, user_id, $HOME, and 3 * 4.";
    expect(formatTextForSpeech(ordinaryText)).toBe(ordinaryText);
  });

  it("keeps text chat fully usable when browser speech APIs are unsupported", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          reply: {
            answer: "Your verified usage is 300 kWh.",
            caveats: [],
            referencedPeriods: [],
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

    expect(
      screen.getByText(/voice input unsupported in this browser — text chat ready/i),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/ask a question/i);
    fireEvent.change(input, { target: { value: "Summarize my bills" } });
    fireEvent.click(screen.getByRole("button", { name: /ask assistant/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Your verified usage is 300 kWh."),
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("supports microphone click, editable transcript, permission denial, and speech synthesis playback", async () => {
    const instances: Array<{
      onstart: (() => void) | null;
      onend: (() => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onresult:
        | ((ev: {
            results: Array<Array<{ transcript: string }>>;
          }) => void)
        | null;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      abort: ReturnType<typeof vi.fn>;
    }> = [];

    class MockSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = "en-US";
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onresult:
        | ((ev: { results: Array<Array<{ transcript: string }>> }) => void)
        | null = null;
      start = vi.fn(() => {
        this.onstart?.();
      });
      stop = vi.fn(() => {
        this.onend?.();
      });
      abort = vi.fn();

      constructor() {
        instances.push(this);
      }
    }

    const speakMock = vi.fn();
    const cancelMock = vi.fn();

    class MockUtterance {
      text: string;
      lang = "";
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const win = window as unknown as Record<string, unknown>;
    win.webkitSpeechRecognition = MockSpeechRecognition;
    win.speechSynthesis = {
      speak: speakMock,
      cancel: cancelMock,
    };
    win.SpeechSynthesisUtterance = MockUtterance;

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          reply: {
            answer: "Your January daily average was 10 kWh/day.",
            caveats: [],
            referencedPeriods: [],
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

    // 1. Click mic -> listening state
    const micBtn = screen.getByRole("button", { name: /start voice input/i });
    fireEvent.click(micBtn);
    expect(
      screen.getByText(/listening — speak now, edit transcript before sending/i),
    ).toBeInTheDocument();

    // 2. Receive speech result into editable transcript
    const rec = instances[0];
    act(() => {
      rec.onresult?.({
        results: [[{ transcript: "What was my January usage" }]],
      });
    });

    const input = screen.getByLabelText(/transcript \(editable before sending\)/i);
    expect(input).toHaveValue("What was my January usage");

    // Stop listening & edit transcript before submitting
    fireEvent.click(screen.getByRole("button", { name: /stop listening/i }));
    fireEvent.change(input, {
      target: { value: "What was my January daily usage?" },
    });

    // Enable spoken replies & submit
    fireEvent.click(screen.getByRole("button", { name: /spoken replies: off/i }));
    fireEvent.click(screen.getByRole("button", { name: /ask assistant/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Your January daily average was 10 kWh/day."),
      ).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(speakMock).toHaveBeenCalledTimes(1);
    const spokenUtterance = speakMock.mock.calls[0]?.[0] as MockUtterance;
    expect(spokenUtterance.text).toBe(
      "Your January daily average was 10 kilo watt hours per day.",
    );
    expect(spokenUtterance.lang).toBe("en-US");

    // Stop speaking control works
    fireEvent.click(screen.getByRole("button", { name: /^stop speaking$/i }));
    expect(cancelMock).toHaveBeenCalled();

    // 3. Permission denied error keeps text chat usable
    fireEvent.click(screen.getByRole("button", { name: /start voice input/i }));
    const rec2 = instances[1];
    act(() => {
      rec2.onerror?.({ error: "not-allowed" });
      rec2.onend?.();
    });
    expect(
      await screen.findByText(/microphone permission was denied/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/ask a question/i)).toBeEnabled();
  });

  it("passes spoken-normalized assistant text to SpeechSynthesisUtterance on manual Listen playback", () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();

    class MockUtterance {
      text: string;
      lang = "";
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    const win = window as unknown as Record<string, unknown>;
    win.speechSynthesis = {
      speak: speakMock,
      cancel: cancelMock,
    };
    win.SpeechSynthesisUtterance = MockUtterance;

    render(
      <ToastProvider>
        <AssistantWorkspace
          initialMessages={[
            {
              id: "msg-assistant-1",
              role: "assistant",
              content:
                "# Bill Summary\n\nYour **300 kWh** bill (`10 kWh/day`) was INR 1,250, up 15% MoM vs. Rs. 1,100. See [details](https://wattwise.app/analytics).",
              caveats: [],
              referencedPeriods: ["2026-01-01 to 2026-01-30"],
              createdAt: "2026-02-01T00:00:00.000Z",
            },
          ]}
          aiConfigured
        />
      </ToastProvider>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /read response aloud/i }),
    );

    expect(speakMock).toHaveBeenCalledTimes(1);
    const spokenUtterance = speakMock.mock.calls[0]?.[0] as MockUtterance;
    expect(spokenUtterance.lang).toBe("en-US");
    expect(spokenUtterance.text).toContain("kilo watt hours per day");
    expect(spokenUtterance.text).toContain("indian rupees");
    expect(spokenUtterance.text).toBe(
      "Bill Summary. Your 300 kilo watt hours bill (10 kilo watt hours per day) was 1,250 indian rupees, up 15 percent month over month versus 1,100 indian rupees. See details.",
    );
  });
});
