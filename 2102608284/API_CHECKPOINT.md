# External API Integration & Security Checkpoint

> **Submission Status: PENDING FACULTY REVIEW (NOT YET SUBMISSION-READY)**
>
> The external `/api/v1/*` endpoints reuse the exact deterministic profiling, dictionary generation, and Gemini enrichment modules used by the dashboard. However, **external access must NOT be presented as submission-ready** until a qualified reviewer (faculty/advisor) verifies the live structured API key authentication and authorization integration below.

## Implemented Locally (Code Complete)
- Versioned endpoints under `/api/v1/*`:
  - `GET /api/v1/health` (public health & configuration status)
  - `POST /api/v1/profile` (dataset profiling — requires `profile:create` scope)
  - `POST /api/v1/dictionary` (deterministic data dictionary generation — requires `profile:create` scope)
  - `POST /api/v1/dictionary/enrich` (AI-assisted insights via Gemini — requires `dictionary:enrich` scope)
  - `GET /api/v1/datasets`, `GET /api/v1/datasets/{id}`, `GET /api/v1/datasets/{id}/export`, `DELETE /api/v1/datasets/{id}`
- Consistent JSON response envelope (`{ ok: true, data, meta }` and `{ ok: false, error: { code, message, details? }, meta }`).
- Fail-closed API key verification: returns `503` when Supabase is unconfigured (never bypasses auth!).
- SHA-256 hashing (`api_keys.key_hash`), one-time raw key display, prefix identification, expiration checks, instant revocation, scope enforcement (`403`), sliding 1-minute per-key rate limiting (`429`), and request logging (`api_usage_logs`).
- Machine-readable OpenAPI 3.1 specification at `GET /api/openapi.json` and interactive docs at `/docs`.

## Required Review Checklist Before External Access / Final Submission
A qualified reviewer must verify each item in a configured environment (with real Supabase + Gemini keys and HTTPS deployment on Vercel):

1. **Database & RLS:** Confirm `supabase/schema.sql` is applied in Supabase Postgres and Row Level Security blocks anonymous direct reads/writes to `api_keys`, `api_usage_logs`, and `datasets`.
2. **Environment Secrets:** Confirm `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, and `SESSION_SECRET` are set in Vercel only (never committed to Git or exposed via `NEXT_PUBLIC_`).
3. **Admin Key Management:** Verify `/api-keys` rejects unauthenticated requests (`401`) and creates SHA-256 hashed keys with no raw keys stored in Postgres.
4. **Live Auth & Authz Matrix:** Test protected `/api/v1/*` endpoints with:
   - Missing key → `401 Unauthorized`
   - Invalid key → `401 Unauthorized`
   - Revoked / expired key → `401 Unauthorized`
   - Valid key missing required scope → `403 Forbidden`
   - Valid key exceeding `rate_limit_per_min` → `429 Too Many Requests`
   - Valid key with correct scope → `200 OK` + audit row recorded in `api_usage_logs`
5. **Live Gemini Check:** Confirm `POST /api/v1/dictionary/enrich` succeeds with a real `GEMINI_API_KEY` and redacts PII sample values.
6. **Faculty Sign-Off:** Record faculty review approval before presenting the external API as submission-ready.
