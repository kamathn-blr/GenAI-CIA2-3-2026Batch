# Development Rules

These rules are mandatory for Codex, Antigravity, and human contributors.

## 1. Before coding
1. Read `README.md` and all files in `docs/`.
2. Read `tasks.md`; implement phases in order.
3. Inspect the repository before creating or replacing files.
4. Preserve working code unless a change is necessary and understood.
5. Work on one coherent task at a time.
6. Run relevant tests, lint, and typecheck after changes.
7. Update `tasks.md` and `memory.md` after meaningful progress.
8. Never claim completion without satisfying acceptance criteria.
9. If credentials are missing, implement safe configuration boundaries and document setup; do not fake a successful integration.
10. Ask before adding paid services or changing the agreed stack materially.

## 2. Code and architecture
- TypeScript throughout.
- Next.js App Router and Route Handlers.
- Modular monolith for Version 1.
- Keep domain logic out of UI components.
- Validate all external input at server boundaries.
- Use shared types and runtime schemas.
- Avoid duplicated business rules and unnecessary dependencies.
- Keep privileged database operations server-side.

## 3. Security
- Never hardcode or commit secrets.
- Never expose Groq key, Supabase service-role key, or API-key pepper through `NEXT_PUBLIC_` variables.
- Enforce RLS on all user-owned tables.
- Verify ownership for every resource ID received from a client.
- Store only hashes/HMACs of API keys; show raw keys once.
- Never log passwords, tokens, API keys, or full bill contents.
- Apply rate limits to AI, upload, auth-sensitive, and external API operations.
- Validate file content, size, and type; do not trust filenames.
- Keep storage buckets private.
- Render AI output as text or sanitized Markdown, never arbitrary HTML.
- Do not allow LLMs to execute arbitrary SQL, shell commands, or privileged actions.

## 4. AI
- Groq is the initial provider, not a domain-layer dependency.
- Route all model calls through the provider interface.
- Verify exact model availability and modality support at implementation time.
- Validate structured extraction output at runtime.
- Require user confirmation of extracted bill fields.
- Use deterministic code for numeric analytics.
- Provide only minimum relevant user context.
- Treat uploaded documents and AI output as untrusted.
- Explain uncertainty; never invent missing facts.
- Handle timeout, rate limit, malformed output, and provider outage.

## 5. Analytics and tariff calculations
- Store energy in kWh.
- Use decimal-safe money calculations.
- Normalize by billing-period duration where appropriate.
- Version deterministic anomaly and forecast algorithms.
- Store anomaly evidence and baseline.
- Require enough history for statistical claims.
- Guard zero denominators, missing values, and outliers.
- Label forecasts as estimates.
- Never hardcode an assumed official tariff.
- Clearly distinguish progressive and flat slabs.
- Test slab boundaries, fixed charges, additional charges, and rounding.
- Keep estimated amount separate from actual bill amount.

## 6. UI/UX
- Follow `design.md` tokens and components.
- Responsive layouts and accessible labels.
- Keyboard navigation and visible focus.
- Do not use color alone for severity.
- Include loading, empty, success, and error states.
- Confirm destructive actions.
- Make microphone/listening/playback state visible.
- Preserve text assistant functionality when voice is unavailable.

## 7. API
- Public routes use `/api/v1`.
- Validate path, query, and body inputs.
- Use consistent JSON error shape and correct status codes.
- Paginate potentially large collections.
- Never return stack traces.
- Check key scopes, expiry, revocation, and rate limits.
- Document every public endpoint in OpenAPI.

## 8. Tests and definition of done
Add tests for validation, tariff boundaries, anomaly edge cases, forecast insufficiency, extraction schemas, API-key lifecycle, and cross-user access. A task is done only when acceptance criteria pass, lint/typecheck and relevant tests pass, and docs are updated. Run production build before milestone completion.

## 9. Git discipline
Use focused commits if committing. Do not rewrite history, push remotely, or publish deployments unless explicitly requested. Keep `.env.example` current. Exclude secrets, uploads, local databases, and build artifacts from Git.
