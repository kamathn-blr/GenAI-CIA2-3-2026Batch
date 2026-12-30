"use client";

import * as React from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { useTheme } from "@/components/theme/theme-provider";

const ClerkActiveContext = React.createContext(false);

export function useClerkAvailable(): boolean {
  return React.useContext(ClerkActiveContext);
}

export function ClerkThemedProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const appearance = React.useMemo(
    () => ({
      variables: isDark
        ? {
            colorPrimary: "#CDF22B",
            colorBackground: "#101216",
            colorForeground: "#FAF8F3",
            colorMutedForeground: "#A8A59E",
            colorInput: "#08090B",
            colorInputForeground: "#FAF8F3",
            colorNeutral: "#FAF8F3",
            borderRadius: "0.75rem",
          }
        : {
            colorPrimary: "#CDF22B",
            colorBackground: "#FFFFFF",
            colorForeground: "#08090B",
            colorMutedForeground: "#555760",
            colorInput: "#FAF8F3",
            colorInputForeground: "#08090B",
            colorNeutral: "#08090B",
            borderRadius: "0.75rem",
          },
      elements: {
        cardBox: {
          backgroundColor: isDark ? "#101216" : "#FFFFFF",
          borderColor: isDark ? "#262932" : "#DCD8CC",
        },
        card: {
          backgroundColor: isDark ? "#101216" : "#FFFFFF",
          color: isDark ? "#FAF8F3" : "#08090B",
        },
        footer: {
          backgroundColor: isDark ? "#101216" : "#FFFFFF",
          backgroundImage: "none",
          borderTopColor: isDark ? "#262932" : "#DCD8CC",
        },
        footerAction: {
          backgroundColor: isDark ? "#101216" : "#FFFFFF",
        },
        badge: {
          backgroundColor: isDark ? "#181B22" : "#F2EFE7",
          color: isDark ? "#A8A59E" : "#555760",
          borderColor: isDark ? "#262932" : "#DCD8CC",
        },
        formButtonPrimary: {
          backgroundColor: "#CDF22B",
          color: "#08090B",
        },
      },
    }),
    [isDark],
  );

  if (!enabled) {
    return (
      <ClerkActiveContext.Provider value={false}>
        {children}
      </ClerkActiveContext.Provider>
    );
  }

  return (
    <ClerkActiveContext.Provider value={true}>
      <ClerkProvider
        signInUrl="/login"
        signUpUrl="/signup"
        signInFallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/dashboard"
        afterSignOutUrl="/login"
        appearance={appearance}
      >
        {children}
      </ClerkProvider>
    </ClerkActiveContext.Provider>
  );
}
