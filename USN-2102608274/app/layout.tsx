import type { Metadata } from "next";
import "./globals.css";
import "./extra.css";
import "./robot-stage.css";

export const metadata: Metadata = {
  title: "ShellSmith — Natural Language to Shell Script",
  description: "Turn a plain-language Linux task into a Bash script you can inspect and understand.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
