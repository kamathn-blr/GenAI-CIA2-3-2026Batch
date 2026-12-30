# WattWise
## Electricity Bill Analysis and Consumption Anomaly Detection Assistant

WattWise is a full-stack web application that helps users manage electricity bills, understand consumption trends, detect unusual usage, forecast future consumption, estimate costs using configurable tariffs, and ask questions through a text-and-voice AI assistant.

### Product goals
- Manage bills through manual entry or PDF/image upload.
- Extract bill fields with a hybrid parser-first, AI-fallback workflow.
- Require user review before extracted data becomes verified.
- Visualize consumption, expenses, and historical comparisons.
- Detect anomalies using explainable deterministic algorithms.
- Forecast consumption when sufficient history exists.
- Calculate estimated costs using user-configured tariffs.
- Provide Groq-powered explanations through a provider abstraction.
- Support browser-based speech input and spoken responses.
- Provide in-app notifications, PDF reports, and authenticated REST APIs.

### Stack
- Next.js App Router + TypeScript
- Tailwind CSS + shadcn/ui
- Recharts
- Supabase Auth, PostgreSQL, Storage, and Row Level Security
- Groq API initially, behind an AI provider interface
- Deterministic TypeScript analytics and forecasting
- Browser Speech Recognition and Speech Synthesis where supported
- Vercel deployment
- OpenAPI/Swagger documentation

Check current package versions, API behaviour, and model capabilities during implementation. Never assume a Groq model supports image/audio input without verifying that exact model.

### Repository structure
```text
wattwise/
├── app/                    # Next.js routes and pages
├── components/             # Reusable UI components
├── lib/
│   ├── ai/                 # Provider interface and Groq adapter
│   ├── analytics/           # Metrics and anomaly detection
│   ├── billing/             # Bill domain services
│   ├── extraction/          # PDF/image parsing and AI fallback
│   ├── forecasting/
│   ├── tariffs/
│   ├── notifications/
│   ├── reports/
│   ├── security/
│   └── supabase/
├── types/
├── supabase/migrations/
├── tests/
├── docs/
│   ├── prd.md
│   ├── trd.md
│   ├── architecture.md
│   ├── rules.md
│   ├── design.md
│   ├── tasks.md
│   └── memory.md
├── public/
├── .env.example
└── README.md
```

## Installation

Prerequisites: Node.js 22+ LTS or Node.js 24, npm, a Supabase project (for Phase 1+), and a Groq API key (for Phase 4/7+).

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local`: `cp .env.example .env.local`
3. Add credentials and configuration as needed for each phase.
4. Apply Supabase migrations (from Phase 1 onward).

## Usage

1. Start the development server: `npm run dev` (or build and run production locally with `npm run build && npm run start`).
2. Open `http://localhost:3000`, sign up or sign in, and add verified bills manually, via PDF/image upload, or with the quick-start sample dataset button.
3. Explore `/analytics`, `/anomalies`, `/assistant`, `/forecast`, `/tariffs`, `/reports` (PDF export), and `/settings` (API keys) plus `/api-docs` (OpenAPI/Swagger UI).

Available scripts:
- `npm run dev`: start the Next.js development server
- `npm run build`: build the production bundle
- `npm run start`: run the built production server
- `npm run lint`: run ESLint checks
- `npm run typecheck`: run TypeScript type checking (`tsc --noEmit`)
- `npm test`: run the Vitest test suite

### Environment variables
```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
GROQ_API_KEY=
GROQ_MODEL=
AI_PROVIDER=groq
APP_URL=http://localhost:3000
API_KEY_PEPPER=
```
Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` may be public. Keep `CLERK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, and `API_KEY_PEPPER` server-side. Never commit `.env` files.

### Important data conventions
- Consumption is stored in kWh.
- Every bill stores its currency explicitly. INR may be the initial display preference, but no electricity tariff is assumed.
- Billing periods may differ in length; compare daily consumption when appropriate.
- Actual bill amounts are distinct from estimates.
- Anomaly detection and forecasting are deterministic; the LLM explains results but does not invent them.
- AI-extracted fields require user confirmation.

### API
External clients authenticate using `Authorization: Bearer <api-key>`. Show a newly created key once, store only a secure hash, support revocation and scopes, and apply rate limits. Public endpoints are versioned under `/api/v1` and documented with OpenAPI/Swagger.

### Quality gates
Before a feature is complete, run typecheck, lint, relevant tests, and production build. Test authorization and cross-user isolation. Include loading, empty, error, and success states. Do not expose secrets or private bill data in logs or client bundles.

### Production Deployment (Vercel + Supabase)

1. **Create and configure Clerk + Supabase project**:
   - In **Clerk Dashboard**, create an application, copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, and enable the **Supabase integration** (or note your Clerk Frontend API domain).
   - In **Supabase Dashboard → Authentication → Sign In / Providers → Third-Party Auth**, add **Clerk** using your Clerk domain so Supabase Postgres verifies Clerk JWTs automatically.
   - In Supabase SQL Editor, apply all migrations in order (`supabase/migrations/202612260001_profiles.sql` through `supabase/migrations/202612260009_clerk_third_party_auth.sql`).
   - Confirm the private `bill-documents` storage bucket exists and `FORCE ROW LEVEL SECURITY` policies are enabled on all 11 user tables.

2. **Configure Vercel environment variables** (never prefix secrets with `NEXT_PUBLIC_`):
   - Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Server-only: `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GROQ_MODEL` (verified for your desired modality on `console.groq.com/docs/models`), `AI_PROVIDER=groq`, `APP_URL=https://<your-domain>`, and `API_KEY_PEPPER` (generate a random 32+ character string, e.g. `openssl rand -hex 32`).

3. **Deploy and verify**:
   - Deploy with `npm run build` (`next build --webpack`) on Node 22+ / 24+.
   - Verify sign-up/sign-in, manual bill + PDF/image upload review flow, analytics/anomalies, `/assistant`, `/forecast`, `/tariffs`, `/reports` PDF export, `/settings` API key creation/revocation, and `/api-docs` (`/api/v1/openapi.json`).

### Known limitations
- **Rate limiting scope**: `lib/security/rate-limit.ts` uses an in-memory sliding window per Node runtime instance; for multi-region high-volume production traffic, back it with Redis/Upstash.
- **Voice support**: Speech-to-text and text-to-speech use the browser Web Speech API (`SpeechRecognition` / `speechSynthesis`), which varies by browser; text chat remains fully functional everywhere.
- **PDF image scans & AI features**: Scanned image PDFs without selectable text or image uploads require a configured vision-capable `GROQ_MODEL`; without `GROQ_API_KEY`, manual entry and deterministic analytics/forecasting/PDF reports continue working normally.
- **External API keys**: Require both `SUPABASE_SERVICE_ROLE_KEY` and `API_KEY_PEPPER` (minimum 16 characters) to be set in server environment variables.

## License

This project is licensed under the [MIT License](LICENSE).
