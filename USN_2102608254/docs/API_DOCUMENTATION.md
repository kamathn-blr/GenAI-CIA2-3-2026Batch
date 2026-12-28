# InsureAI API

Base URL: `http://localhost:8000`

Protected endpoints require `Authorization: Bearer <Supabase access token>`.

Core routes include `/health`, policy upload, document intelligence extraction, RAG indexing/query, chatbot messages, comparisons, `/api/v1/dashboard/summary`, and `/api/v1/reports/policy` or `/api/v1/reports/comparison`.

The dashboard endpoint returns live user-owned metrics, chart arrays, recent activity, and policy IDs. Empty arrays are returned when no validated backend records exist.

Report endpoints return `application/pdf` attachments with validated data, evidence, source pages, page numbers, and an educational-use disclaimer.
