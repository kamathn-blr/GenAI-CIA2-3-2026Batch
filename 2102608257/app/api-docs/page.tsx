import { ApiDocsShell } from "@/components/api-docs/api-docs-shell";
import type { SwaggerExplorer } from "@/components/api-docs/swagger-explorer";
import { getOpenApiSpecification } from "@/lib/api/openapi";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function ApiDocsPage() {
  let serverUrl = "/";
  try {
    serverUrl = getServerEnv().APP_URL;
  } catch {
    serverUrl = "/";
  }

  const spec = getOpenApiSpecification(serverUrl) as unknown as Parameters<
    typeof SwaggerExplorer
  >[0]["spec"];

  return (
    <main>
      <ApiDocsShell spec={spec} />
    </main>
  );
}
