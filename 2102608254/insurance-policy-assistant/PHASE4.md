# Phase 4 — PDF processing

Start the workspace from the project folder in PowerShell.

    .\.venv\Scripts\Activate.ps1
    python frontend_app.py

Open http://127.0.0.1:5000/workspace/upload. Choose a PDF and select
Extract text. Expand each page to read its extracted text. The Compare
Policies page can select two PDFs and extract each separately.

## How it works

The browser sends each file to POST /api/pdf/extract as multipart form
data with the field name file. Flask validates the extension, PDF header and
size. A short-lived bounded worker uses PyPDF to extract one-based page text.
The response contains filename, size_bytes, page_count, character_count
and pages, each with page and text. The application does not save files or
extracted text. The preview remains in browser memory until navigation.

The per-file limit is 10 MiB (10,485,760 bytes). Processing also limits
documents to 300 pages, 2 million extracted characters, 20 seconds and 512 MiB
per parser process by default. At most two parser processes run at once.
Password-protected files must be unlocked before upload. Image-only pages require OCR performed
outside this application. Scanned-page detection is heuristic and may miss
scans with a text overlay. Check the original document for accuracy.

See [Phase 9 Task 4](PHASE9_TASK4.md) for worker isolation, configuration,
Windows Job Object behavior and limitations. No Gemini calls are made by the
extraction endpoint.

## Tests

    python -m pytest -q
    node --test tests/frontend_interactions.cjs

The Python tests generate sample PDFs in memory. The JavaScript tests
simulate file-selection and drop events.
