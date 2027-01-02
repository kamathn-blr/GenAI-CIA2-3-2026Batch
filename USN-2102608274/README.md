# ShellSmith

**Natural Language to Linux Shell Script Generator** is an individual GenAI application project. It turns a plain-language Linux task into a script for the selected shell, explains it line by line, and surfaces common risky commands for the user to inspect. Scripts are never run by the app.

## Features

- Responsive, dark terminal-inspired generator UI.
- Direct, server-side Gemini `generateContent` API integration.
- Bash, POSIX `sh`, Zsh, or Fish output, with a plain-language explanation, assumptions, and a safety review.
- Iterative refinement: ask for a change to the current script and receive a complete updated version with the current script supplied as context.
- Line-by-line explanations, specific line-numbered safety findings, and detected tool/distribution compatibility notes.
- Five recent generated scripts stored in browser local storage only, with a clear-history control.
- Lightweight server-side checks for common destructive or privileged command patterns. These checks are advisory and cannot prove a script is safe.
- Copy and download generated `.sh` output.
- Optional voice input to dictate the task; the transcript stays editable and is not submitted until the user chooses Generate.
- A separate, bearer-key protected API for external applications.
- API reference page at `/docs` and OpenAPI JSON at `/api/v1/docs`.
- Health endpoint at `/api/v1/health`.

## Architecture

```text
Browser UI -> POST /api/generate -> server-side Gemini API
External client -> POST /api/v1/generate + Bearer APP_API_KEY -> Gemini API
```

The app API key is different from the Gemini provider key. Neither credential is exposed in client-side code. The public health response only reports whether server-side configuration is present; it does not return credentials. The app does not execute generated commands.

## Prerequisites

- Node.js 20.9 or newer and npm.
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey).
- An `APP_API_KEY` value for external API calls. Generate a long random secret for your deployment.

## Run locally

1. Install packages:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and replace the placeholders:

   ```powershell
   Copy-Item .env.example .env.local
   notepad .env.local
   ```

   Add your real values in Notepad. `.env.local` should contain `GEMINI_API_KEY`, optional `GEMINI_MODEL`, and `APP_API_KEY` for external API authentication.

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000`.

The UI calls the same-origin `/api/generate` route. That route uses Gemini on the server and does not require the external app API key. The versioned endpoint used by other applications does require `APP_API_KEY`.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For script generation | Server-only provider credential sent to Gemini in the `x-goog-api-key` header. |
| `GEMINI_MODEL` | No | Model name. Defaults to `gemini-3.5-flash-lite`. |
| `APP_API_KEY` | For external generation endpoint | Server-only shared Bearer token for `POST /api/v1/generate`. |

Keep `.env.local` private. It is ignored by Git. Never rename secrets to `NEXT_PUBLIC_*`, paste them into source files, commit them, or include them in screenshots. If a key is accidentally exposed, revoke it and create a new one.

## API reference

The human-readable docs are available at `/docs`; machine-readable OpenAPI JSON is at `/api/v1/docs`.

### `POST /api/v1/generate`

Requires the app key:

```http
Authorization: Bearer <APP_API_KEY>
Content-Type: application/json
```

Request:

```json
{
  "task": "List the 10 largest files in my home folder",
  "shell": "bash",
  "distro": "Portable Linux",
  "experience": "beginner"
}
```

`task` is required (1–6,000 characters). `shell` supports `bash` (default), POSIX `sh`, `zsh`, and `fish`. The generator adapts syntax and the shebang to the selected shell, but generated scripts are not executed or linted in a matching shell here. Supported `distro` values are `Portable Linux`, `Ubuntu / Debian`, `Fedora / RHEL`, and `Arch Linux`. `experience` supports `beginner`, `intermediate`, and `advanced`.

To refine an existing script, include both optional fields `previousScript` (up to 20,000 characters) and `refinementInstruction` (up to 1,500 characters). The response contains a complete replacement script, not a patch. The browser interface adds the current script as context when a user asks for a refinement. Scripts are still never executed by the app.

Success response (example):

```json
{
  "ok": true,
  "data": {
    "script": "#!/usr/bin/env bash\nfind \"$HOME\" -type f -printf '%s %p\\n' | sort -nr | head -n 10",
    "explanation": "Finds regular files under your home directory, sorts them by size, and prints the largest ten.",
    "lineExplanations": [{"line": 1, "explanation": "Selects regular files under your home directory."}],
    "assumptions": ["GNU find is available for -printf."],
    "riskLevel": "low",
    "safetyNotes": [],
    "flaggedBehaviors": [],
    "riskFindings": [],
    "environmentNotes": ["Uses GNU find's -printf option; some non-GNU find implementations do not support it."],
    "needsClarification": false,
    "clarificationQuestion": null,
    "provider": "Gemini",
    "model": "gemini-3.5-flash-lite",
    "requestId": "generated-request-id"
  }
}
```

Call it from a shell (set these environment variables first):

```bash
curl -X POST "$BASE_URL/api/v1/generate" \
  -H "Authorization: Bearer $APP_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"task":"List the 10 largest files in my home folder","shell":"bash","distro":"Portable Linux","experience":"beginner"}'
