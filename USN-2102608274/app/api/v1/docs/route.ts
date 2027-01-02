export async function GET() {
  return Response.json({
    openapi: "3.1.0",
    info: { title: "ShellSmith API", version: "1.1.0", description: "Generate and iteratively refine shell scripts from natural-language Linux tasks. Scripts are returned for review and are never executed." },
    servers: [{ url: "/" }],
    paths: {
      "/api/v1/generate": { post: { summary: "Generate or refine a shell script", security: [{ BearerAppKey: [] }], requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["task"], properties: { task: { type: "string", maxLength: 6000 }, shell: { type: "string", enum: ["bash", "sh", "zsh", "fish"], description: "Target shell; defaults to bash." }, distro: { type: "string", enum: ["Ubuntu / Debian", "Fedora / RHEL", "Arch Linux", "Portable Linux"] }, experience: { type: "string", enum: ["beginner", "intermediate", "advanced"] }, previousScript: { type: "string", maxLength: 20000, description: "Current script to refine. Must be provided together with refinementInstruction." }, refinementInstruction: { type: "string", maxLength: 1500, description: "Requested change to the current script. Must be provided together with previousScript." } } } } } }, responses: { "200": { description: "Structured generated or refined script and safety review" }, "400": { description: "Invalid request" }, "401": { description: "Missing or invalid app API key" }, "413": { description: "Request body or field exceeds its size limit" }, "429": { description: "Provider rate limit" }, "502": { description: "Provider or model response error" }, "503": { description: "Server configuration unavailable" } } } },
      "/api/v1/health": { get: { summary: "Read service readiness", responses: { "200": { description: "Service status and non-secret configuration flags" } } } },
      "/api/v1/docs": { get: { summary: "Read this API description", responses: { "200": { description: "OpenAPI 3.1 JSON document" } } } },
    },
    components: { securitySchemes: { BearerAppKey: { type: "http", scheme: "bearer", description: "Use the server-configured APP_API_KEY. This is separate from GEMINI_API_KEY." } } },
  }, { headers: { "cache-control": "public, max-age=300" } });
}
