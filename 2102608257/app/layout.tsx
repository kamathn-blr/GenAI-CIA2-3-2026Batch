import type { Metadata } from "next";
import { Caveat, Inter, JetBrains_Mono } from "next/font/google";
import Script from "next/script";
import { GlassShatterProvider } from "@/components/shared/glass-shatter";
import { TelemetryElectricityBackdrop } from "@/components/shared/telemetry-electricity-backdrop";
import { ClerkThemedProvider } from "@/components/theme/clerk-themed-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ToastProvider } from "@/components/ui/toast";
import {
  getClerkFrontendApiOrigin,
  isClerkPublicConfigured,
} from "@/lib/auth/clerk-config";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-script",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "WattWise — Electricity Bill Analysis & Anomaly Detection",
    template: "%s | WattWise",
  },
  description:
    "Analyze electricity bills, track daily kWh consumption, detect explainable usage anomalies, forecast future demand, and estimate tariff costs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const clerkEnabled = isClerkPublicConfigured();
  const clerkOrigin = getClerkFrontendApiOrigin();

  return (
    <html
      lang="en"
      data-theme="light"
      data-theme-mode="auto"
      className={`${inter.variable} ${jetbrainsMono.variable} ${caveat.variable} light`}
      suppressHydrationWarning
    >
      {clerkOrigin ? (
        <head>
          <link rel="preconnect" href={clerkOrigin} crossOrigin="anonymous" />
          <link rel="dns-prefetch" href={clerkOrigin} />
        </head>
      ) : null}
      <body className="min-h-screen bg-[var(--background)] font-sans text-[var(--foreground)] antialiased">
        <Script src="/theme-init.js" strategy="beforeInteractive" />
        <ThemeProvider initialTheme="light" initialPreference="auto">
          <ClerkThemedProvider enabled={clerkEnabled}>
            <TelemetryElectricityBackdrop />
            <GlassShatterProvider>
              <div id="wattwise-shatter-stage" className="min-h-screen">
                <ToastProvider>{children}</ToastProvider>
              </div>
            </GlassShatterProvider>
          </ClerkThemedProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
