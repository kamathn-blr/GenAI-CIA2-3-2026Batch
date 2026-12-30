# SLATE

**Group Expense Splitting and Settlement Management Assistant**

*Split Fair. Settle Smart. Anywhere.*

SLATE is a global, multi-currency SaaS platform for tracking shared expenses, computing exact deterministic balances, simplifying group debts, managing settlements with immutable audit trails, and generating grounded insights with Google Gemini AI (`SLATE AI`).

---

## Features

- **International Fintech UI**: Responsive React + Tailwind CSS interface with Light Mode and Dark Mode, deep navy/emerald visual system, tabular numerals, global search (`Ctrl+K`), loading/empty/error states, toasts, and confirmation dialogs.
- **Complete Authentication & Security**: Registration, login, logout (server-side session invalidation via `token_version`), password change, scrypt password hashing, HS256 JWT tokens, avatar upload, protected routes, strict group authorization, CORS, security headers, and sliding-window rate limiting.
- **Group Management**: Create/edit/delete groups across categories (`Travel`, `Household`, `Accommodation`, `Events`, `Dining`, `Business`, `Other`), owner/admin/member permissions, adding existing users, secure shareable invitation links (`/join/:token`), and activity logs.
- **5 Exact Expense Splitting Methods** (stored in exact integer minor currency units — zero floating-point drift):
  1. **Equal** — Divides evenly with deterministic minor-unit remainder distribution.
  2. **Percentage** — Validates exact 100% sum using decimal arithmetic and largest-remainder rounding.
  3. **Exact Amount** — Enforces exact participant total match.
  4. **Shares-Based** — Proportional weighted splits (e.g., `2 : 1 : 1`).
  5. **Custom** — Manual allocations with optional per-member labels.
- **Global Multi-Currency System**: 40+ ISO 4217 currencies (including 0-decimal `JPY`/`KRW`/`IDR`/`VND` and 3-decimal `KWD`/`BHD`/`OMR`) with verified live FX rate fetching (`open.er-api.com`, `frankfurter.app`, or `exchangerate-api.com`). **Never invents exchange rates** when offline; historical snapshots preserve original rates. Balances are kept strictly separated per currency ledger.
- **Deterministic Balance Engine & Debt Simplification**: Per-currency ledgers where `sum(net_balances) == 0` strictly. Exact pairwise offset pass + greedy min-cash-flow matching produces minimal transfers with step-by-step explanations and reconciliation proof.
- **Settlement Tracking**: Record pending or completed payments, mark complete/cancel, duplicate pending guards, idempotency keys, and immutable `SettlementRecord` audit history. *(Note: SLATE records payment status and does not execute real bank transfers.)*
- **SLATE AI (Google Gemini API)**: Direct backend-only Gemini integration grounded strictly in verified, authorized ledger calculations. Never exposes `GEMINI_API_KEY` to the frontend and handles unconfigured/rate-limit/error states gracefully.
- **External REST API & Developer API Keys**: Separate `X-API-Key` authentication (`sl_live_...`, HMAC-SHA256 hashed at rest, scopes `read`/`write`/`ai`, expiration, usage tracking, revocation) alongside interactive Swagger/OpenAPI docs at `/docs`.
- **Analytics & Notifications**: Interactive Recharts visualizations (monthly trend, category breakdown, group overview, member spending), CSV export, and in-app notifications center.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 6, Tailwind CSS 3, React Router 6, Lucide React, Recharts |
| Backend | Python, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic |
| Database | SQLite (local development) · PostgreSQL (production via `psycopg`) |
| AI | Google Gemini API via official `google-genai` SDK (`v1beta`, `gemini-3.5-flash-lite` default, backend-only) |
| FX Rates | `open.er-api.com` (default, free) · `frankfurter.app` · `exchangerate-api.com` |
| Auth | stdlib `scrypt` password hashing, `PyJWT` (HS256), HMAC-SHA256 API keys |
| Testing | `pytest` + FastAPI `TestClient` |
| Deployment | Vercel (frontend) · Render / Docker (backend + PostgreSQL) |

---

## Folder Structure

