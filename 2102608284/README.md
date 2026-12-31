# Mizan AI — Dataset Profiling and Automatic Data Dictionary Generator

> **Student:** Mohd Husainul Haque (`USN: 2102608284`)  
> **Brand Identity:** **Mizan AI** (*Kamus · Observatory*) — *Mizan* (Arabic **ميزان** / Turkish *mizan*): precision scale / trial balance; *Kamus* (Arabic **قاموس** / Turkish *kamus*): dictionary / vast ocean.  
> **University Generative AI Project (BTIN135 — CIA-2/3)**  
> **Faculty Review Deadline:** 5 January 2027 · **Final Submission Deadline:** 15 January 2027  
> **Live Deployment (Vercel):** [https://data-dictionary-app-eta.vercel.app](https://data-dictionary-app-eta.vercel.app)  
> **Status:** Production build (`28/28` routes), `30/30` automated tests, live Gemini AI (`gemini-3.5-flash-lite`), live Supabase Postgres, and Clerk auth (with Glassy OTP V15 + Google OAuth) are deployed and verified · Formal faculty sign-off on [`API_CHECKPOINT.md`](API_CHECKPOINT.md) is **pending**.

> **Final University Repository:** `https://github.com/kamathn-blr/GenAI-CIA2-3-2026Batch.git`  
> *(Submitted via fork & Pull Request under branch/folder `2102608284` for faculty review and merge.)*

---

## 1. Problem Statement

Raw CSV datasets are frequently shared without documentation, hiding missing values, duplicate rows, inconsistent formats, mixed data types, and ambiguous column names. Creating accurate data dictionaries manually is slow and error-prone. Sending entire raw datasets directly to an LLM is also risky because it can hallucinate statistics and expose personal or sensitive values.

## 2. Project Objectives

1. Parse real CSV datasets safely in the browser and via server APIs with strict validation errors.
2. Compute **exact, reproducible, deterministic** column and dataset quality statistics with zero AI hallucination.
3. Visualize missing values, data-type distributions, numeric histograms, frequent categories, and completeness indicators.
4. Generate a searchable, sortable, inline-editable **Automatic Data Dictionary** that works offline without AI.
5. Integrate **Google Gemini AI** server-side using privacy-redacted column summaries to suggest business-friendly names, descriptions, quality summaries, cleaning actions, and anomaly explanations.
6. Export readable, properly formatted reports (**Profile JSON**, **Dictionary CSV**, **Dictionary JSON**, **Markdown Report**, and **Print/PDF**).
7. Expose core capabilities through documented `/api/v1/*` endpoints with OpenAPI 3.1 docs and structured API key authentication/authorization (pending faculty review checkpoint).

---

## 3. Core Features

- **CSV Upload & Validation (`/upload`):** Drag-and-drop or file picker, configurable max file size (`1 / 5 / 10 / 25 MB`, default `10 MB`), UTF-8 BOM stripping, Windows/Mac/Linux line-ending normalization (`CRLF`/`LF`/`CR`), quoted commas and escaped quotes (`""`), clear errors for empty/binary/unclosed-quote/mismatched files, downloadable sample CSVs (`ecommerce_sales.csv`, `student_records.csv`), and paginated preview table (`10 / 25 / 50` rows/page with search and missing-value badges).
- **Deterministic Profiling Engine (`/profile`):** Pure TypeScript engine (`src/lib/profiler/profiler.ts`) computing inferred type (`integer`, `float`, `boolean`, `date`, `email`, `url`, `categorical`, `mixed`, `text`, `empty`), confidence %, total/valid/missing values and %, unique/repeated frequency, numeric `min`/`max`/`mean`/`median`/population `σ`/histogram, date range & span days, text length bounds, constant/empty/mixed flags, invalid examples, and dataset-level duplicate rows.
- **Interactive Visualizations (`/profile`):** Responsive Recharts charts — column type donut, missing-value bar chart, numeric distribution histogram, most frequent category bar chart, clickable completeness indicators, interactive **Column Inspector**, and clearly labeled **Heuristic Quality Score** (`0.55×Completeness + 0.25×Uniqueness + 0.20×Consistency`).
- **Automatic Data Dictionary (`/dictionary`):** One entry per column with original name, suggested readable name, inferred type, example values, missing %, unique count, identifier candidacy & reason, validation observations, and explicit **Measured Fact vs. Inferred Description** badges (`deterministic`, `gemini_ai`, `user_edited`). Searchable, filterable, sortable, and inline-editable for both suggested field names and descriptions.
- **Direct Gemini AI Insights (`/insights`):** Official `@google/genai` SDK (`gemini-3.5-flash-lite`) with formal `responseSchema` structured output, automatic PII/sensitive-column redaction (with live collapsible JSON payload preview), 20-second timeout, and graceful error handling (`503` / `401` / `429` / `504`). Also includes a clearly labeled **Local Demo Preview (Not AI)** for offline layout inspection.
- **Report Exports, Cleaner & Developer Code (`/export`):** Dated downloads for **Dataset Profile JSON**, **Data Dictionary CSV** (RFC 4180 + UTF-8 BOM), **Data Dictionary JSON**, **Human-Readable Markdown Report**, **PostgreSQL `CREATE TABLE` DDL (`.sql`)**, **Python `pandas` loader (`.py`)**, **Print / Save PDF**, and a **One-Click CSV Cleaner & Live Re-Profiler** (deduplicate, trim whitespace, standardize missing tokens, `snake_case` headers) with syntax-highlighted previews and copy-to-clipboard.
- **Numeric Correlation Matrix (`/profile`):** Deterministic pairwise **Pearson `r` heatmap** across all numeric columns with exact pair counts (`n`) and strength interpretation.
- **External REST API & Docs (`/docs`, `/api/openapi.json`):** Consistent `{ ok, data | error, meta }` JSON envelope across all 8 `/api/v1/*` routes, live health check tester, error examples, data limits, use cases, and admin-protected `/api-keys` management UI.

---

## 4. Application Screenshots

*Actual screenshots captured directly from the running application (`http://localhost:3000`):*

### Overview Dashboard (`/`)
![Overview dashboard showing Upload Dataset, Try Sample Dataset, and sample benchmark](docs/screenshots/overview.png)

### Dataset Profile & Per-Column Statistics (`/profile`)
![Duplicate rows preview and deterministic Per-Column Statistical Summary table](docs/screenshots/profile-stats.png)

### Automatic Data Dictionary (`/dictionary`)
![Data Dictionary distinguishing measured validation observations from inferred and user-edited descriptions](docs/screenshots/data-dictionary.png)

### AI Insights — Privacy & Anomaly View (`/insights`)
![AI Insights showing measured baseline, demo preview anomaly explanation, and PII review](docs/screenshots/ai-insights.png)

### Export Reports (`/export`)
![Export Reports page with dated JSON, CSV, and Markdown download cards and live preview](docs/screenshots/export-reports.png)

---

## 5. Technology Stack

| Layer | Technology |
| :--- | :--- |
| Framework & Language | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript `5` |
| Styling & Icons | Tailwind CSS `4.3.3`, `lucide-react` |
| CSV Parsing & Validation | `papaparse`, `zod` |
| Visualizations | `recharts` |
| Generative AI | Google Gemini API via official `@google/genai` (`^3.12.0`), default model `gemini-3.5-flash-lite` |
| Database & Auth | Supabase Postgres (Free Tier) via `@supabase/supabase-js`, SHA-256 hashed scoped API keys, HMAC-signed HTTP-only admin cookie |
| Hosting | Vercel Hobby (Free Tier, Node.js runtime) |
| Automated Testing | Node.js built-in test runner (`node:test` + `node:assert/strict`) |

---

## 6. Architecture Overview

The application intentionally separates **exact deterministic calculations** from **Gemini semantic enrichment**:

1. **Browser Profiling:** CSV files are parsed and profiled directly in the browser using pure TypeScript (`src/lib/profiler/`), guaranteeing exact numbers and avoiding Vercel's 4.5 MB serverless body limit for interactive UI uploads.
2. **Server-Side Gemini Enrichment:** Clicking **Generate AI Insights** sends only a **compact, privacy-redacted column summary** (zero raw personal values) to a Next.js server route, which calls Gemini with a formal `responseSchema` and validates the response with Zod.
3. **Persistent Storage & Scoped External API:** External callers authenticate against `/api/v1/*` using SHA-256 hashed, scoped API keys stored in Supabase Postgres, with audit logging and sliding 1-minute rate limits (`api_usage_logs`).

```mermaid
flowchart LR
    U["Browser User"] -->|"Upload CSV / Explore"| UI["Next.js App Router UI (Client Profiling)"]
    UI -->|"POST /api/internal/enrich (Redacted summary only)"| API["Next.js Server Routes (Node.js Runtime)"]
    UI -->|"POST /api/internal/datasets"| API
    EXT["External App / curl / Postman"] -->|"Authorization: Bearer / x-api-key"| V1["External REST API (/api/v1/*)"]
    V1 --> AUTH["API Key Auth, Scopes & Rate Limit"]
    AUTH --> API
    API -->|"@google/genai (responseSchema, 20s timeout)"| GEM["Google Gemini API (Free Tier)"]
    API -->|"datasets, api_keys, api_usage_logs"| DB["Supabase Postgres (RLS Enabled)"]
```

---

## 7. Folder Structure

```text
data-dictionary-app/
├── docs/
│   └── screenshots/              # Actual captured screenshots used in README
├── public/
│   └── samples/
│       ├── ecommerce_sales.csv   # Built-in sample sales CSV (quoted commas, dupes, invalid email)
│       └── student_records.csv   # Built-in sample student CSV (GPA, booleans, missing grades)
├── src/
│   ├── app/
│   │   ├── page.tsx              # Overview dashboard
│   │   ├── upload/page.tsx       # Drag-and-drop CSV upload & paginated preview
│   │   ├── profile/page.tsx      # KPIs, heuristic quality score, 4 charts, stats, Column Inspector
│   │   ├── dictionary/page.tsx   # Searchable, sortable, editable data dictionary
│   │   ├── insights/page.tsx     # Gemini AI insights, privacy preview, anomaly explanations
│   │   ├── export/page.tsx       # Profile JSON, Dictionary CSV/JSON, Report MD, Print/PDF
│   │   ├── datasets/             # Saved dataset history & detail report viewer
│   │   ├── api-keys/page.tsx     # Admin-protected API key manager
│   │   ├── docs/page.tsx         # Interactive API documentation & live health test
│   │   ├── about/page.tsx        # Concise project overview for faculty review
│   │   └── api/
│   │       ├── openapi.json/     # OpenAPI 3.1 JSON specification
│   │       ├── internal/         # App-only routes (auth, key CRUD, dataset save, UI enrich)
│   │       └── v1/               # External REST API (health, profile, dictionary, enrich, datasets, export)
│   ├── components/               # AppShell, DatasetContext, UploadZone, DataPreviewTable, QualityCharts, DictionaryTable, etc.
│   └── lib/
│       ├── api/responses.ts      # Consistent { ok, data | error, meta } JSON envelope
│       ├── auth/                 # admin-session.ts (HMAC cookie) & api-keys.ts (SHA-256 + scopes + rate limit)
│       ├── export/formatters.ts  # Profile JSON, Dictionary CSV (BOM), Dictionary JSON, Markdown report
│       ├── gemini/enrich.ts      # Official @google/genai client, responseSchema, timeout, error mapping
│       ├── openapi/spec.ts       # OpenAPI 3.1 generator synced with /api/v1 routes
│       ├── profiler/             # profiler.ts, types.ts, METHODOLOGY.md
│       ├── supabase/server.ts    # Server-only Supabase admin client
│       └── validation/schemas.ts # Shared Zod request/response schemas
├── supabase/
│   └── schema.sql                # One-shot Postgres schema with Row Level Security
├── tests/
│   ├── profiler.test.ts          # Known-dataset math, edge cases, CSV validation
│   ├── dictionary.test.ts        # 4 dataset types, readable names, PII redaction
│   ├── api.test.ts               # OpenAPI-vs-disk sync, schemas, SHA-256 key hashing
│   └── export.test.ts            # Commas, escaped quotes, UTF-8 non-ASCII round-trip
├── API_CHECKPOINT.md             # Required faculty-reviewed external API key checkpoint
├── DEPLOYMENT_GUIDE.md           # Beginner-friendly Vercel deployment guide
├── .env.example                  # Safe blank environment variable template
└── package.json
```

---

## 8. Local Setup Instructions

### Prerequisites
- Node.js `v20+` (verified on `v24.19.0`)
- `npm` (`v10+`, verified on `11.17.0`)
- Git

### Steps
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:** Copy `.env.example` to `.env.local` and fill in your values (never commit `.env.local`):
   ```env
   GEMINI_API_KEY=your_google_ai_studio_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
   ADMIN_PASSWORD=your_strong_admin_password
   SESSION_SECRET=random_32_plus_char_secret
   NEXT_PUBLIC_MAX_CSV_SIZE_MB=10
   ```
   *(The app still runs locally for CSV profiling, charts, deterministic dictionary, and exports even before adding keys.)*
3. **Create Supabase tables:** Paste [`supabase/schema.sql`](supabase/schema.sql) into Supabase **SQL Editor → Run**.
4. **Start the dev server:**
   ```bash
   npm run dev
   ```
   Open **http://localhost:3000**.

---

## 9. Gemini Integration Overview

- **SDK & Model:** Uses the official `@google/genai` SDK (`^3.12.0`) targeting `gemini-3.5-flash-lite` (free tier on Google AI Studio; overridable via `GEMINI_MODEL`).
- **Privacy Protection:** `buildEnrichmentRequestPayload()` automatically strips sample values (`sampleValues: []`, `redactedForPrivacy: true`) for sensitive/PII columns (`email`, `name`, `phone`, `address`, `ssn`, `dob`, `password`, etc.) and redacts email strings inside warnings.
- **Structured Outputs:** Requests formal `responseSchema` JSON via `Type` enum and validates strictly with Zod for all 5 tasks: improved descriptions, suggested business-friendly field names, dataset quality summary, cleaning recommendations, and plain-language anomaly explanations.
- **Graceful Degradation:** Explicit 20-second timeout (`504`), clear errors for missing key (`503`), invalid key (`401`), quota limit (`429`), and malformed output (`502`). Core deterministic features remain fully usable.

---

## 10. API Documentation Location

- **In-app Interactive Docs:** `/docs` (`http://localhost:3000/docs`) — API overview, all 8 endpoints, request formats, `200 OK` examples, 6 error examples, data limits, 3 use cases, and a live `Run Health Check` button.
- **Machine-Readable Spec:** `GET /api/openapi.json` (OpenAPI 3.1; automatically verified against disk routes by `npm test`).
- **Methodology Docs:** [`src/lib/profiler/METHODOLOGY.md`](src/lib/profiler/METHODOLOGY.md).
- **Security Review Gate:** [`API_CHECKPOINT.md`](API_CHECKPOINT.md).

---

## 11. Deployment Instructions

See the full click-by-click beginner guide in **[`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md)** covering:
- Setting up free GitHub, Google AI Studio, Supabase, and Vercel Hobby accounts
- Running `supabase/schema.sql`
- Pushing code safely without `.env.local`
- Importing to Vercel, adding environment variables, and verifying the live URL

*(No public deployment has been performed yet — requires your account setup and authorization.)*

---

## 12. Testing Instructions

Run all verification checks from the project root:

```bash
# TypeScript type check
npx tsc --noEmit

# Automated unit, dictionary, export, and OpenAPI sync tests (25 tests)
npm test

# ESLint check
npm run lint

# Production build (26 routes)
npm run build
```

**Latest Verified Results (20 December 2026):**
- `tsc --noEmit`: **PASS** (0 errors)
- `npm test`: **PASS** (25 / 25 tests in ~655 ms)
- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm run build`: **PASS** (all 26 routes compiled cleanly)
- Large CSV stress test (`20,010` rows / `1.13 MB`): **PASS** (profiled in `~300–430 ms`, all 4 exports in `1 ms`)
- Browser E2E checks: **PASS** across all core pages, empty/malformed/large uploads, sorting, dual editing, exports, `/docs`, and `/about`

---

## 13. Known Limitations

- **Heuristic quality score:** `0.55×Completeness + 0.25×Uniqueness + 0.20×Consistency` is a quick heuristic indicator, not a formal domain-specific audit.
- **External credentials not yet live-tested:** Live Gemini API enrichment (`GEMINI_API_KEY`) and live Supabase persistence / API key auth (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`) have not been executed against live cloud services yet.
- **File size limits:** Browser uploads support up to `25 MB` (default `10 MB`); external API CSV payloads cap at `4 MB` to stay under Vercel Hobby's `4.5 MB` default request body limit.
- **Gemini free tier:** Subject to Google AI Studio per-project RPM/TPM quotas and a 20-second app timeout.
- **External API submission gate:** Structured API key authentication and authorization must complete faculty review before enabling external access.

---

## 14. University Requirements & Faculty Review Checklist

| University Requirement | Implemented Feature / Location | Verification Evidence | Status |
| :--- | :--- | :--- | :--- |
| Individual functional application | Full Next.js dashboard (`/`, `/upload`, `/profile`, `/dictionary`, `/insights`, `/export`, `/datasets`, `/about`, `/sign-in`, `/sign-up`) | `npm run build` (`28/28` routes), `npm test` (`30/30`), live Vercel browser checks | **Implemented & Live** |
| Upload CSV, detect types, quality stats, missing/dupes | `src/lib/profiler/profiler.ts`, `UploadZone.tsx`, `DataPreviewTable.tsx` | `30/30` unit tests + invalid/empty upload checks | **Implemented & Verified** |
| Visualizations & interactive inspection | `QualityCharts.tsx`, `SchemaTopology.tsx`, `CorrelationMatrix.tsx`, frosted glass `KpiCard.tsx` | Verified live on `ecommerce_sales.csv` and `student_records.csv` | **Implemented & Live** |
| Automatic data dictionary, cleaner & exports | `DictionaryTable.tsx`, `formatters.ts`, `transformers.ts` (JSON/CSV/MD/PDF/SQL/pandas + CSV Cleaner) | Multi-dataset test suite + Unicode/quote CSV + SQL/pandas/Pearson tests | **Implemented & Verified** |
| Direct Gemini API integration | `src/lib/gemini/enrich.ts` (`@google/genai`, `gemini-3.5-flash-lite`, `responseSchema`, PII redaction) | Live `HTTP 200` call verified on Vercel with `GEMINI_API_KEY` | **Live & Verified** |
| External application API endpoints | `/api/v1/health`, `/profile`, `/dictionary`, `/dictionary/enrich`, `/datasets`, `/datasets/[id]`, `/datasets/[id]/export` | Consistent `{ ok, data \| error, meta }` envelope; live `200`/`401`/`403`/`503` checks | **Implemented & Live** |
| Structured API key auth & authorization | `src/lib/auth/api-keys.ts`, `supabase/schema.sql`, `/api-keys`, `API_CHECKPOINT.md` | SHA-256 hashing + live `401`/`403`/`200` matrix verified against Supabase Postgres | **Pending Formal Faculty Sign-Off** |
| API documentation | `/docs` + `GET /api/openapi.json` | Automated OpenAPI-vs-disk sync test passed; live `/docs` verified | **Implemented & Live** |
| Deployment on Vercel or free hosting | [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) | Live production URL: [https://data-dictionary-app-eta.vercel.app](https://data-dictionary-app-eta.vercel.app) | **Deployed & Live** |
| Iterative faculty reviews (by 5 Jan 2027) | Live deployment + `API_CHECKPOINT.md` + `/about` + `viva_prep_guide` | Ready for faculty review | **Ready for Review** |
| Final source code submission (by 15 Jan 2027) | Submitted under folder & branch `2102608284` via PR to `kamathn-blr/GenAI-CIA2-3-2026Batch` | `.env.local`, secrets, `node_modules`, `.next`, `.tmp-tests` excluded | **PR Raised for Review** |
| One-page handwritten report | Summary material in `/about` and `README.md` Sections 1–6 & 13 | To be handwritten by student (`GenAI - CIA - Report - Template.docx`) | **Student Action Item** |

### Submission Procedure
This project is submitted via Pull Request to `kamathn-blr/GenAI-CIA2-3-2026Batch` following the batch repository's `README.md`:
- Branch name: `2102608284`
- Folder name: `2102608284/`
- Environment variables configured in Vercel only (see `.env.example` for variable names — zero real secrets committed).
