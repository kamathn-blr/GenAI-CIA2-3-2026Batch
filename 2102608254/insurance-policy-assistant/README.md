# Insurance Policy Assistant

Phase 2 provides a Flask home page and health endpoint.

## Windows setup

Open this folder in VS Code. In the PowerShell terminal run:

    py -m venv .venv
    .\.venv\Scripts\Activate.ps1
    python -m pip install -r requirements.txt
    Copy-Item .env.example .env
    python frontend_app.py

Copy the example only if .env does not already exist. Edit .env locally.
Visit http://127.0.0.1:5000/ and sign in with the operator password. The health
endpoint remains available at http://127.0.0.1:5000/api/health.
Press Ctrl+C to stop the server.

Before using the browser workspace, configure `POLICY_ATLAS_SECRET_KEY` and
`POLICY_ATLAS_OPERATOR_PASSWORD` in `.env`. Generate the signing key locally:

    python -c "import secrets; print(secrets.token_urlsafe(48))"

Choose a strong operator password and keep both values private. The login is
for one local operator; it is not an account system. Keep the app bound to
127.0.0.1. Sign out when finished. Login attempts are limited per process.

## Credentials

Create a Gemini API key in Google AI Studio at https://aistudio.google.com/apikey.
Place it in GEMINI_API_KEY in .env. Set GEMINI_MODEL to a model available
to your account when configuring the integration in Phase 5.
Optionally set GEMINI_FALLBACK_MODEL to another supported model. It is used
only after the primary model exhausts bounded retries for a temporary 503/504
or network timeout, and receives one fallback attempt. For example,
gemini-3.5-flash-lite supports structured output. Leave it empty to disable
fallback behavior.
Keep .env private. Never commit it or paste keys into chat.
`APP_API_KEY` configures server-to-server external API authentication.
Generate a separate random key locally using:
    
    python -c "import secrets; print(secrets.token_urlsafe(32))"

## External API

Server-to-server endpoints use `X-API-Key: <APP_API_KEY>`. Bearer
authentication is also supported. Set
`APP_API_KEY` in this project's local `.env` or the server's secret settings.
External API requests require this key and are restricted to loopback clients
for the private local pilot. Leave `APP_API_KEY` unset to disable those routes.
The local process also bounds AI request frequency, simultaneous AI requests,
and aggregate temporary-record payload size. See [Phase 9 Task 3](PHASE9_TASK3.md)
for defaults and the conditions that require shared storage and rate limiting.
PDF worker deadlines, memory/page/text caps and Windows limitations are in
[Phase 9 Task 4](PHASE9_TASK4.md).
The external API is separate from the browser API and requires the bearer key
on every endpoint:

- `GET /external-api/health`
- `POST /external-api/pdf/extract`
- `POST /external-api/analyze`
- `POST /external-api/compare`
- `POST /external-api/ask`
- `POST /external-api/explain`
- `POST /external-api/report`

See [Phase 7 API documentation](PHASE7.md) for request formats, Python
examples and the Postman collection.

External extraction, analysis and comparison requests are stateless and do not
create browser-owned policy records. Policy record, Ask AI and PDF report
routes remain browser-session-owned and are not exposed through the external
API. Never put `APP_API_KEY` in frontend code or send it in a URL.

## Verification

    python -m pip check
    python -m pytest -q

For the full workspace, start `python frontend_app.py`.
