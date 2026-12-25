# Phase 8 — Security and regression review

The local application adds same-origin checks for browser API mutations,
security response headers, private no-store API responses and bounded
per-IP/per-endpoint AI request limits. External routes still require
APP_API_KEY. Gemini failure logs retain status and exception type without
provider message text. PDF size, page and text limits remain in place.

## Verification

    python -m pytest -q
    node --test tests/frontend_interactions.cjs
    node --check frontend_assets/workspace.js

Tests cover cross-origin rejection, security headers, rate windows,
authentication, session isolation, invalid PDFs, mocked Gemini failures,
reports and existing frontend interactions. Tests do not require live AI.

## Deployment considerations

The default configuration is for local HTTP development. Set
POLICY_ATLAS_HTTPS=1 behind properly configured HTTPS to enable secure
session cookies and HSTS on HTTPS requests. Configure trusted hosts and
proxy handling at the hosting boundary. Do not expose the development
server publicly.

Rate limits, concurrency gates, login-attempt limits and temporary records
are process-local and reset on restart. Multiple workers require shared
storage and rate limiting. Browser routes use the private local operator
login; public deployment still requires a user identity and authorization
model suitable for its audience. Origin checks are a browser
defense and do not authenticate non-browser callers. Use a production
WSGI server, HTTPS, restricted access and monitoring for deployment.
PDF parsing runs in a bounded child process for the private local pilot.
Untrusted public uploads would still require a separate deployment review.
OCR and complete prompt-injection prevention are not guaranteed.
