# Supabase auth and private documents

The React app uses only the project's publishable key. The Flask API verifies each Supabase access token and forwards that same user token to PostgREST and Storage so database and object RLS policies remain active. There is no service-role key in the application.

The SQL migration creates `profiles`, `documents`, and `document_pages`, enables RLS, adds owner-only policies, and configures a private `policy-documents` bucket limited to PDFs and 20 MiB. `supabase/tests/documents_rls.test.sql` contains cross-user RLS checks. The Vercel Flask app uses a stricter 4 MiB upload default to fit serverless request limits; the migration itself is unchanged.

The current project has no Supabase URL or publishable key configured. In the Supabase Dashboard, open the project's **Connect** dialog or **Settings → API Keys** and copy the **Project URL** and **publishable key**. Enter those locally:

`frontend/.env.local`:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

`backend/.env`:

```dotenv
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_STORAGE_BUCKET=policy-documents
MAX_DOCUMENT_SIZE_BYTES=20971520
```

The publishable key is public project configuration. Never put a service-role/secret key, database password, JWT signing secret, or user access token in either file. Both `.env` files are ignored by Git. Restart Vite and Flask after local configuration changes.

For a hosted project, apply the versioned migration from the project root with the Supabase CLI after installing it and signing in locally:

```powershell
supabase login
supabase link --project-ref your-project-ref
supabase db push
```

The existing PDF and extracted text under `backend/uploads/documents` are not migrated or removed by this milestone. Local Supabase/RLS tests require the Supabase CLI and a Docker-compatible runtime, which were not detected during setup inspection.