```text
SLATE/
├── backend/
│   ├── alembic/                 # Database migrations
│   │   ├── env.py
│   │   └── versions/0001_initial_schema.py
│   ├── app/
│   │   ├── config.py            # Environment settings
│   │   ├── database.py          # SQLAlchemy engine & sessions
│   │   ├── main.py              # FastAPI app, middleware, OpenAPI config
│   │   ├── core/                # Security (scrypt, JWT, API keys), deps, rate limiter
│   │   ├── models/entities.py   # Full relational schema (14 tables)
│   │   ├── schemas/api.py       # Pydantic request/response schemas
│   │   ├── services/            # money, splitting, balance_engine, currency, ai_service, activity
│   │   └── routers/             # auth, users, groups, expenses, balances, settlements, dashboard, currencies, api_keys, notifications, ai
│   ├── tests/                   # Unit & integration tests
│   ├── Dockerfile
│   ├── Procfile
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/          # Layout, BrandMark, Modals (Group/Expense/Settlement), Search
│   │   ├── context/             # AuthContext, ThemeContext, ToastContext
│   │   ├── lib/                 # api.js, format.js, constants.js, i18n.js
│   │   └── pages/               # Landing, Login, Register, Join, Dashboard, Groups, GroupDetail, Expenses, Settlements, Analytics, Assistant, ApiKeys, Notifications, Settings
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vercel.json
│   ├── vite.config.js
│   └── .env.example
├── render.yaml
├── .env.example
└── .gitignore
```

---

## Local Setup & Running

### 1. Environment Configuration

Copy the example environment files:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend/.env` and set:
- `SECRET_KEY`: A strong random string (min 32 characters).
- `GEMINI_API_KEY`: Your Google Gemini API key from Google AI Studio *(backend-only; supports both standard `AIza...` and new `AQ.` auth keys via official `google-genai` SDK using `v1beta`)*
- `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite` *(configurable)*
- `EXCHANGE_RATE_PROVIDER`: `open_er_api` (default, no key required), `frankfurter`, or `exchangerate_api` (requires `EXCHANGE_RATE_API_KEY`).

### 2. Backend Setup (FastAPI)

```powershell
cd backend
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

- API base URL: `http://localhost:8000`
- Interactive Swagger docs: `http://localhost:8000/docs`
- OpenAPI schema: `http://localhost:8000/openapi.json`
- Health check: `http://localhost:8000/api/health`

### 3. Frontend Setup (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

- Web app URL: `http://localhost:5173`

---

## Running Automated Tests

From the project root (`E:\SLATE`):

```powershell
python -m pytest backend/tests -v
```

