"use client";

import * as React from "react";
import { LogOut } from "lucide-react";
import { AUTH_REDIRECT_STATE_KEY } from "@/components/auth/clerk-auth-frame";
import { Button, type ButtonProps } from "@/components/ui/button";

interface ClerkGlobal {
  signOut?: (options?: { redirectUrl?: string }) => Promise<void>;
}

export interface SignOutButtonProps {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

export function SignOutButton({
  variant = "secondary",
  size = "sm",
  className,
}: SignOutButtonProps) {
  const [signingOut, setSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);

    try {
      window.sessionStorage.removeItem(AUTH_REDIRECT_STATE_KEY);
    } catch {
      // Ignore storage access errors
    }

    try {
      const clerk = (window as unknown as { Clerk?: ClerkGlobal }).Clerk;
      if (clerk?.signOut) {
        await clerk.signOut({ redirectUrl: "/login" });
        return;
      }
    } catch {
      // Fall back to server sign-out route below
    }

    try {
      await fetch("/auth/signout", { method: "POST", credentials: "include" });
    } finally {
      // Full document navigation clears client/router caches after session revocation
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={signingOut}
      onClick={() => void handleSignOut()}
    >
      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{signingOut ? "Signing out..." : "Sign out"}</span>
    </Button>
  );
}
