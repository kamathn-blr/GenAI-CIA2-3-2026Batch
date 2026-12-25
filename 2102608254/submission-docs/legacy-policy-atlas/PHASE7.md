# Phase 7 — External REST API

## Setup

Run the workspace with frontend_app.py or Flask's app frontend_app.
Configure a separate random APP_API_KEY in the server's private .env.
Generate one locally with Python's secrets.token_urlsafe(32), and keep it
out of source control, browser code, URLs and logs. Gemini endpoints also
require GEMINI_API_KEY and GEMINI_MODEL. Restart Flask after changes.

The external API base URL for the private local pilot is
http://127.0.0.1:5000/external-api. Requests are restricted to loopback and
must send X-API-Key with every request.
Authorization: Bearer is also supported for existing clients. If both
headers are supplied they must contain the same key. The browser's
session-owned /api routes remain separate. External requests are stateless.

## Endpoints

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | /health | None | JSON service status |
| POST | /pdf/extract | multipart file, one PDF | JSON numbered pages and metadata |
| POST | /analyze | multipart file, one PDF | JSON filename and structured analysis |
| POST | /compare | multipart file repeated twice | JSON analyses and comparison rows |
| POST | /ask | multipart file and question | JSON answer and page evidence |
| POST | /explain | JSON object with term | JSON explanation and illustrative example |
| POST | /report | multipart file once or twice | PDF attachment |

The file limit is 10 MiB per PDF. Question length is 3–500 characters.
Term length is 2–100 characters. PDF extraction and AI processing limits
also apply. Report generation analyses the uploaded PDF(s) again and may
consume Gemini quota. Analysis and question requests send extracted text
to Google. Use anonymized sample files.

JSON responses have success, message and, on success, data. Errors contain
success=false and message. Relevant statuses include 200, 400 invalid input,
401 missing or invalid key, 413 oversized upload, 422 unreadable document,
429 quota exceeded, 502 invalid AI output and 503 unavailable configuration
or service. The external key cannot access browser-owned records.

## Python

Install requests if needed with python -m pip install requests.
Set APP_API_KEY securely in the client environment. Optionally set
POLICY_ATLAS_URL to the server origin. Run

    python examples/call_api.py path\to\sample.pdf

The example sends a PDF to the configured server. Use only documents
authorized for that destination.

## Postman

Import postman/Policy-Atlas.postman_collection.json. Set base_url to the
server origin and api_key as a secret environment variable locally.
For file requests select your sample PDF in the Body form-data file field.
For comparison select two file fields named file. The collection includes
health, extraction, analysis, comparison, ask, explain and report requests.
Do not export environment secrets.

## Verification

Run python -m pytest -q and node --test tests/frontend_interactions.cjs.
Automated external API tests mock Gemini. Live calls require configured
credentials and may consume quota. Use HTTPS and a production server
before exposing the API beyond local development.
