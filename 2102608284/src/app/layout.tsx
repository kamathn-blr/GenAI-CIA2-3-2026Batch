import type { Metadata } from "next";
import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import { DatasetProvider } from "@/components/DatasetContext";
import { AppShell } from "@/components/AppShell";
import { XenotechBackdrop } from "@/components/XenotechBackdrop";
import {
  CLERK_XENO_APPEARANCE,
  isClerkServerConfigured,
} from "@/lib/auth/clerk-config";

export const metadata: Metadata = {
  title: "Mizan AI — Dataset Profiling & Data Dictionary Observatory",
  description:
    "Mizan AI (Arabic/Turkish: balance & precision measure) — Upload CSV datasets to detect column types, calculate quality metrics, visualize missing values and duplicates, enrich Kamus data dictionaries with Gemini AI, export reports, and integrate via documented API endpoints.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const clerkConfigured = isClerkServerConfigured();

  const innerApp = (
    <DatasetProvider>
      <div className="xeno-scope relative z-10 min-h-screen">
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center text-sm font-mono text-cyan-300">
              INITIALIZING OBSERVATORY...
            </div>
          }
        >
          <AppShell clerkConfigured={clerkConfigured}>{children}</AppShell>
        </Suspense>
      </div>
    </DatasetProvider>
  );

  return (
    <html lang="en" data-scroll-behavior="smooth" className="h-full antialiased dark">
      <body className="min-h-full bg-[#030712] text-slate-100 overflow-x-clip">
        <XenotechBackdrop />
        {/* ClerkProvider sits inside <body> per Next.js 16 Cache Components requirement */}
        {clerkConfigured ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            appearance={CLERK_XENO_APPEARANCE}
          >
            {innerApp}
          </ClerkProvider>
        ) : (
          innerApp
        )}
      </body>
    </html>
  );
}
