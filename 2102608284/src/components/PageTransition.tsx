"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * Seamless GPU-composited route entrance animation (opacity + subtle spring settle).
 * Respects prefers-reduced-motion via globals.css.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="xeno-page-enter">
      {children}
    </div>
  );
}
