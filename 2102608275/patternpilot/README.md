# PatternPilot

PatternPilot is a full-stack Generative AI web application and public REST API that helps students and developers identify, choose, and understand software design patterns using plain-English explanations, everyday analogies, interactive UML diagrams, and automated code refactoring.

**Live Production URL:** `https://pattern-pilot-ghmj.vercel.app`

---

## Features

- **Home (`/`)**: Architectural drafting-grid hero, interactive Gang of Four pattern family cards (**Creational**, **Structural**, **Behavioral**), stacked animated blueprint flow showcase (**Strategy**, **Observer**, **Factory**), 3-step overview, and mode directory.
- **Try It (`/app`)** — Powered directly by the Gemini API (`gemini-3.5-flash-lite`):
  - **I have code**: Paste Python, Java, JavaScript, or C++ code to identify the design pattern with a confidence score, plain-English explanation, key clues, and interactive Mermaid UML diagram (zoom, copy SVG, fullscreen). Rejects non-code input with `422 NOT_VALID_CODE` and a one-click sample loader.
  - **I have a problem**: Describe a real software design requirement in plain English to get 1–2 matching patterns, fit scores, *when not to use* trade-offs, UML diagram, and copyable example code. Rejects greetings, gibberish, and off-topic text with `422 NOT_A_DESIGN_PROBLEM`.
  - **Messy code**: Detects anti-patterns with severity levels (`low`, `medium`, `high`), then refactors code into a cleaner pattern with split and diff views. Rejects non-code input with `422 NOT_VALID_CODE`.
  - **Saved History Drawer**: Signed-in users automatically keep their past analyses private in Firebase Firestore, with kind filtering (`Identify`, `Recommend`, `Anti-patterns`, `Refactor`), one-click restore, and delete.
- **Patterns (`/patterns`)**: Searchable, filterable catalog of all 23 classic Gang of Four patterns with slide-over details, analogies, when-to-use / skip guidance, example code, per-user **Bookmarks**, and a **Try in workbench** button that loads a concrete pattern-specific problem prompt.
- **API Docs (`/docs`)**: Interactive documentation with sticky section navigation, cURL / JavaScript / Python snippets (`YOUR_API_KEY`), error code tables, and a live OpenAPI 3.1 spec at `/api/v1/openapi.json`.
- **Accounts (`/login`)**: Firebase Authentication (Email/Password and Google Sign-In) with password strength feedback and per-user Firestore persistence (`users`, `analyses`, `bookmarks`) enforced by `firestore.rules`.
- **Command Palette (`⌘K` / `Ctrl+K`)**: Fast keyboard navigation to any page, action, saved view, or design pattern.
- **Appearance**: Dark mode by default with a smooth Light / Dark toggle in the top menu and footer. Silent UI with crisp visual micro-interactions.
- **SEO, Accessibility & Security**: Canonical URLs, Open Graph/Twitter share card (`1200×630`), Schema.org `WebApplication` JSON-LD, `robots.txt`, `sitemap.xml`, multi-size favicons, keyboard **Skip to main content** link, semantic initial HTML shell, and production security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP: same-origin-allow-popups`).

---

## Project Structure

```text
├── api/index.js              # Bundled Vercel serverless API entry (built from server/vercelEntry.ts)
├── public/                   # Static assets: favicons, og-image.jpg, robots.txt, sitemap.xml
├── server/
│   ├── createApiApp.ts       # Shared Express app, Gemini integration, API key auth, rate limiter
│   └── vercelEntry.ts        # Vercel serverless export wrapper
├── server.ts                 # Local dev (Vite middleware) & Node production server
├── shared/
│   ├── examples.ts           # Built-in sample snippets for Try It
│   ├── openapi.ts            # OpenAPI 3.1 specification builder
│   └── patterns.ts           # All 23 Gang of Four design pattern definitions
├── src/
│   ├── components/           # Reusable UI, diagrams, diff viewer, command palette, drawers
│   ├── context/              # AuthContext, ThemeContext, ToastContext
│   ├── lib/                  # Firebase client initialization & Firestore userData helpers
│   └── pages/                # HomePage, TryItPage, PatternsPage, DocsPage, LoginPage
├── firestore.rules           # Per-user Firestore security rules
├── vercel.json               # Security headers, static content types, and SPA/API rewrites
└── .env.example              # Environment variable template (no real secrets)
```

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env.local` from the template:**
   ```bash
   cp .env.example .env.local
   ```

