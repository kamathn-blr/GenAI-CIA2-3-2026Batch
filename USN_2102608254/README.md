# InsureAI

React/Vite + FastAPI insurance policy intelligence application.

## Run locally

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

In another terminal:

```powershell
npm install
$env:VITE_API_BASE_URL = "http://localhost:8000"
npm run dev
```

Open `http://localhost:5173` and Swagger UI at `http://localhost:8000/docs`.

Never put Gemini keys, Supabase service-role keys, database passwords, or JWT secrets in frontend code or GitHub.

## QA checklist

- Registration/login and Supabase session handling.
- PDF MIME, signature, size, extraction, and OCR-required handling.
- Structured extraction with confidence, evidence, page references, and missing statuses.
- Gemini missing-key, timeout, 429, 5xx, malformed JSON, and retry behavior.
- RAG citations include document ID, page, chunk, and exact quote; unsupported questions return `Information not found in the uploaded policy.`
- Comparison handles missing/unclear fields and never creates an overall winner.
- Dashboard uses live backend data with loading, empty, error, responsive chart, tooltip, and policy-navigation states.
- Reports include branding, page numbers, wrapped tables, source pages, and disclaimer.
- Owner scoping, CORS, private storage, and no secrets in browser bundles.

```powershell
$env:PYTHONPATH = "backend"
py -m pytest backend/tests -q
npm run build
```
