# Development Tasks and Roadmap

## Instructions to the coding agent
Build incrementally in the phases below. Do not attempt to generate the entire application in one pass. Inspect the repository first, maintain working functionality, and update this checklist and `memory.md` as work progresses.

A phase is complete only when its acceptance criteria and tests pass.

## Phase 0 — Repository and project foundation
- [x] Inspect existing files and preserve useful work.
- [x] Initialize Next.js App Router with TypeScript.
- [x] Configure Tailwind CSS and shadcn/ui.
- [x] Add lint, typecheck, test, and build scripts.
- [x] Establish folder structure and import aliases.
- [x] Add `.env.example` and safe environment validation.
- [x] Add base layout, fonts, metadata, and responsive app shell.
- [x] Add README setup instructions.

**Exit criteria:** app runs locally; lint, typecheck, and production build pass.

## Phase 1 — Supabase and authentication
- [x] Configure browser and server Supabase clients.
- [x] Implement signup, login, logout, and recovery flow.
- [x] Add protected route/layout handling.
- [x] Create initial migrations for profiles.
- [x] Enable RLS and test profile isolation.
- [x] Add account settings basics.

**Exit criteria:** authenticated user can access protected pages; unauthenticated user cannot; RLS tests pass.

## Phase 2 — Core UI and design system
- [x] Implement navigation and responsive dashboard shell.
- [x] Create shared cards, buttons, form fields, tables, dialogs, and toasts.
- [x] Implement loading, empty, error, and success states.
- [x] Apply design tokens from `design.md`.
- [x] Check keyboard access and contrast.

**Exit criteria:** all primary routes have a coherent responsive shell.

## Phase 3 — Bill management
- [x] Create bills migration, indexes, constraints, and RLS.
- [x] Implement bill domain types and validation schemas.
- [x] Implement create/list/detail/update/delete services and API routes.
- [x] Build manual bill form and bill history.
- [x] Add duplicate warning logic.
- [x] Add unit/integration tests.

**Exit criteria:** users can manage only their own bills; validation and tests pass.

## Phase 4 — Upload and hybrid extraction
- [x] Create private storage bucket and policies.
- [x] Add upload validation and size limits.
- [x] Implement deterministic PDF text extraction.
- [x] Implement image/document parsing adapter as supported by selected libraries/services.
- [x] Define normalized extraction schema and field-level confidence.
- [x] Add AI fallback behind provider/capability checks.
- [x] Build extraction review/edit/confirm UI.
- [x] Add failure, retry, and manual-entry fallback paths.
- [x] Test malformed, unsupported, incomplete, and valid documents.

**Exit criteria:** user can upload, review, correct, and confirm a bill; no unreviewed extraction is marked verified.

## Phase 5 — Dashboard and analytics
- [x] Implement summary and aggregation services.
- [x] Normalize daily consumption for period comparisons.
- [x] Add consumption and cost charts.
- [x] Add date filters and period comparisons.
- [x] Ensure all metrics use verified records and explicit currency.
- [x] Test aggregates against sample fixtures.

**Exit criteria:** dashboard values reconcile with source bills and show correct units.

## Phase 6 — Anomaly detection
- [x] Define versioned anomaly rule contracts.
- [x] Implement period-over-period comparisons.
- [x] Implement historical baseline and standard-deviation checks with minimum sample sizes.
- [x] Handle missing periods, zero baselines, and outliers.
- [x] Persist anomaly evidence and severity.
- [x] Recompute on bill create/update/delete.
- [x] Build anomaly list/detail UI.
- [x] Add deterministic unit tests.

**Exit criteria:** same input/version produces same evidence; insufficient data is handled honestly.

## Phase 7 — AI assistant (Groq)
- [x] Verify current Groq API and selected model availability.
- [x] Define provider-neutral AI interface.
- [x] Implement Groq adapter using server-only credentials.
- [x] Add prompt/context builder with minimum authorized data.
- [x] Add runtime response validation and safe rendering.
- [x] Build text chat UI and suggested questions.
- [x] Add timeouts, rate-limit handling, and retry UX.
- [x] Test provider failure and data-grounding behaviour.

**Exit criteria:** assistant answers using authorized context; Groq secret never reaches client.

## Phase 8 — Voice assistant
- [x] Feature-detect speech recognition and speech synthesis.
- [x] Implement microphone permission flow.
- [x] Show editable transcript before submission.
- [x] Add listening, processing, error, speaking, and stop states.
- [x] Add unsupported-browser and permission-denied fallback.
- [x] Test text-only operation.

**Exit criteria:** voice works where supported and text assistant remains fully usable.

## Phase 9 — Tariffs, cost estimation, and forecast
- [x] Create tariff profile/slab migrations and RLS.
- [x] Implement progressive and flat slab calculator.
- [x] Define decimal-safe rounding rules.
- [x] Build tariff CRUD and preview UI.
- [x] Implement baseline forecast algorithm and sufficiency rules.
- [x] Persist forecast method, data window, and limitations.
- [x] Calculate forecast cost using selected tariff.
- [x] Test slab boundaries, rounding, zero use, and forecast edge cases.

**Exit criteria:** tariff results match test fixtures; forecasts are labelled estimates and reject insufficient data.

## Phase 10 — Notifications and recommendations
- [x] Create notifications schema and RLS.
- [x] Implement idempotent anomaly notification creation.
- [x] Build notification list and read/unread actions.
- [x] Add recommendation rules based on available verified data.
- [x] Ensure no unsupported appliance-level claims.

**Exit criteria:** duplicate events do not create duplicate notifications; user isolation is tested.

## Phase 11 — PDF reports
- [x] Define report filters and content sections.
- [x] Generate PDF server-side.
- [x] Include summaries, charts/tables, anomalies, and forecast where available.
- [x] Label estimated and AI-generated content.
- [x] Store reports privately or stream downloads securely.
- [x] Test ownership, formatting, and failure paths.

**Exit criteria:** user can download a readable report containing only their authorized data.

## Phase 12 — External API and API keys
- [x] Implement high-entropy API key generation.
- [x] Store only key hash/HMAC and safe prefix.
- [x] Build create/list/revoke management UI.
- [x] Implement Bearer authentication middleware.
- [x] Add scope, expiry, revocation, and rate-limit checks.
- [x] Implement versioned endpoints and pagination.
- [x] Add consistent error responses.
- [x] Generate OpenAPI specification and Swagger UI.
- [x] Test cross-user access and key lifecycle.

**Exit criteria:** API key lifecycle works; unauthorized and revoked requests fail; docs match implementation.

## Phase 13 — Final QA, security, and deployment
- [x] Run full lint, typecheck, unit, integration, and E2E suites.
- [x] Run production build.
- [x] Test mobile and desktop layouts.
- [x] Review RLS policies and API ownership checks.
- [x] Review upload and AI abuse cases.
- [x] Confirm no secrets in Git or client bundle.
- [ ] Configure Vercel and production Supabase settings.
- [x] Apply production migrations.
- [ ] Verify deployed auth, bill flow, analytics, assistant, and API.
- [x] Update README with deployment instructions and known limitations.

**Exit criteria:** deployed application works; critical security and functional tests pass.

## Current progress
- [x] Phase 0
- [x] Phase 1
- [x] Phase 2
- [x] Phase 3
- [x] Phase 4
- [x] Phase 5
- [x] Phase 6
- [x] Phase 7
- [x] Phase 8
- [x] Phase 9
- [x] Phase 10
- [x] Phase 11
- [x] Phase 12
- [ ] Phase 13

Do not mark a phase complete until verified.