3. **Set your environment variables in `.env.local`:**
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   API_KEYS=your_key_1,your_key_2
   DEMO_API_KEY=
   APP_URL=http://localhost:3000
   ```
   - `GEMINI_API_KEY`: Required server-side key for Gemini API calls (free tier available at [Google AI Studio](https://aistudio.google.com/apikey)).
   - `API_KEYS`: Comma-separated list of valid `x-api-key` values allowed to call `/api/v1/*`.
   - `DEMO_API_KEY`: Optional additional API key accepted alongside `API_KEYS` (the web UI calls same-origin `/api/internal/*` routes protected by per-IP rate limiting, so visitors never need to enter a key).
   - `APP_URL`: Base URL returned in the OpenAPI 3.1 `servers` list.

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Build & type-check:**
   ```bash
   npm run lint
   npm run build
   ```
   `npm run build` compiles the Vite client into `dist/` and bundles `server/vercelEntry.ts` into `api/index.js` for Vercel serverless deployment.

> Never commit `.env` or `.env.local` to Git. `.env*` is ignored in `.gitignore`, while `.env.example` stays checked in as a clean template.

---

## Deploying on Vercel (Free Tier)

1. Push your repository to GitHub (`main` branch).
2. In [Vercel](https://vercel.com/), select **Add New → Project** and import your repository.
3. Under **Settings → Environment Variables**, configure:
   - `GEMINI_API_KEY`
   - `API_KEYS` (comma-separated keys for external API clients)
   - `DEMO_API_KEY` *(optional)*
   - `APP_URL` (e.g. `https://pattern-pilot-ghmj.vercel.app`)
4. Deploy. Every push to `main` automatically rebuilds both the frontend and `/api/*` serverless function using `vercel.json`.

*Firebase note:* Ensure your production Vercel domain is added to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works smoothly.

*Rate-limit note:* The sliding-window rate limiter (`rateBuckets` in `server/createApiApp.ts`, 20 requests/minute per SHA-256-hashed API key or client IP) runs in memory and resets on serverless cold starts. For strict multi-instance rate limiting, swap `rateBuckets` for a shared store such as Redis or Upstash.

---

## Public REST API (`/api/v1/*`)

CORS is enabled on all `/api/v1/*` routes so external applications can call them directly.

### Public endpoints (no API key required)

```bash
# Health check
curl https://pattern-pilot-ghmj.vercel.app/api/v1/health

# All 23 Gang of Four design patterns
curl https://pattern-pilot-ghmj.vercel.app/api/v1/patterns

# Machine-readable OpenAPI 3.1 spec
curl https://pattern-pilot-ghmj.vercel.app/api/v1/openapi.json
```

### Protected endpoints (`x-api-key` required, 20 req/min limit)

Authentication uses constant-time key verification (`crypto.timingSafeEqual`). Missing keys return `401 MISSING_API_KEY`; invalid keys return `403 INVALID_API_KEY`; exceeding 20 req/min returns `429 RATE_LIMIT_EXCEEDED` with a `Retry-After` header.

```bash
# Identify a pattern -> 200 (non-code returns 422 NOT_VALID_CODE)
curl -X POST https://pattern-pilot-ghmj.vercel.app/api/v1/identify \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{"code":"class Config:\n    _inst = None\n    def __new__(cls):\n        if not cls._inst:\n            cls._inst = super().__new__(cls)\n        return cls._inst","language":"Python"}'

# Recommend a pattern -> 200 (off-topic/gibberish returns 422 NOT_A_DESIGN_PROBLEM)
curl -X POST https://pattern-pilot-ghmj.vercel.app/api/v1/recommend \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{"problem":"Notify email, SMS, and push channels when an order ships.","language":"JavaScript"}'

# Detect anti-patterns -> 200 (non-code returns 422 NOT_VALID_CODE)
curl -X POST https://pattern-pilot-ghmj.vercel.app/api/v1/antipatterns \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{"code":"function f(a,b){ if(a){ if(b){ return 1; } } return 0; }","language":"JavaScript"}'

# Refactor messy code -> 200 (non-code returns 422 NOT_VALID_CODE)
curl -X POST https://pattern-pilot-ghmj.vercel.app/api/v1/refactor \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{"code":"function price(t,p){ if(t==\"vip\") return p*0.8; return p; }","language":"JavaScript","pattern":"Strategy"}'
```

### Standard Error Format

All errors return a consistent JSON structure with standard HTTP status codes (`400`, `401`, `403`, `404`, `422`, `429`, `500`):

```json
{
  "error": {
    "code": "MISSING_API_KEY",
    "message": "Please include your API key in the \"x-api-key\" header."
  }
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| `400` | `INVALID_INPUT` / `INVALID_JSON` | Missing/oversized fields, unsupported language, or malformed JSON. |
| `401` | `MISSING_API_KEY` | The `x-api-key` header was not sent on a protected route. |
| `403` | `INVALID_API_KEY` | The provided `x-api-key` does not match server `API_KEYS`. |
| `422` | `NOT_A_DESIGN_PROBLEM` / `NOT_VALID_CODE` | Input was valid JSON but not a relevant design problem or source code snippet. |
| `429` | `RATE_LIMIT_EXCEEDED` / `AI_QUOTA_REACHED` | Rate limit (`20 req/min`) or upstream Gemini quota reached. |
| `500` | `AI_NOT_CONFIGURED` / `AI_KEY_INVALID` / `AI_ERROR` | Missing/invalid `GEMINI_API_KEY` or upstream AI error after retry. |

---

## Security Practices

- All Gemini calls run strictly on the server; `GEMINI_API_KEY` and `API_KEYS` are never exposed to the browser bundle.
- API keys are compared with `crypto.timingSafeEqual` and hashed with SHA-256 before being used as rate-limit bucket keys.
- Rendered Mermaid UML diagrams run in `securityLevel: 'strict'` and are sanitized via `DOMPurify` with explicit `FORBID_TAGS: ['script', 'iframe', 'object', 'embed']`.
- Per-user Firestore data isolation is enforced in `firestore.rules`.