Tests verify (**59 passing tests** across `test_financial_engine.py`, `test_api_integration.py`, `test_edge_cases.py`, `test_google_auth_and_export.py`, `test_usernames.py`, `test_upi_and_receipt_scanner.py`, `test_budget_recurring_magic_add.py`, `test_teacher_review_features.py`, `test_email_service.py`, `test_ai_settlement.py`, and `test_bugfixes_regression.py`):
- Exact minor-unit precision (`USD`, `JPY`, `KWD`, `0.10 + 0.20 == 0.30`) and odd rounding (`$1/7`, `$0.01/3`, `JPY 1000/3`, `KWD 1.000/3`).
- All 5 splitting methods (equal rounding, percentage 100% validation, exact matching, proportional shares, custom labels) and `/api/expenses/preview-split`.
- Balance ledger zero-sum invariant & debt simplification (including the cyclic `A->B $30, B->C $20, C->A $10` scenario).
- Registration, login, profile updates, password change session rotation, and logout invalidation.
- Group isolation (outsiders receive `403`), expense edit/delete permissions, member removal guards, invitation link creation & revocation, and global search isolation.
- Settlement lifecycle, duplicate pending guards, and audit logs.
- Multi-currency separation & FX API outage fallback (never invents exchange rates).
- External API key authentication, scopes, secret masking, revocation, and sliding-window rate limiting.
- SLATE AI privacy isolation (never leaks other users' groups), mocked Gemini response flow, and graceful `503` handling when unconfigured.
- Expired API key status handling, AI currency minor-unit precision & bool ID rejection, incompatible split-method change guards, dashboard recurring bill materialization, expired invitation signup notification skipping, and rate-limiter idle bucket pruning.
- Relative SQLite URL normalization ensuring a single authoritative DB under `backend/data/slate.db`.

---

## External REST API & API Keys

External applications authenticate using the `X-API-Key` header (never mix with user JWTs):

```bash
curl -X GET "http://localhost:8000/api/groups" \
  -H "X-API-Key: sl_live_YOUR_GENERATED_KEY"
```

```bash
curl -X POST "http://localhost:8000/api/expenses" \
  -H "X-API-Key: sl_live_YOUR_GENERATED_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "group_id": 1,
    "title": "Team Dinner",
    "category": "Restaurants",
    "amount": "120.00",
    "currency": "USD",
    "paid_by_id": 1,
    "split_method": "equal",
    "allocations": [{"user_id": 1}, {"user_id": 2}]
  }'
```

Key endpoints:
- `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` · `POST /api/auth/change-password`
- `GET /api/users/me` · `PUT /api/users/me` · `POST /api/users/me/avatar`
- `GET /api/groups` · `POST /api/groups` · `GET/PUT/DELETE /api/groups/{group_id}`
- `POST /api/groups/{group_id}/members` · `POST /api/groups/{group_id}/invitations`
- `GET /api/expenses` · `POST /api/expenses` · `GET/PUT/DELETE /api/expenses/{expense_id}` · `POST /api/expenses/preview-split`
- `GET /api/groups/{group_id}/balances`
- `GET /api/groups/{group_id}/settlements` · `POST /api/groups/{group_id}/settlements` · `POST /api/settlements/{id}/complete` · `POST /api/settlements/{id}/cancel`
- `GET /api/currencies` · `GET /api/currencies/rates` · `GET /api/currencies/convert`
- `POST /api/ai/assistant` · `GET /api/ai/status`
- `GET/POST /api/api-keys` · `DELETE /api/api-keys/{key_id}`
- `GET /api/notifications` · `GET /api/dashboard/summary` · `GET /api/search`

---

## Core Algorithms & Database Relationships

### Financial Arithmetic
Every monetary amount is persisted as a `BigInteger` (`amount_minor`, `share_minor`) paired with its ISO 4217 currency code and `minor_units` (`0`, `2`, or `3`). Weighted splits (`percentage`, `shares`) use exact `Decimal` math with largest-remainder distribution so `sum(share_minor) == amount_minor` always holds.

### Debt Simplification
Within each independent currency ledger:
1. Net balance per member = `total_paid - total_share + completed_settlements_paid - completed_settlements_received`.
2. Assert `sum(net_balances) == 0`.
3. **Pass 1**: Match exact opposite pairs (`debtor == -creditor`) to eliminate two balances with one payment.
4. **Pass 2**: Greedily match the largest debtor to the largest creditor until all balances reach zero.
5. Re-verify reconciliation proof mathematically before returning transfers and step-by-step explanations.

### Relational Entities
`users` ↔ `user_preferences` (1:1), `users` ↔ `api_keys` (1:N), `users` ↔ `group_members` ↔ `groups` (M:N), `groups` → `invitations`, `groups` → `expenses` → (`expense_participants`, `expense_allocations`), `groups` → `settlements` → `settlement_records`, `groups` → `activity_logs`, `users` → `notifications`, `exchange_rate_cache`.

---

## Live Deployment

- **Frontend (Vercel):** `https://slate-split.vercel.app`
- **Backend API (Render):** `https://slate-bha8.onrender.com`
- **Interactive Swagger Docs:** `https://slate-bha8.onrender.com/docs`
- **Health Check:** `https://slate-bha8.onrender.com/api/health`

## Deployment Guide

### Frontend (Vercel)
1. Import this repository into Vercel with Root Directory set to `frontend`.
2. Set environment variable: `VITE_API_BASE_URL=https://your-backend-url.onrender.com`.
3. Build command: `npm run build` · Output directory: `dist` (`vercel.json` handles SPA routing).

### Backend + PostgreSQL (Render)
1. Use the included `render.yaml` Blueprint (or deploy `backend/Dockerfile` to any container host).
2. Configure environment variables: `SECRET_KEY`, `DATABASE_URL` (PostgreSQL), `CORS_ORIGINS` (your Vercel URL), `FRONTEND_URL` (your Vercel URL), `GEMINI_API_KEY`, and optionally `EXCHANGE_RATE_API_KEY`.
3. Startup command runs `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
4. Verify `/api/health` returns `{"status": "ok"}`.

---

## Academic Project Documentation (`BTIN135` — CIA-2/3)

| Field | Details |
| --- | --- |
| **University** | S-VYASA Deemed to be University · School of Engineering &amp; Technology (CSE - AIML) |
| **Subject** | Introduction to Generative AI Applications (`BTIN135`) — CIA-2/3 |
| **Name** | Shaurya Jha |
| **USN** | `2102608246` |
| **Topic** | Group Expense Splitting and Settlement Management Assistant |

- **One-Page Report (PDF):** [SLATE_CIA_Report.pdf](SLATE_CIA_Report.pdf)
- **Database & Google Sign-In Setup:** [docs/DATABASE_AND_GOOGLE_LOGIN.md](docs/DATABASE_AND_GOOGLE_LOGIN.md) *(includes read-only Supabase views in [backend/docs/supabase_views.sql](backend/docs/supabase_views.sql))*

---

*Built as SLATE — Split Fair. Settle Smart. Anywhere.*
