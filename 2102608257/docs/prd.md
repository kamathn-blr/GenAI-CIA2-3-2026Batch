# Product Requirements Document (PRD)

## 1. Product summary
**Product:** WattWise  
**Topic:** Electricity Bill Analysis and Consumption Anomaly Detection Assistant.

WattWise helps consumers understand electricity usage and bills over time. It combines verified bill records, explainable statistical analytics, forecasting, configurable tariff calculations, and a Groq-powered assistant.

## 2. Problem
Electricity bills are difficult to compare over time. Users may overlook unusual consumption increases, misunderstand cost changes, or lack a simple way to estimate future usage and expenses.

## 3. Goals
1. Make bill entry and organization straightforward.
2. Extract bill details while preserving user verification.
3. Explain historical consumption and expense trends.
4. Detect unusual consumption with evidence.
5. Forecast future consumption when data is adequate.
6. Estimate costs from user-defined tariff rules.
7. Answer questions using only authorized user context.
8. Support text and voice interaction.
9. Offer reports and a secure external API.

## 4. Non-goals for Version 1
- Smart-meter or IoT integration.
- Automatic utility-account login or bill retrieval.
- Appliance-level measurement without appliance sensors.
- Electricity payment processing.
- Guaranteed identification of a physical fault.
- Native iOS/Android applications.
- Enterprise multi-tenant energy management.

## 5. Users
- **Primary:** household consumer tracking electricity usage and expenses.
- **Secondary:** developer or technically capable user accessing permitted data through the API.

## 6. Product principles
Trustworthy calculations, user verification, explainability, privacy by default, honest uncertainty, and simple everyday workflows.

## 7. Functional requirements

### FR-01 Authentication and profile
Users can sign up, sign in, sign out, recover access, and manage permitted profile preferences. All private records must be isolated by authenticated user.
**Acceptance:** unauthenticated access is blocked; cross-user reads/writes fail at API and database layers.

### FR-02 Bill management
Users can manually create, view, edit, and delete bills. A bill stores provider name, billing-period dates, kWh, amount, currency, optional meter readings, due date, and source.
**Acceptance:** validate non-negative values and date order; updates refresh affected analytics; possible duplicates generate a warning rather than silent deletion.

### FR-03 Upload and hybrid extraction
Accept configured PDF, JPEG, and PNG uploads subject to size limits. Attempt deterministic PDF text/document parsing first. Use an AI extraction adapter when fields are incomplete or uncertain. Validate structured output and show a review form. Only user-confirmed values become verified bills.
**Acceptance:** unsupported/oversized files are rejected; failed extraction falls back to manual entry; every field is editable; uncertainty is visible.

### FR-04 Dashboard and analytics
Show recent consumption and expense summaries, daily average where dates allow, period comparisons, and charts over time. Support common and custom date ranges.
**Acceptance:** figures reconcile with verified bills; units and currency are labelled; empty/partial data states are clear.

### FR-05 Anomaly detection
Use deterministic, versioned statistical rules such as period-over-period change, historical mean/median deviation, and standard deviation when enough observations exist. Normalize by billing-period duration when appropriate. Persist metric, observed value, baseline, deviation, severity, rule/version, and evidence.
**Acceptance:** results are reproducible; insufficient history is stated; users can inspect why an alert was generated; an anomaly is not presented as proof of an appliance fault.

### FR-06 AI assistant
Authenticated users can ask text questions about bills, comparisons, anomalies, forecasts, and general energy-saving practices. Groq is the initial provider, accessed through an abstraction. Provide only minimum relevant authorized context. Treat output as untrusted.
**Acceptance:** answers match stored facts; missing information is acknowledged; provider errors are recoverable; secrets remain server-side.

### FR-07 Voice
Support microphone-based speech-to-text and text-to-speech playback where browser APIs are available. Show editable transcript, listening/processing/playback states, and stop controls. Text chat remains available if unsupported or permission is denied.
**Acceptance:** microphone permission follows an explicit user action; no raw audio is stored by default; failures do not block text chat.

### FR-08 Forecasting
Forecast next-period or next-month consumption using deterministic, versioned methods. Show method, history window, data points, and uncertainty/limitations. Decline confident forecasts when history is insufficient.
**Acceptance:** forecasts are clearly estimates and reproducible from the same inputs/version.

### FR-09 Configurable tariffs
Users configure currency, fixed charges, progressive or flat slabs, per-unit rates, additional charges, and optional effective dates. Clearly distinguish estimated costs from actual billed amounts.
**Acceptance:** test slab boundaries and rounding; do not assume a universal or official tariff.

### FR-10 Recommendations
Offer general and data-informed energy-saving recommendations. Show savings estimates only when assumptions and supporting data are available. Do not imply appliance-level measurement.

### FR-11 Notifications
Create in-app alerts for qualifying anomalies or consumption changes. Support read/unread state and deduplication. Generation must be idempotent.

### FR-12 PDF reports
Allow reports for a selected period, including bill summaries, charts, anomalies, forecasts where available, and recommendations. Label estimates and AI commentary. Enforce ownership.

### FR-13 REST API
Initial endpoints:
- `POST/GET /api/v1/bills`
- `GET/PATCH/DELETE /api/v1/bills/{id}`
- `GET /api/v1/analytics`
- `GET /api/v1/anomalies`
- `GET /api/v1/forecast`
- `POST /api/v1/assistant/chat`
- `GET /api/v1/reports`
- API-key management endpoints.

All endpoints require validation, consistent errors, authorization, rate limiting, and OpenAPI documentation.

### FR-14 API key management
Users create and revoke keys. Show raw key only once; store a cryptographic hash/HMAC with server-side pepper. Support scopes, expiry, last-used metadata, and rate limits. Key management itself should require an authenticated app session.

## 8. Main journeys
1. **Onboarding:** register → empty dashboard → add/upload bill → review extracted fields → confirm → analytics appear.
2. **Anomaly:** add verified bill → recalculate → persist anomaly evidence → notify → inspect → optionally ask AI for explanation.
3. **Voice question:** press mic → speak → review transcript → submit → receive answer → optionally play aloud.
4. **Estimate:** choose tariff → inspect history sufficiency → forecast kWh → calculate estimated amount.
5. **External API:** create key → copy once → send Bearer token → validate key/scope/limit/ownership → return permitted data.

## 9. UX requirements
Responsive desktop/tablet/mobile layouts; consistent navigation; accessible labels and keyboard use; visible focus; charts with textual summaries; confirmation for destructive actions; loading, empty, success, and error states on all data-driven screens.

## 10. Success criteria
A user can register, add and verify a bill, see accurate analytics, inspect explainable anomalies, receive grounded AI assistance, use voice where supported, generate a report, and create/use/revoke an API key. Production build and critical tests pass.
