# Phase 9, Task 4 — Bounded PDF processing

## Processing controls

- Each PDF is limited to 10 MiB before a parser process starts. Existing limits remain: 300 pages and 2 million extracted characters per document.
- Parsing runs in a short-lived child process. The parent enforces a 20-second wall-clock deadline and kills/reaps a timed-out child.
- The parser process has a 512 MiB memory limit by default. On Windows this is enforced with a Job Object process-memory limit. On Unix-like systems it uses `RLIMIT_AS`; CPU time is also bounded there.
- At most two PDF upload requests can enter multipart parsing and at most two parser processes can run per application process by default. Excess uploads get a safe 503 response and `Retry-After: 5`.
- Limits can be configured at startup with `POLICY_ATLAS_PDF_PARSE_TIMEOUT_SECONDS` (1–120), `POLICY_ATLAS_PDF_MEMORY_LIMIT_BYTES` (64 MiB–2 GiB), and `POLICY_ATLAS_PDF_MAX_CONCURRENT` (1–8). Invalid integer values use defaults.
- Parser input and output use pipes. The child receives only the runtime environment it needs; Gemini and API credentials are not forwarded. The application does not create a persistent PDF file.
- Corrupt PDFs return a generic read error. Encrypted PDFs get a password-protected message. Oversized files, too many pages, excessive text, timeouts, and resource exhaustion are rejected without returning parser internals.

## Windows limitations

Windows does not expose POSIX `resource` limits. Policy Atlas uses a Windows Job Object for a per-parser-process memory cap and relies on the parent process for the wall-clock timeout. If Windows or a host-level process manager prevents assigning the Job Object, the application kills the child and returns a safe 503; it does not continue parsing without the memory cap. This can occur under restrictive process managers or job policies. Close that manager or use a local Python process environment that permits nested Job Objects.

The memory ceiling applies to each parser child, not the Flask parent or whole workstation. Two parser slots can therefore use up to roughly twice the configured child limit, plus parent memory. The aggregate temporary-record payload cap is separate. Flask/Werkzeug may spool multipart request bodies to the operating system temporary directory before the route reads them; Policy Atlas does not intentionally retain those files, but cannot control OS cleanup timing.

## Local pilot boundary

Keep uploads local and use the approved synthetic or redacted sample documents. These controls reduce CPU and memory exposure but do not make a public upload service safe. OCR remains out of scope. Scanned-page detection is heuristic, and valid-looking PDF structure does not guarantee that a document is benign.

## Tests

Tests cover ordinary extraction, encrypted and corrupted input, file-size and page-count limits, extracted-text limits, upload and parser concurrency, timeout termination/reaping, and fail-closed behavior when the Windows memory limit cannot be applied. The full suite should run on the pilot's Windows configuration to verify that Job Object enforcement is available there.
