# System Architecture

## 1. Style
WattWise is a modular monolith implemented as a Next.js application. This keeps deployment and operations simple while maintaining clear domain boundaries.

## 2. Context diagram
```mermaid
flowchart TD
  U[User Browser] --> W[Next.js WattWise App]
  X[External API Client] --> A[Versioned REST API]
  W --> A
  A --> AU[Auth and Authorization]
  AU --> DB[(Supabase PostgreSQL)]
  A --> ST[Private Supabase Storage]
  A --> AN[Analytics and Anomaly Engine]
  A --> FO[Forecast Engine]
  A --> TA[Tariff Calculator]
  A --> AS[AI Provider Interface]
  AS --> G[Groq API]
  A --> RP[PDF Report Service]
```

## 3. Layers
- **Presentation:** pages, layouts, forms, charts, assistant, voice controls. No trusted business calculations.
- **API/application:** auth, validation, orchestration, response mapping, API-key verification, rate limiting.
- **Domain:** bills, extraction, analytics, anomaly detection, forecasting, tariffs, assistant, notifications, reports.
- **Infrastructure:** Supabase, Groq adapter, PDF parser, browser speech APIs, Vercel.

## 4. Bill creation flow
```mermaid
sequenceDiagram
  participant User
  participant UI
  participant API
  participant DB
  participant Engine
  User->>UI: Submit bill
  UI->>API: POST /api/v1/bills
  API->>API: Authenticate and validate
  API->>DB: Insert user-owned verified bill
  DB-->>API: Saved bill
  API->>Engine: Recalculate affected metrics
  Engine-->>API: Summary and anomaly results
  API-->>UI: Created bill and status
  UI-->>User: Confirmation
```

## 5. Hybrid extraction flow
```mermaid
flowchart TD
  U[PDF or image upload] --> V[Validate type, size, ownership]
  V --> S[Private storage]
  S --> P[Deterministic parser]
  P --> Q{Fields valid and sufficiently complete?}
  Q -- Yes --> N[Normalize and validate]
  Q -- No --> AI[AI extraction adapter]
  AI --> N
  N --> R[User review screen]
  R --> C{User confirms?}
  C -- Yes --> B[Save verified bill]
  C -- No --> E[Edit, retry, or discard]
```
The AI adapter must verify the selected model's current modality support. Never imply image/PDF understanding when the selected model cannot accept that input.

## 6. Anomaly flow
```mermaid
flowchart TD
  B[Verified bill saved/edited/deleted] --> H[Load comparable verified history]
  H --> D[Normalize by billing-period days]
  D --> E[Run deterministic versioned rules]
  E --> Q{Threshold met?}
  Q -- No --> U[Refresh analytics]
  Q -- Yes --> P[Persist anomaly evidence]
  P --> N[Create deduplicated notification]
  N --> UI[Show alert]
  UI --> X[Optional AI explanation]
```
The deterministic engine decides whether a finding exists. AI only explains it.

## 7. Voice assistant flow
```mermaid
sequenceDiagram
  participant User
  participant Browser
  participant API
  participant Context
  participant Groq
  User->>Browser: Press mic and speak
  Browser->>Browser: Speech recognition
  Browser-->>User: Editable transcript
  User->>API: Submit question
  API->>Context: Fetch minimum authorized context
  Context-->>API: Relevant verified facts
  API->>Groq: Prompt plus context
  Groq-->>API: Text answer
  API-->>Browser: Answer
  Browser->>Browser: Optional speech synthesis
  Browser-->>User: Spoken response
```

## 8. AI provider boundary
```mermaid
flowchart LR
  S[Assistant Service] --> I[Provider Interface]
  I --> G[Groq Adapter]
  I --> F[Future Provider Adapter]
  G --> API[Groq API]
```
Domain code imports only the provider interface, not Groq SDK types. Model names, prompts, timeouts, and capabilities belong in the adapter/configuration.

## 9. Data ownership and storage
Supabase PostgreSQL is the system of record. User-owned tables include `user_id` and RLS policies. Child-table access must enforce ownership through secure parent relationships. Bill files belong in a private bucket using generated paths such as `{user_id}/bills/{random_id}.{ext}`. Verify ownership before issuing short-lived signed URLs.

## 10. External API key flow
1. Client sends `Authorization: Bearer <key>`.
2. Server extracts the key without logging it.
3. Server computes secure hash/HMAC with server-side pepper.
4. Server checks active key, expiry, revocation, scopes, and rate limit.
5. The key's user identity is attached to request context.
6. Normal resource ownership checks run.
7. Only permitted data is returned.

API keys do not create browser sessions. Key creation/revocation uses the authenticated app session.

## 11. Failure handling
- Groq outage: preserve user question and offer retry.
- Extraction failure: permit manual bill entry.
- Unsupported speech APIs: keep text assistant.
- Insufficient history: explain why forecast/anomaly confidence is limited.
- Report failure: show safe error and retry.
- Database failure: never show fake success.
- Rate limit: return 429 and retry guidance where appropriate.

## 12. Deployment
```text
Browser
  |
  v
Vercel: Next.js application
  |---------- Groq API (server-side)
  |---------- Supabase Storage
  `---------- Supabase Auth + PostgreSQL
```
Introduce a background worker/queue only if actual processing requirements exceed the bounded synchronous approach and a suitable managed service is selected.
