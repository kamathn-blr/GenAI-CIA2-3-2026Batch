# Phase 5 — Gemini policy analysis

## Configure locally

Open the existing .env file privately in VS Code. Set GEMINI_API_KEY to
your Google AI Studio key and GEMINI_MODEL to a model ID available to your
account that supports structured output. Obtain a key at
https://aistudio.google.com/apikey and check model availability at
https://ai.google.dev/gemini-api/docs/models. Never paste keys into chat,
commit .env, or put keys in browser code. Restart Flask after editing.
An optional `GEMINI_FALLBACK_MODEL` may name a second supported model. The
service uses it only after bounded retries for temporary primary-model
failures; it makes one fallback attempt. Leave it unset to keep the configured
primary as the only model.

## Run

Activate the project environment in PowerShell and start the workspace.

    .\.venv\Scripts\Activate.ps1
    python -m pip install -r requirements.txt
    python frontend_app.py

Open http://127.0.0.1:5000/workspace/upload. Select a searchable PDF and
click Analyze with Gemini. This sends extracted policy text to Google.
Use a sample without personal information. Review the returned excerpts
and page references against the original policy.

## API

POST /api/analyze accepts a multipart form with one PDF in field file.
The response has success, message and data. data contains filename and
analysis. Each analysis field contains a list of text and page pairs.
Missing fields contain the standard missing-information message and a null
page. Errors use success=false and message. Relevant status codes include
400, 413, 422, 429, 502 and 503.

The service uses the official google-genai SDK with a structured schema.
It splits long documents into page-numbered chunks of up to 40,000
characters and rejects inputs above 240,000 characters. Excerpts must
match text on their cited page after whitespace normalization. Matching
text does not guarantee the model selected the correct category or every
relevant clause. Instructions in documents are treated as untrusted data.
No document or analysis is persisted by the application.

## Tests

    python -m pytest -q
    node --test tests/frontend_interactions.cjs

Tests mock the SDK and do not contact Google. Live access depends on your
key, model availability, quota and network. The endpoint is for local
development and has no external API authentication yet.
