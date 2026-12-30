import { getPublicEnv, getServerEnv } from "@/lib/env";

export function isClerkPublicConfigured(): boolean {
  const pub = getPublicEnv();
  return Boolean(pub.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}

/**
 * Extracts the Clerk Frontend API HTTPS origin (e.g. https://...clerk.accounts.dev)
 * from the public publishable key for DNS/TLS preconnect hints.
 */
export function getClerkFrontendApiOrigin(): string | null {
  const key = getPublicEnv().NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key) return null;
  const parts = key.split("_");
  if (parts.length < 3 || !parts[2]) return null;
  try {
    const raw =
      typeof Buffer !== "undefined"
        ? Buffer.from(parts[2], "base64").toString("utf8")
        : atob(parts[2]);
    const host = raw.replace(/\$$/, "").trim();
    if (!host || !host.includes(".")) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

export interface ClerkSecretConfigIssue {
  code: "missing" | "invalid_format";
  message: string;
}

/**
 * Validates that CLERK_SECRET_KEY contains only printable ASCII ByteString characters
 * (rejecting masked dashboard placeholders such as '•') and carries a standard sk_ prefix.
 * Never logs or echoes secret contents.
 */
export function getClerkSecretConfigIssue(): ClerkSecretConfigIssue | null {
  if (typeof window !== "undefined") {
    return null;
  }

  const secretKey = getServerEnv().CLERK_SECRET_KEY;
  if (!secretKey) {
    return {
      code: "missing",
      message: "CLERK_SECRET_KEY is not configured.",
    };
  }

  for (let i = 0; i < secretKey.length; i += 1) {
    const code = secretKey.charCodeAt(i);
    if (code <= 0x20 || code >= 0x7f) {
      return {
        code: "invalid_format",
        message:
          "CLERK_SECRET_KEY contains non-ASCII or masked placeholder characters. Paste the full unmasked sk_test_ or sk_live_ key.",
      };
    }
  }

  if (
    (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("sk_live_")) ||
    secretKey.length < 20
  ) {
    return {
      code: "invalid_format",
      message:
        "CLERK_SECRET_KEY must be a full unmasked key starting with sk_test_ or sk_live_.",
    };
  }

  return null;
}

export function isClerkConfigured(): boolean {
  if (typeof window !== "undefined") {
    return isClerkPublicConfigured();
  }
  const env = getServerEnv();
  return Boolean(
    env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && env.CLERK_SECRET_KEY,
  );
}
