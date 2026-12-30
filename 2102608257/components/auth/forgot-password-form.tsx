"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { forgotPasswordSchema } from "@/lib/validation/auth";

export interface ForgotPasswordFormProps {
  configured: boolean;
}

export function ForgotPasswordForm({ configured }: ForgotPasswordFormProps) {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitted(false);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Add them to .env.local first.",
      );
      return;
    }

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }

    setPending(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const origin = window.location.origin;

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: `${origin}/auth/callback?next=/reset-password`,
        },
      );

      if (resetError) {
        setError(resetError.message);
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Unable to send recovery email right now. Please try again.");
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

      {submitted ? (
        <div
          role="status"
          className="rounded-lg border border-[var(--ww-success)]/40 bg-[var(--ww-success)]/10 px-3.5 py-2.5 text-sm text-[var(--ww-text)]"
        >
          If an account exists for that email address, a password recovery link
          has been sent.
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="forgot-email"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          Email address
        </label>
        <input
          id="forgot-email"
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

      <Button type="submit" className="w-full" disabled={pending || !configured}>
        {pending ? "Sending recovery link..." : "Send recovery link"}
      </Button>
    </form>
  );
}
