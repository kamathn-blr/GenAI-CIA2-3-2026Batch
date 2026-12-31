"use client";

import Link from "next/link";
import { UserButton, useAuth } from "@clerk/nextjs";
import { LogIn } from "lucide-react";

/**
 * Rendered ONLY when Clerk is configured inside <ClerkProvider>.
 * Shows <UserButton /> when signed in, or a sleek Sign In link when signed out.
 */
export function ClerkAccountControl() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <span
        aria-hidden="true"
        className="h-8 w-8 rounded-full border border-cyan-400/20 bg-white/5 animate-pulse shrink-0"
      />
    );
  }

  if (isSignedIn) {
    return (
      <div className="flex items-center shrink-0">
        <UserButton
          appearance={{
            elements: {
              avatarBox: "h-8 w-8 ring-1 ring-cyan-400/45 shadow-[0_0_14px_rgba(34,211,238,0.28)]",
            },
          }}
        />
      </div>
    );
  }

  return (
    <Link
      href="/sign-in"
      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-[#08152d]/85 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-300/70 hover:bg-cyan-500/15 hover:text-white transition-all shrink-0"
    >
      <LogIn className="h-3.5 w-3.5" />
      <span>Sign In</span>
    </Link>
  );
}
