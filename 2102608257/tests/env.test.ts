import { describe, expect, it } from "vitest";
import {
  assertServerEnvConfigured,
  getPublicEnv,
  getServerEnv,
} from "@/lib/env";

describe("environment validation", () => {
  it("allows empty public env during local setup", () => {
    const env = getPublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    expect(env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBeUndefined();
  });

  it("rejects malformed public Supabase URL", () => {
    expect(() =>
      getPublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      }),
    ).toThrow(/Invalid public environment configuration/);
  });

  it("defaults AI_PROVIDER to groq and APP_URL to localhost", () => {
    // Temporarily simulate server environment by checking getServerEnv in node-like state
    const originalWindow = globalThis.window;
    // @ts-expect-error simulating server runtime without window
    delete globalThis.window;
    try {
      const env = getServerEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        GROQ_API_KEY: "secret-key",
      });
      expect(env.AI_PROVIDER).toBe("groq");
      expect(env.APP_URL).toBe("http://localhost:3000");
      expect(env.GROQ_API_KEY).toBe("secret-key");
    } finally {
      globalThis.window = originalWindow;
    }
  });

  it("blocks getServerEnv in browser context", () => {
    expect(() => getServerEnv({})).toThrow(/must never be called in a browser/);
  });

  it("asserts required server keys cleanly", () => {
    const originalWindow = globalThis.window;
    // @ts-expect-error simulating server runtime without window
    delete globalThis.window;
    try {
      expect(() =>
        assertServerEnvConfigured(["GROQ_API_KEY", "API_KEY_PEPPER"], {
          GROQ_API_KEY: "gsk_test",
        }),
      ).toThrow(/API_KEY_PEPPER/);

      const configured = assertServerEnvConfigured(["GROQ_API_KEY"], {
        GROQ_API_KEY: "gsk_test",
      });
      expect(configured.GROQ_API_KEY).toBe("gsk_test");
    } finally {
      globalThis.window = originalWindow;
    }
  });
});
