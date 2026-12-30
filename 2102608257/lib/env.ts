import { z } from "zod";

const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === "" ? undefined : val))
  .refine((val) => val === undefined || z.string().url().safeParse(val).success, {
    message: "Must be a valid URL when provided",
  });

const optionalNonEmptySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === "" ? undefined : val));

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optionalUrlSchema,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptySchema,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: optionalNonEmptySchema,
});

export const serverEnvSchema = publicEnvSchema.extend({
  CLERK_SECRET_KEY: optionalNonEmptySchema,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptySchema,
  GROQ_API_KEY: optionalNonEmptySchema,
  GROQ_MODEL: optionalNonEmptySchema,
  AI_PROVIDER: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === "" || val === undefined ? "groq" : val))
    .pipe(z.enum(["groq"])),
  APP_URL: optionalUrlSchema.transform((val) => val ?? "http://localhost:3000"),
  API_KEY_PEPPER: optionalNonEmptySchema,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Parses public environment variables safe for client or server usage.
 */
export function getPublicEnv(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  },
): PublicEnv {
  const result = publicEnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(
      `Invalid public environment configuration: ${result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }
  return result.data;
}

/**
 * Parses server-only environment variables. Throws if invoked in a browser context.
 */
export function getServerEnv(
  env: Record<string, string | undefined> = process.env,
): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must never be called in a browser context.");
  }

  const result = serverEnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(
      `Invalid server environment configuration: ${result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }
  return result.data;
}

/**
 * Asserts that specific required server environment keys are present and non-empty.
 */
export function assertServerEnvConfigured<K extends keyof ServerEnv>(
  keys: readonly K[],
  env: Record<string, string | undefined> = process.env,
): { [P in K]: NonNullable<ServerEnv[P]> } {
  const parsed = getServerEnv(env);
  const missing = keys.filter((key) => !parsed[key]);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment configuration: ${missing.join(", ")}`,
    );
  }

  return parsed as { [P in K]: NonNullable<ServerEnv[P]> };
}
