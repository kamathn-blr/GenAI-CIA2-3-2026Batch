// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";

const mockGetAuthenticatedApiContext = vi.fn();
const mockAskAssistant = vi.fn();
const mockLoadAssistantHistory = vi.fn();
const mockClearAssistantHistory = vi.fn();

describe("assistant chat REST API route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    resetRateLimitsForTests();
  });

  it("blocks unauthenticated requests with 401", async () => {
    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: async () => ({
        ok: false,
        response: new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED" } }),
          { status: 401 },
        ),
      }),
    }));

    const route = await import("@/app/api/v1/assistant/chat/route");
    expect((await route.GET()).status).toBe(401);
    expect(
      (
        await route.POST(
          new NextRequest("http://localhost:3000/api/v1/assistant/chat", {
            method: "POST",
            body: JSON.stringify({ question: "Hello" }),
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("handles grounded replies, provider failures, and history clearing", async () => {
    const fakeSupabase = {};
    mockGetAuthenticatedApiContext.mockResolvedValue({
      ok: true,
      user: { id: "user-1" },
      supabase: fakeSupabase,
    });
    mockLoadAssistantHistory.mockResolvedValue([]);

    vi.doMock("@/lib/auth/session", () => ({
      getAuthenticatedApiContext: mockGetAuthenticatedApiContext,
    }));
    vi.doMock("@/lib/extraction/ai-fallback", () => ({
      getConfiguredAIProvider: () => ({
        name: "groq",
        isConfigured: () => true,
        supportsVision: () => false,
      }),
    }));
    vi.doMock("@/lib/ai/assistant-service", async () => {
      const actual = await vi.importActual<
        typeof import("@/lib/ai/assistant-service")
      >("@/lib/ai/assistant-service");
      return {
        AssistantServiceError: actual.AssistantServiceError,
        askAssistant: mockAskAssistant,
        loadAssistantHistory: mockLoadAssistantHistory,
        clearAssistantHistory: mockClearAssistantHistory,
      };
    });

    const { AssistantServiceError } = await import("@/lib/ai/assistant-service");
    const route = await import("@/app/api/v1/assistant/chat/route");

    mockAskAssistant.mockResolvedValueOnce({
      reply: {
        answer: "Based on your verified bills, you used 300 kWh.",
        caveats: [],
        referencedPeriods: ["2026-01-01 to 2026-01-30"],
        model: "llama-3.3-70b-versatile",
        provider: "groq",
      },
      userMessageId: "u1",
      assistantMessageId: "a1",
    });

    const okRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ question: "How much did I use?" }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.reply.answer).toContain("300 kWh");

    mockAskAssistant.mockRejectedValueOnce(
      new AssistantServiceError("AI_TIMEOUT", "Timed out", 504),
    );
    const timeoutRes = await route.POST(
      new NextRequest("http://localhost:3000/api/v1/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ question: "Retry question" }),
      }),
    );
    expect(timeoutRes.status).toBe(504);

    const delRes = await route.DELETE();
    expect(delRes.status).toBe(200);
    expect(mockClearAssistantHistory).toHaveBeenCalledWith(
      fakeSupabase,
      "user-1",
    );
  });
});
