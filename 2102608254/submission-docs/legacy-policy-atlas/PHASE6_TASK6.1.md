# Phase 6, Task 6.1 — Reusable Policy Records

## Temporary record API

Policy records are held in process memory and are cleared when the service
restarts. They are not written to a database or files. Each browser session
receives an opaque owner token in Flask's signed, HTTP-only, SameSite=Lax
session cookie. Record IDs use 256 bits of cryptographic randomness. Reads
and deletes require both the record ID and the owning browser session. A
record owned by another session returns the same 404 response as a missing
record.

Records expire 30 minutes after creation. The process-wide store holds up to
500 records and evicts the oldest record when it is full. Each record's JSON
object is limited to 2 MB. This in-memory approach is intended for a
single-process temporary store. Records do not survive restarts and separate
worker processes have separate stores.

### Endpoints

Create a record with a JSON object:

```http
POST /api/policy-records
Content-Type: application/json

{"filename":"sample.pdf","analysis":{"summary":"Example"}}
```

The response is `201` with `data.id`, `data.record`, `data.created_at`, and
`data.expires_at`. Keep the returned session cookie and ID to retrieve it:

```http
GET /api/policy-records/{id}
DELETE /api/policy-records/{id}
```

The browser session cookie must accompany both requests. Missing, expired,
deleted, and other-session records return `404`.

## Tests

Run the Python and frontend tests from this directory:

```powershell
python -m pytest -q
node --test tests/frontend_interactions.cjs
```

Python coverage includes creation, defensive payload copying, random IDs,
ownership isolation, retrieval, deletion, expiration, capacity eviction, and
invalid or oversized requests. The frontend interaction tests continue to
cover the existing upload interface.
