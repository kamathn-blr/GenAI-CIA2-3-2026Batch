"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/lib/validation/auth";

export interface ResetPasswordFormProps {
  configured: boolean;
}

export function ResetPasswordForm({ configured }: ResetPasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Add them to .env.local first.",
      );
      return;
    }

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid password.");
      return;
    }

    setPending(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setSuccess(true);
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to update password. Please request a new recovery link.");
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

      {success ? (
        <div
          role="status"
          className="rounded-lg border border-[var(--ww-success)]/40 bg-[var(--ww-success)]/10 px-3.5 py-2.5 text-sm text-[var(--ww-text)]"
        >
          Password updated. Redirecting to your dashboard...
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="reset-password"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          New password
        </label>
        <input
          id="reset-password"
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

      <div className="space-y-1.5">
        <label
          htmlFor="reset-confirm-password"
          className="block text-sm font-medium text-[var(--ww-text)]"
        >
          Confirm new password
        </label>
        <input
          id="reset-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={pending}
          className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--ww-bg)] px-3 text-sm text-[var(--ww-text)] placeholder:text-[var(--ww-text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />
      </div>

      <Button type="submit" className="w-full" disabled={pending || !configured}>
        {pending ? "Updating password..." : "Update password"}
      </Button>
    </form>
  );
}
