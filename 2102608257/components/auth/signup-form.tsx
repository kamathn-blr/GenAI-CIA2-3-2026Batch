"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { signUpSchema } from "@/lib/validation/auth";

export interface SignupFormProps {
  configured: boolean;
}

export function SignupForm({ configured }: SignupFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null,
  );
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Add them to .env.local first.",
      );
      return;
    }

    const parsed = signUpSchema.safeParse({
      email,
      password,
      displayName,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid signup details.");
      return;
    }

    setPending(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const origin = window.location.origin;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
          data: parsed.data.displayName
            ? { display_name: parsed.data.displayName }
            : undefined,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setSuccessMessage(
        "Account created. Check your email inbox to confirm your address before signing in.",
      );
    } catch {
      setError("Unable to create account right now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-[var(--ww-critical)]/40 bg-[var(--ww-critical)]/10 px-3.5 py-2.5 text-sm text-[var(--ww-text)]"
        >
          {error}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="rounded-lg border border-[var(--ww-success)]/40 bg-[var(--ww-success)]/10 px-3.5 py-2.5 text-sm text-[var(--ww-text)]"
        >
          {successMessage}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="signup-display-name"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          Display name{" "}
          <span className="text-xs font-normal text-[var(--ww-text-muted)]">
            (optional)
          </span>
        </label>
        <input
          id="signup-display-name"
          name="displayName"
          type="text"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={pending}
          placeholder="e.g. Alex"
          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 text-sm text-[var(--ww-text)] placeholder:text-[var(--ww-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="signup-email"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          Email address
        </label>
        <input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pending}
          placeholder="you@example.com"
          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 text-sm text-[var(--ww-text)] placeholder:text-[var(--ww-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="signup-password"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          Password
        </label>
        <input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={pending}
          placeholder="At least 8 characters"
          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 text-sm text-[var(--ww-text)] placeholder:text-[var(--ww-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending || !configured}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}
