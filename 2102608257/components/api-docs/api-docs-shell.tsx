"use client";

import * as React from "react";
import { SwaggerExplorer } from "@/components/api-docs/swagger-explorer";
import { PRIMARY_NAV_ITEMS } from "@/components/layout/app-shell";
import { FloatingMorphNav } from "@/components/shared/floating-morph-nav";

export function ApiDocsShell({
  spec,
}: {
  spec: Parameters<typeof SwaggerExplorer>[0]["spec"];
}) {
  const [menuOpen, setMenuOpen] = React.useState(false);

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--ww-bg)] text-[var(--ww-text)]">
      <div
        data-menu-backdrop-target=""
        data-menu-open={menuOpen ? "true" : "false"}
        className="min-h-screen origin-center"
        style={{
          transform: menuOpen ? "scale(0.975)" : "scale(1)",
          filter: menuOpen ? "blur(1.75px)" : "blur(0px)",
          opacity: menuOpen ? 0.92 : 1,
          transition: menuOpen
            ? "transform 520ms cubic-bezier(0.22, 1, 0.36, 1), filter 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease"
            : "transform 680ms cubic-bezier(0.22, 1, 0.36, 1), filter 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 680ms ease",
        }}
      >
        <SwaggerExplorer spec={spec} />
      </div>

      <FloatingMorphNav
        items={PRIMARY_NAV_ITEMS}
        secondaryItems={[
          { label: "Main website", href: "/" },
          { label: "API Docs", href: "/api-docs" },
        ]}
        activeHref="/api-docs"
        brandHref="/"
        brandLabel="WattWise"
        panelId="api-docs-floating-nav"
        onOpenChange={setMenuOpen}
      />
    </div>
  );
}
