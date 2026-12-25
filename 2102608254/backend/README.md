# Backend setup (Windows PowerShell)

This backend is a local development API for authenticated Supabase users. Protected document and policy-analysis routes verify the Supabase access token and use that user's token for owner-scoped database and private Storage operations. Keep the server bound to localhost during development.

From the project folder, create and use a virtual environment without changing PowerShell's execution policy. This machine's verified Python interpreter is `C:\ProgramData\miniconda3\python.exe`:

```powershell
Set-Location .\backend
& 'C:\ProgramData\miniconda3\python.exe' -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

If Python is installed at a different location on another machine, replace the interpreter path in the `venv` command. `.env` is local and ignored by Git. Set the Supabase project URL and publishable key in `backend/.env`. Set `GEMINI_API_KEY` there using a key from Google AI Studio; the key is only read by Flask and must never be added to frontend environment files. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. `MAX_DOCUMENT_SIZE_BYTES` defaults to 4 MiB for serverless compatibility. `DOCUMENT_STORAGE_PATH` is used only by local document tests/development and must never point under `frontend/public`.

Run the development server:

```powershell
.\.venv\Scripts\python.exe run.py
```

The API listens at `http://127.0.0.1:5000`. The health endpoint is `GET http://127.0.0.1:5000/api/health`. PDF documents and extracted page text are stored under the configured private storage directory. API responses contain metadata and extraction status, not extracted text.

Text extraction uses pypdf. Documents with no selectable text are marked `needs_ocr`; OCR is not implemented. Password-protected PDFs are marked `encrypted`. The upload endpoint accepts a multipart field named `file`.

## External API

The external API is configured with `EXTERNAL_API_KEY` in `backend/.env`. Set a randomly generated key of at least 32 characters. All external endpoints require that key in the `X-API-Key` header; the key is never returned or logged. If it is unset or too short, these routes return a safe 503 configuration error.

- `GET /external-api/health` returns the authenticated service health status.
- `POST /external-api/pdf/extract` accepts a multipart `file` PDF and returns extracted page text without storing the file.
- `POST /external-api/analyze` accepts JSON with a `pages` array containing `{ "page_number": 1, "text": "..." }` entries, such as the extraction response, and returns an analysis.
- `POST /external-api/compare` accepts JSON with `policy_a` and `policy_b`, each containing a `name` and complete `analysis` object returned by `/analyze`; it returns the existing comparison response shape.

All successful endpoints use the standard `{ "success": true, "data": ... }` response format. Invalid keys return 401; request validation and provider failures return safe JSON error objects.

Policy analysis is available at `POST /api/documents/<document_id>/analysis`; the authenticated user's extracted page text is sent to Gemini and the structured result is stored in `public.policy_analyses`. `GET /api/documents/<document_id>/analysis` returns that user's latest saved analysis. Apply the new migration before using analysis in the hosted project. Gemini API errors and missing text are returned as safe JSON errors without logging document text or provider response bodies.

Run the automated tests:

```powershell
.\.venv\Scripts\python.exe -m pytest
```

Debug mode is off by default. To enable Flask's development debug mode for a local session, set `$env:FLASK_DEBUG = "true"` before starting `run.py`. Do not enable debug mode in production.

## Vercel deployment

Use the project-root `vercel.json` and `api/index.py` for deployment. The React app is built from `frontend`, `/api/*` and `/external-api/*` are routed to the Flask serverless function, and PDF data remains in Supabase private Storage. Full environment variable names and manual deployment steps are listed in `../DEPLOYMENT.md`.