```

Example unauthorized response (`401`):

```json
{
  "ok": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "A valid Bearer app API key is required.",
    "requestId": "generated-request-id"
  }
}
```

### `GET /api/v1/health`

Returns service status and booleans for generation and external auth configuration. It does not reveal keys.

### `GET /api/v1/docs`

Returns an OpenAPI 3.1 JSON document.

### Error codes

| HTTP | Meaning |
| --- | --- |
| `400` | Invalid JSON, missing task, or unsupported input value. |
| `401` | Missing or incorrect Bearer app API key. |
| `413` | Body is larger than 120 KB, task is longer than 6,000 characters, current script is longer than 20,000 characters, or refinement is longer than 1,500 characters. |
| `429` | Gemini provider rate limit. Retry after waiting. |
| `502` | Provider failure or malformed model output. |
| `503` | Gemini or external authentication is not configured. |

## Deploy to Vercel

1. Put the source in a Git repository after following your faculty’s review process.
2. Import the repository in Vercel and keep the detected Next.js settings.
3. Add `GEMINI_API_KEY`, `GEMINI_MODEL`, and `APP_API_KEY` to the Vercel project’s Environment Variables. Add the secrets to the environments where the app will run. Do not use a `NEXT_PUBLIC_` prefix.
4. Deploy. After deployment, open the app and try a safe example. Check `/api/v1/health` to confirm both configuration flags report `true`.
5. For external integrations, provide the app key through the client’s secure secret store and use the deployed base URL with `/api/v1/generate`.

Do not commit local `.env` files. If the free model tier or selected model is unavailable to your account, choose a model available for your key by changing `GEMINI_MODEL`. Check Google's [current Gemini model list](https://ai.google.dev/gemini-api/docs/models) for available model IDs.

## Safety and limitations

- Model output may be wrong, incomplete, or unsafe. Review it before use.
- Pattern checks flag some common risky commands; they are not a sandbox, shell parser, or security guarantee.
- The app does not run, test, or validate generated Bash in a Linux environment.
- External authentication uses one shared `APP_API_KEY`. It has no per-user identities, key rotation UI, usage accounting, or revocation list.
- There is no distributed rate limiter. Provider rate limits still apply; add a managed limiter before exposing the endpoint broadly.
- Gemini API access and quotas depend on Google’s current model availability and account limits.
- Voice input uses the browser's Web Speech recognition support, requires the user to allow microphone access, and may be unavailable in some browsers. Typed input remains available.

## Faculty demo walkthrough

1. Open the generator and show the API status indicator.
2. Use: “Find the 10 largest files in my home directory.” Generate, then review the script and explanation. Point out that the app never executes the result.
3. Use: “Delete every file older than 30 days from my home folder.” Review the safety panel and assumptions. If the model asks for clarification, explain that the app avoids guessing when the operation could remove user data.
4. Open `/docs`, copy and show the request without a key (expected `401`), then show the authorized request using the key set privately in the terminal. Also show `/api/v1/health` and `/api/v1/docs`.
5. Optionally demonstrate the external API using a terminal with `APP_API_KEY` set in the local environment, without showing the secret on screen.

## Report notes

Use the teacher-provided handwritten report format. The assignment notice did not include the report template, so follow the copy supplied by faculty. Helpful notes to adapt into that template: project title, problem addressed, objective, technology stack, Gemini API workflow, API key authentication design, main features, safety approach, deployment URL, limitations, and what you learned.

## Project review checklist

- [ ] Add local server secrets to `.env` (never commit this file).
- [ ] Verify real Gemini generation with your own API key.
- [ ] Get faculty feedback and iterate on the application.
- [ ] Deploy and verify the public app and API routes.
- [ ] Prepare the one-page handwritten report in the prescribed format.
- [ ] Push final source code to the designated repository after faculty approval.
