# Deploy Policy Atlas to Vercel

This project is prepared for one Vercel project:

- React and Vite serve the website.
- Flask runs in the `api/index.py` Python serverless function.
- `/api/*` and `/external-api/*` are sent to Flask.
- Supabase owns authentication, database data, and private PDF storage.
- Gemini is called only by the Flask backend.

## Vercel environment variables

Add these under **Vercel Project → Settings → Environment Variables**.

### Required for the React app

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_API_BASE_URL` — set to `/api`

### Required for Flask

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_STORAGE_BUCKET`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GEMINI_TIMEOUT_SECONDS`
- `CORS_ORIGINS`
- `MAX_DOCUMENT_SIZE_BYTES`
- `SECRET_KEY`
- `FLASK_DEBUG`

### Optional external API

- `EXTERNAL_API_KEY`
- `DOCUMENT_STORAGE_PATH`

Use the Supabase publishable key, not a service-role key or database password. Configure values in Vercel; never commit or paste secrets into source files.

For a same-domain Vercel deployment, set `CORS_ORIGINS` to the exact production URL, for example `https://your-project.vercel.app`. `VITE_API_BASE_URL` remains `/api`.

`GEMINI_TIMEOUT_SECONDS` should remain 45 seconds or less when using Vercel's serverless limit. `MAX_DOCUMENT_SIZE_BYTES` must be no more than the platform's request limit. The prepared default is 4 MiB.

## Vercel deployment steps

1. Push the prepared project to GitHub or GitLab only when you are ready.
2. Open the Vercel dashboard and choose **Add New → Project**.
3. Import the repository.
4. Set the Vercel Project Root Directory to `2102608254`. This is the folder containing `vercel.json`, `api/`, `backend/`, and `frontend/`. Do not select the college repository's top-level root directory.
5. Leave the framework preset unset or use **Other**.
6. Add the environment variable names and values listed above for Production.
7. Confirm that `buildCommand` and `outputDirectory` are read from `vercel.json`.
8. Deploy.
9. Open `/api/health` on the deployed domain and confirm it responds successfully.
10. Open the website, configure Supabase redirect URLs for the Vercel domain, and test login, upload, analysis, reports, reset password, and logout.

## Serverless behavior

- PDF uploads are processed in temporary OS storage and uploaded immediately to Supabase private Storage.
- Temporary files are deleted after each request.
- PDFs and extracted text are not stored on the Vercel filesystem.
- Authentication and ownership are checked for every protected route.
- Flask uses no required in-memory application state. Supabase and JWT verification provide persistent state.
- The upload limit is capped at 4 MiB for compatibility with Vercel request limits.
- Large PDFs, OCR, and long-running Gemini work may need the Vercel plan's higher limits or a background job architecture.
