# Phase 9, Task 1 — Private local pilot requirements

## Status and decision

**Recommendation:** keep the Phase 9 pilot private and local to one trusted workstation. The pilot is for functional evaluation with synthetic or carefully redacted policy documents, not for public access or routine handling of real policyholder data.

This document defines the pilot boundary and requirements. It does not implement them or authorize Task 2.

## Deployment scope

### In scope

- One operator runs Policy Atlas on a workstation they control.
- The Flask application binds only to loopback (`127.0.0.1`) and is reached from that same machine. It is not reachable from a LAN, public network, tunnel, or shared host.
- The operator can upload a searchable PDF, extract text, request Gemini analysis, compare two policies, ask questions about a temporary analysis, review activity, delete temporary records, and download reports.
- Gemini use is optional and requires server-side credentials. When enabled, extracted policy text and questions are sent to Google for processing.
- The external API remains disabled unless a specific local integration evaluation requires it. If enabled, it is available only on loopback and uses a locally configured `APP_API_KEY` that is not placed in browser code or URLs.
- Existing application limits remain part of the pilot boundary: up to 10 MiB per PDF, 300 pages, 2 million extracted characters, 240,000 characters for AI processing, 2 MiB per temporary record, and a 30-minute record lifetime.

### Out of scope

- Public, organizational, classroom, or multi-user hosting; LAN access; reverse proxies; public tunnels; and cloud deployment.
- Production availability, multi-worker operation, shared persistence, OCR, user accounts, and organizational access control.
- Use as a source of insurance, legal, or financial advice, or as a substitute for reading the original policy and consulting a qualified professional.
- Handling payment details, identity documents, medical records, or unredacted policyholder data during pilot evaluation.

## Privacy requirements

1. **Data minimization:** use synthetic policies or redact names, addresses, contact information, policy/member identifiers, signatures, payment details, and claim-specific personal information before upload. Do not upload documents unless the operator is authorized to use them for this evaluation.
2. **Provider disclosure:** before Gemini is enabled, tell the operator that extracted policy text and submitted questions are sent to Google. The operator must be able to run extraction and the local UI without enabling Gemini. The pilot must not imply that uploads stay entirely on the workstation when Gemini is used.
3. **No unnecessary collection:** do not add analytics, advertising, third-party scripts, or telemetry containing document content. Avoid collecting account identity because the pilot has one local operator.
4. **No sensitive diagnostic content:** application and server logs must not include uploaded text, AI prompts, generated answers, report contents, credentials, or session/record identifiers. Operational diagnostics should be limited to event type, status, duration, and non-sensitive error categories.
5. **Browser and response privacy:** policy API responses and PDF reports must remain non-cacheable/private. Do not put policy content or credentials in URLs, referrers, browser history, or frontend logs.
6. **Operator control:** provide a clear way to delete temporary analysis/comparison records and explain when automatic expiry or process shutdown removes them.

## Retention and deletion rules

| Data | Pilot rule |
| --- | --- |
| Original uploaded PDF | Process from the request stream; do not intentionally write it to disk. |
| Extracted page text and analysis records | Keep only in process memory for at most 30 minutes, subject to the current 500-record capacity eviction. Remove on explicit user deletion. |
| Process restart or shutdown | Discard all in-memory records. Do not claim records survive a restart. |
| Generated report | Generate in memory and return as a download; do not keep a server-side report copy. The operator is responsible for any downloaded copy and must delete it when no longer needed. |
| Browser state | Keep only the current UI state and the existing non-sensitive preference. Do not persist policy content or records in local storage. |
| Logs and crash diagnostics | Retain no policy text, question/answer text, document-derived excerpts, credentials, or record IDs. Retention duration for operational logs must be set by the local operator and logs should be deleted when no longer needed for pilot support. |
| Gemini provider processing | Governed by the provider account and applicable provider terms/settings, not by Policy Atlas's 30-minute in-memory expiry. Confirm those settings before submitting any non-synthetic document. |

The 30-minute limit currently applies to temporary records in the running process. It does not control provider-side processing, operating-system temporary files, browser downloads, backups, or copies made outside the application.

## Security requirements

### Network and configuration

- Bind to `127.0.0.1`; do not use `0.0.0.0` or expose the development server to a network.
- Keep `.env` private and untracked. Store Gemini and external API credentials only in local server configuration; never commit, print, or paste them into the UI, URLs, or logs.
- Keep the external API disabled unless needed. If used, require a high-entropy local key and send it only in the supported request header.
- Keep debug mode off for any pilot run involving documents. Use only the documented local configuration.

### Request, browser, and data protections

- Preserve PDF size/page/text bounds, structured AI output validation, source-page excerpt checks, generic error responses, and report input validation.
- Preserve same-origin checks for browser mutations, security response headers, and private no-store headers for APIs and report downloads.
- Preserve session ownership checks for records, Ask AI, history, deletion, and reports. Record IDs are not authorization credentials.
- Keep AI request limits enabled and document that they are process-local and reset on restart. They are suitable only for the single-process local pilot.
- Treat PDF text, filenames, and user questions as untrusted input. Continue rendering document-derived values as text and escaping report content.
- Do not enable proxy trust or change host handling in a way that permits spoofed client addresses or expands network exposure.

### Known pilot limitations to disclose

- Browser routes do not have user login. The pilot relies on local workstation access and browser-session ownership, so workstation/browser access must remain trusted.
- The session signing key is process-local and changes at restart; sessions and in-memory records are temporary.
- Rate limits and record storage are process-local; multiple workers or instances are unsupported.
- Origin checks defend browser requests but do not authenticate arbitrary non-browser callers.
- Prompt-injection resistance is incomplete. Verified excerpts show that text occurs on a cited page; they do not prove the model selected the right category, found every clause, or interpreted the policy correctly.
- PDF parsing now runs in a bounded child process for the local pilot. Windows memory enforcement depends on Job Object assignment; if unavailable, parsing fails closed. The parent and OS multipart temporary-file handling remain outside the per-parser memory limit.

## Pilot acceptance checklist

Task 1 is complete when the pilot owner accepts these decisions:

- [ ] The pilot is limited to one trusted workstation and loopback access.
- [ ] Pilot documents are synthetic or redacted; no unapproved personal data is submitted.
- [ ] Gemini transmission to Google is understood and optional.
- [ ] The retention table and its limits are acceptable, including provider-side processing outside the app's control.
- [ ] The listed security limitations are accepted for private evaluation only.
- [ ] The operator knows how to stop the service, delete records, and remove local downloads and logs.

Task 2 must not begin until the user reviews and approves this scope and requirement set.
