# InsureAI FastAPI backend

## Run locally

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Fill Supabase values in .env
uvicorn app.main:app --reload --port 8000
```

Swagger UI: http://localhost:8000/docs

## Test in Swagger

1. Run `GET /health` → **Try it out** → **Execute**. It should return `200`.
2. Click **Authorize** and enter `Bearer <SUPABASE_ACCESS_TOKEN>`. Use the access token returned by Supabase Auth; never use the service-role key.
3. For `POST /api/v1/policies/upload`, choose a real PDF under the configured size limit. It validates extension, MIME type, PDF signature, and selectable text, then uploads to the private Supabase Storage bucket and inserts metadata into `policies`.
4. Use the returned policy ID with `GET /api/v1/policies/{policy_id}/analysis`. It intentionally returns `501 AI_NOT_CONFIGURED` until Gemini and RAG are implemented.
5. For `POST /api/v1/comparisons`, send two to five policy IDs. Pydantic rejects invalid counts with `422`; the service returns an explicit `501` placeholder.
6. For `POST /api/v1/chat/messages`, send `{ "policy_id": "...", "question": "What is excluded?" }`. It returns `501` until retrieval and Gemini are connected.
7. For `POST /api/v1/reports`, send `{ "policy_id": "..." }` or `{ "comparison_id": "..." }`. Missing both returns `422`; generation remains `501` until analysis data exists.
8. For `POST /api/v1/document-intelligence/extract`, upload a selectable insurance PDF. The engine cleans text, preserves page numbers, detects sections, creates page-aware chunks, calls Gemini, and validates all 16 insurance fields with Pydantic. If the PDF is primarily scanned, it returns `status: "ocr_required"` with the affected page numbers and does not call Gemini.

## Document intelligence output

Every extracted field has this shape:

```json
{
  "value": "$1,200 per year",
  "source_page": 4,
  "supporting_text": "The annual premium payable is...",
  "confidence": 0.96,
  "status": "explicitly stated"
}
```

Allowed statuses are `explicitly stated`, `not found`, and `unclear`. Missing values are represented with `value: null`, no source page, no supporting text, zero confidence, and `status: "not found"`.

## Gemini API setup

1. Open [Google AI Studio](https://aistudio.google.com/).
2. Open the API keys page and choose **Create API key**. Google may create a project and key automatically for a new user.
3. Put the key only in `backend/.env`:

```dotenv
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.1-flash-lite
```

Never commit `.env`, expose the key in React, or use a `VITE_*` variable for it. The FastAPI process is the only component that reads the key. Verify the selected model and current free-tier quota in AI Studio’s Rate limits page; quotas are project-level and vary by model and account. The service uses bounded retries for transient 429/5xx errors and a 45-second timeout by default.

Available AI endpoints:

- `POST /api/v1/document-intelligence/extract`
- `POST /api/v1/ai/policy/summary`
- `POST /api/v1/ai/policy/explain`
- `POST /api/v1/ai/policies/compare`

RAG endpoints:

- `POST /api/v1/rag/index` — accepts a `document_id` and extracted page objects, splits them with LangChain, creates Gemini embeddings, and persists them in ChromaDB with `document_id`, `owner_id`, `page_number`, `section`, and `chunk_id` metadata.
- `POST /api/v1/rag/query?document_id=...&question=...` — retrieves only that user’s policy chunks and returns a grounded answer with citations.
- `POST /api/v1/chat/messages` — interactive chatbot endpoint backed by the same RAG service.

Example indexing body:

```json
{
  "document_id": "policy-123",
  "pages": [
    {"page_number": 4, "section": "Benefits", "text": "The sum insured is INR 10 lakh."}
  ]
}
```

Every chatbot citation contains the source `document_id`, `page_number`, `chunk_id`, and an exact quote from retrieved text. Invalid or unsupported model citations are discarded and converted to `Information not found in the uploaded policy.`

All policy-specific claims must be present in the supplied page-tagged chunks.

## Supabase setup

Create a private Storage bucket named `policies` and a `policies` table with at least `id`, `user_id`, `file_name`, `storage_path`, `status`, `page_count`, and `created_at`. Apply Row Level Security in Supabase. The service-role key is used only by the backend.

## Security

- Gemini and Supabase secrets live only in the backend `.env`.
- JWTs are verified with `SUPABASE_JWT_SECRET` and audience `authenticated`.
- CORS is restricted to `ALLOWED_ORIGINS`.
- Uploads are streamed in 1 MB chunks, size-limited, signature-checked, and stored under a generated user/policy path.
- AI routes do not return invented summaries, comparisons, chat answers, or reports.
- Gemini receives only page-tagged document evidence and is instructed to quote supporting text. Its JSON response is validated against the Pydantic `PolicyExtraction` schema before it is returned.

Run offline unit tests from the repository root with:

```powershell
$env:PYTHONPATH = "backend"
py -m pytest backend/tests -q
```

The test suite uses fake vector stores and fake Gemini responses for RAG safety checks; it does not consume API quota.
