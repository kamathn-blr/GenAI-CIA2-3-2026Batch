# Phase 9, Task 3 — Single-process operational controls

## Scope

This task keeps Policy Atlas within the approved private, single-workstation pilot. It adds bounded process-local controls without adding a storage or rate-limiting dependency. These settings are safeguards for one process; they do not make a multi-worker deployment safe.

## Controls

- AI endpoints allow 12 requests per authenticated browser session or external API key, per endpoint, every 300 seconds by default. Set `POLICY_ATLAS_AI_REQUEST_LIMIT` and `POLICY_ATLAS_AI_RATE_WINDOW_SECONDS` before startup to change these values. Inputs are bounded to 1–1,000 requests and 1–86,400 seconds. Invalid values use the defaults.
- At most two AI HTTP requests can be active in one process by default. Set `POLICY_ATLAS_AI_MAX_CONCURRENT` at startup to a value from 1–32. A busy process returns 503 with `Retry-After: 5`.
- Requests over the rate limit return 429 with `Retry-After` for the configured window. External API credentials are hashed before use as in-memory limiter keys; raw keys are not retained in limiter entries.
- Temporary policy records remain limited to 2 MiB each, 500 records, and 30 minutes. A new 64 MiB aggregate serialized-payload ceiling evicts the oldest records when needed. Expiry, deletion, and eviction release their accounted payload size.
- Existing request and parsing limits remain: 21 MiB total Flask request, 10 MiB per PDF, 300 pages, 2 million extracted characters, and 240,000 characters passed to AI analysis.

The 64 MiB ceiling counts serialized payload bytes, not Python object overhead, in-flight request bodies, or parser working memory. The PDF and concurrency bounds remain necessary alongside it.

## Shared services are required when

- **More than one worker or process is used:** each process has its own record store, rate limiter, concurrency semaphore, and login-attempt limiter. A request routed to a different worker may not see the record created by the first worker, and aggregate request allowance can multiply by worker count. Use shared storage with atomic expiry/ownership enforcement and shared rate limiting before adding workers.
- **More than one application instance or machine is used:** use the same shared record and limiter services across every instance; per-process controls are not an aggregate quota.
- **Records must survive restart or move between workers:** replace in-memory records with an access-controlled, encrypted store with explicit TTL, deletion, backup, and restore behavior. Do not persist source policy text without a reviewed retention and privacy decision.
- **External API access moves beyond loopback:** establish per-client identity, credential rotation/revocation, shared quotas, and edge-level network controls before making it reachable remotely.

For a single-process local pilot, process-local storage and limits are appropriate and avoid an unnecessary dependency. Do not infer that the configured request limit caps Gemini tokens or provider spend: compare and report requests can make multiple sequential provider calls. Provider quota and billing controls remain separate.

## Tests added

Coverage verifies total-payload eviction, capacity recovery after deletion and expiry, concurrency rejection and slot release, and separate browser-session rate buckets. Existing rate, API authentication, record expiry, and upload-bound tests remain in place.
