import * as React from "react";
import Link from "next/link";
import { Zap } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import {
  ClerkLoadingPlaceholder,
  ClerkSignUpClient,
} from "@/components/auth/clerk-auth-frame";
import { ThemeToggle } from "@/components/theme/theme-provider";
import { isClerkConfigured } from "@/lib/auth/clerk-config";

export default function SignupPage() {
  if (!isClerkConfigured()) {
    return (
      <AuthCard
        title="Create your WattWise account"
        description="Configure Clerk and Supabase environment variables in .env.local to enable registration."
        configured={false}
        footer={
          <>
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-[var(--ww-accent)] hover:underline"
            >
              Sign in
            </Link>
          </>
        }
      >
        <p className="text-sm text-[var(--ww-text-muted)]">
          Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
          <code>CLERK_SECRET_KEY</code> along with your Supabase credentials.
        </p>
      </AuthCard>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <Link
        href="/"
        className="mb-6 flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[#08090B] text-[#CDF22B]">
          <Zap className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="text-xl font-semibold tracking-tight text-[var(--ww-text)]">
          WattWise
        </span>
      </Link>

      <React.Suspense
        fallback={
          <div className="w-full max-w-md">
            <ClerkLoadingPlaceholder />
          </div>
        }
      >
        <ClerkSignUpClient />
      </React.Suspense>
    </div>
  );
}
