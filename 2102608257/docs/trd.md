# Technical Requirements Document (TRD)

## 1. Stack
- Next.js App Router, TypeScript
- Tailwind CSS, shadcn/ui
- Recharts
- Supabase Auth, PostgreSQL, Storage, RLS
- Groq API behind an internal provider interface
- Deterministic TypeScript analytics and forecasting
- Browser Speech Recognition/Speech Synthesis
- Vercel deployment
- OpenAPI/Swagger

Use compatible stable dependency versions and verify current provider/model capabilities during implementation.

## 2. Architecture constraints
Use a modular monolith. Route Handlers handle auth, validation, orchestration, and response formatting. Domain logic belongs in server-side services. Do not call Groq from the browser. Never expose service-role credentials. Normal user operations should use user-scoped Supabase access and RLS.

## 3. Suggested modules
```text
lib/
  ai/{provider,groq-provider,prompts,schemas}
  analytics/{consumption,comparisons,anomaly-detection}
  billing/{bill-service,bill-validation}
  extraction/{extraction-service,pdf-parser,image-parser,ai-fallback}
  forecasting/forecast-service
  tariffs/{tariff-calculator,tariff-validation}
  notifications/
  reports/
  security/{api-key-service,rate-limit,audit}
  supabase/
  validation/
```

## 4. Logical database schema
Use UUID primary keys, foreign keys, UTC timestamps, indexes, constraints, and RLS.

### profiles
`id` references `auth.users.id`; `display_name`; `preferred_currency` (initial preference INR); `timezone`; timestamps.

### bills
`id`; `user_id`; `provider_name`; `billing_period_start`; `billing_period_end`; `units_consumed_kwh`; `total_amount`; `currency`; optional previous/current meter readings and due date; `source_type` (`manual|upload`); `verification_status` (`verified|needs_review`); optional source file path; timestamps.

### bill_extractions
`id`; `user_id`; optional `bill_id`; `file_path`; status (`queued|parsing|ai_fallback|needs_review|confirmed|failed`); extracted JSON payload; per-field confidence JSON; parser name/version; safe error code; timestamps.

### tariff_profiles
`id`; `user_id`; `name`; `currency`; `fixed_charge`; additional charges; `slab_mode` (`progressive|flat`); optional effective dates; `is_default`; timestamps.

### tariff_slabs
`id`; `tariff_profile_id`; lower and optional upper kWh bounds; rate per kWh; sort order.

### anomaly_events
`id`; `user_id`; optional `bill_id`; metric; observed and baseline values; deviation percent; severity (`low|medium|high`); rule ID; algorithm version; evidence JSON; status (`open|acknowledged|dismissed`); created timestamp.

### forecasts
`id`; `user_id`; target period; predicted kWh; optional lower/upper estimates; method and algorithm version; input window; data points used; limitations JSON; created timestamp.

### notifications
`id`; `user_id`; event type; title/message; related entity; deduplication key; optional `read_at`; created timestamp.

### api_keys
`id`; `user_id`; name; non-secret key prefix; key hash; scopes; optional last-used/expiry/revocation timestamps; created timestamp. Never persist raw key material.

### audit_logs
Minimal action/resource metadata and timestamp. Never log credentials, tokens, full bills, or sensitive prompt context.

## 5. Data conventions
- Consumption: kWh.
- Store money with fixed-precision numeric/decimal, not binary floating point.
- Explicit currency on every bill and tariff.
- Billing period end must not precede start.
- Non-negative consumption and amount.
- Dates represent billing periods; timestamps are UTC.
- Do not assume all bills are calendar-month bills.
- Actual bill values remain distinct from estimates.

## 6. Hybrid extraction pipeline
1. Authenticate and validate MIME/content, extension, size, and quota.
2. Upload to private user-scoped storage.
3. Create extraction record.
4. Parse PDF text or use an appropriate document/image parser.
5. Normalize into a typed schema and validate.
6. If incomplete/low confidence, invoke AI fallback.
7. Verify exact model modality support before passing images/documents.
8. Validate structured response at runtime.
9. Present editable review UI.
10. Save as verified only after explicit user confirmation.

Extraction failure must leave manual entry available.

## 7. AI provider interface
Define a provider-neutral interface, e.g.:
```ts
interface AIProvider {
  generateAnswer(input: AssistantInput): Promise<AssistantResult>;
  extractBill?(input: BillExtractionInput): Promise<ExtractionResult>;
}
```
Select provider using `AI_PROVIDER=groq`; configure model through `GROQ_MODEL`. Keep provider SDK types inside adapter. Add timeouts, bounded retries for transient failures, response validation, and safe error mapping. Never permit arbitrary SQL/tool execution by the LLM.

## 8. Analytics and anomaly requirements
Pure functions accept normalized verified observations. Consider kWh per day, total kWh, and amount only with currency/tariff context. Methods may include period-over-period change, historical mean/median, and standard-deviation checks. Require minimum sample sizes; guard zero denominators; handle missing dates/outliers; persist evidence, rule ID, and algorithm version.

## 9. Forecasting
Start with a transparent moving or weighted average. Use normalized daily consumption when period lengths differ. Add seasonal methods only with sufficient history. Record input window, method, data count, and limitations. Calculate forecasted cost separately through the tariff engine.

## 10. Tariff engine
Support progressive and explicitly selected flat slabs, fixed charges, additional charges, currency, and effective dates. Define rounding rules. Validate slab order, gaps/overlaps according to the chosen tariff model, and open-ended final slab. Unit-test zero use and all boundaries.

## 11. Voice
Feature-detect browser APIs. Ask for microphone access only after user action. Display editable transcript. Support stop/cancel, permission denial, unsupported browser, no speech, and network failure. Text assistant remains functional. Do not persist raw audio by default.

## 12. REST API
Base path `/api/v1`. Initial routes:
- `POST /bills`, `GET /bills`, `GET /bills/{id}`, `PATCH /bills/{id}`, `DELETE /bills/{id}`
- `GET /analytics`, `GET /anomalies`, `GET /forecast`
- `POST /assistant/chat`
- `GET /reports`
- `POST/GET /api-keys`, `DELETE /api-keys/{id}`

Use Bearer API keys for external data endpoints. API-key management should use the authenticated web session. Use consistent JSON errors, pagination, correct HTTP codes, and no stack traces.

## 13. Security
Enable RLS on every user-owned table. Verify ownership for every resource. Keep service-role key and Groq key server-only. Generate high-entropy API keys; store only hash/HMAC with server-side pepper; never accept keys in query parameters. Apply scopes and rate limits. Validate uploads beyond extension checks. Keep storage private and use short-lived signed URLs. Sanitize AI output and avoid secret/personal data logging. Add appropriate security headers and CSRF protections for cookie-authenticated mutations.

## 14. Testing
Unit: validators, tariff calculations, analytics, anomaly rules, forecasts. Integration: database access, extraction, AI adapter errors, API key lifecycle. E2E: auth, bill entry/upload review, dashboard, anomalies, assistant, reports. Security: cross-user access, revoked/expired keys, scopes, rate limits, oversized uploads. Require lint, typecheck, tests, and production build.

## 15. Deployment
Vercel + Supabase. Separate dev/prod secrets, configure auth redirect URLs, apply migrations deliberately, and verify no privileged secret enters client bundles.
