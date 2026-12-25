# Policy Atlas

Policy Atlas is an insurance policy analysis and coverage comparison assistant. The React and Vite frontend talks to a Flask API. Supabase provides authentication, owner-scoped database records, and private PDF storage. Gemini requests are made by the backend; keep its API key out of frontend configuration.

## Features

- Supabase sign-in, registration, and password recovery
- Private PDF upload, text extraction, and per-user document history
- Gemini-backed policy analysis and document-based questions
- Side-by-side policy comparisons and downloadable PDF reports
- A separate API-key-protected `/external-api/*` API
- Vercel routing for the frontend and Flask serverless function

## Requirements

- Python 3.11 or newer
- Node.js 20.19 or newer and npm
- A Supabase project
- A Gemini API key for AI analysis and questions

## Configuration

Copy the example files; keep the real values only in local ignored environment files:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
Copy-Item .\frontend\.env.example .\frontend\.env.local
```

Set the following in `backend/.env`:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `GEMINI_API_KEY`

Optional backend settings include `SUPABASE_STORAGE_BUCKET`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS`, `MAX_DOCUMENT_SIZE_BYTES`, `CORS_ORIGINS`, and `EXTERNAL_API_KEY`.

Set these in `frontend/.env.local`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_API_BASE_URL=/api`

Use the Supabase publishable key, not a service-role key. Never commit `.env` files, passwords, API keys, access tokens, uploaded PDFs, or extracted policy data.

## Run locally on Windows

In PowerShell, start the backend:

```powershell
Set-Location .\backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

The backend listens at `http://127.0.0.1:5000`. Keep that terminal open.

In a second PowerShell terminal, start the frontend:

```powershell
Set-Location .\frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The frontend development proxy sends `/api/*` and `/external-api/*` requests to Flask.

The Supabase migrations are under `supabase/migrations/`. Review and apply them to the intended Supabase project before using the hosted database features; the app does not apply migrations automatically.

## Tests and checks

From the project folder:

```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -m pytest -q
Set-Location ..\frontend
npm test
npm run lint
npm run build
```

## Vercel

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the Vercel setup and environment variable names. No deployment is performed by these instructions.

Historical Policy Atlas phase notes and the prior API collection are preserved under `submission-docs/legacy-policy-atlas/`; they are not used by the current application.
