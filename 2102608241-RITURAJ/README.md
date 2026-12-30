# KnowSphere AI

AI-Based Personal Knowledge Management and Smart Search Assistant.

## Features

- **Google OAuth Authentication**: Sign in with Google via Supabase Auth, protected routes, and responsive sidebar shell.
- **Knowledge Library**: Add notes, save web links, and upload PDFs to a private per-user Supabase Storage bucket.
- **Automated AI Ingestion (`/api/ingest`)**: Extracts text from notes, web pages, and PDFs (`pdf-parse`), chunks into ~800-character overlapping passages, generates 768-d embeddings (`gemini-embedding-001`), and auto-generates summaries and tags (`gemini-3.5-flash-lite`).
- **Smart Semantic Search (`/api/search`)**: Vector similarity search via `pgvector` HNSW index (`match_chunks`), grouped by document with highlighted snippets.
- **Grounded AI Chat (`/api/chat`)**: RAG chat assistant with persistent multi-conversation history (`conversations` + `chat_messages`), auto-generated titles (max 6 words), last-8-message context window, clickable source documents (gracefully marking deleted sources), rename/delete, and per-user rate limiting.
- **Document AI Actions (`/api/summarize`, `/api/related`)**: Short or detailed on-demand summaries, AI tag generation, and a Related Knowledge panel powered by document embeddings.
- **Dashboard**: Type counts (notes, links, PDFs), recent documents & chats, quick actions, and quick semantic search.

## Tech Stack

- **Frontend:** React + Vite (JavaScript), Tailwind CSS, React Router, Lucide Icons, Supabase JS Client
- **Backend:** Vercel Serverless Functions (`/api`, Node.js)
- **Database & Storage:** Supabase (Postgres + `pgvector` + Row Level Security + Private Storage)
- **AI:** Google Gemini API (`@google/genai`) for embeddings and fallback generation; Groq for fast primary chat generation

## Project Structure

```text
knowsphere-ai/
├── api/                  # Vercel serverless functions (Node.js)
│   ├── _auth.js          # Shared server clients & JWT / UUID helpers
│   ├── chat.js           # Grounded RAG chat + rate limiting
│   ├── health.js         # Health check endpoint (/api/health)
│   ├── ingest.js         # Text extraction, chunking, embeddings & summary
│   ├── related.js        # Related documents via chunk centroid similarity
│   ├── search.js         # Semantic vector search
│   └── summarize.js      # Short/detailed summary & tag generation
├── scripts/              # Local dev helpers for running /api with Vite
├── supabase/
│   ├── schema.sql        # Tables, pgvector HNSW index, RLS, storage bucket
│   └── chat_history_migration.sql # Conversations table, indexes, and RLS
├── src/
│   ├── components/       # Layout, ErrorBoundary, modals, cards, snippets
│   ├── context/          # AuthContext, ToastContext
│   ├── hooks/            # useAuth, useChat, useConversations, useDocuments, useSearch, useToast
│   ├── lib/              # Supabase client & document metadata helpers
│   └── pages/            # Dashboard, Library, Chat, Search, Login, NotFound
├── .env.example          # Committed environment variable template
├── .env.local            # Local secrets (git-ignored)
└── vercel.json           # Vercel SPA & API routing configuration
```

## Usage

After completing the setup below, use the web application to:

- Add notes, links, and PDF documents to your private library.
- Search your saved knowledge semantically and by keyword.
- Ask grounded questions in Chat and inspect the source documents used for each answer.

For a quick local health check, open `http://localhost:3001/api/health` while the development server is running.

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Set up Supabase**

   - Create a Supabase project.
   - Open **SQL Editor → New query** and run `supabase/schema.sql` (enables `pgvector`, creates `documents`, `chunks`, `chat_messages`, `match_chunks`, RLS policies, and the private `documents` storage bucket).
   - Run `supabase/chat_history_migration.sql` in **SQL Editor → New query** to add the `conversations` table, `chat_messages.conversation_id`, indexes, and RLS policies.
   - Enable **Google** under **Authentication → Providers** and add `http://localhost:5173/dashboard` to **Authentication → URL Configuration → Redirect URLs**.

3. **Configure environment variables**

   Copy `.env.example` to `.env.local` and fill in your credentials:

   ```bash
   cp .env.example .env.local
   ```

   - `VITE_SUPABASE_URL` — Public Supabase project URL (frontend + `/api`)
   - `VITE_SUPABASE_ANON_KEY` — Public Supabase anon key (frontend only)
   - `SUPABASE_SERVICE_ROLE_KEY` — **Server-only** Supabase service role key (only used in `/api`)
   - `GEMINI_API_KEY` — **Server-only** Google Gemini API key (only used in `/api`)
   - `GROQ_API_KEY` — **Server-only** Groq API key for fast primary chat generation (only used in `/api`)
   - `GROQ_MODEL` — Optional Groq chat model override; defaults to `llama-3.3-70b-versatile`

4. **Run locally (Frontend + `/api` functions together)**

   ```bash
   npm run dev
   ```

   Starts Vite at `http://localhost:5173` and the local `/api` server at `http://localhost:3001` (proxied from `/api/*`). Alternatively, if linked to Vercel (`vercel link`), run `vercel dev`.

5. **Build & Lint**

   ```bash
   npm run build
   npm run lint
   npm test
   ```

## Deploying to Vercel

1. Push your repository to GitHub/GitLab/Bitbucket and import it in the Vercel Dashboard (framework preset: **Vite**).
2. Add all required environment variables in **Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY`
   - Optional: `GROQ_MODEL`
3. Deploy and copy your production URL (e.g. `https://your-app.vercel.app`).
4. In Supabase **Authentication → URL Configuration**, set Site URL / add `https://your-app.vercel.app/**` (and `https://your-app.vercel.app/dashboard`) to **Redirect URLs**.
5. In Google Cloud Console (**APIs & Services → Credentials → OAuth 2.0 Client ID**), ensure your Supabase callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) is in **Authorized redirect URIs** and your Vercel domain is in **Authorized JavaScript origins**.

## License

This project is licensed under the [MIT License](LICENSE).
