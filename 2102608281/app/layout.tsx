import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "ResearchIQ | Your Intelligent Research Companion", description: "Understand, explore, and compare research papers with grounded AI answers." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body suppressHydrationWarning>{children}</body></html>; }
