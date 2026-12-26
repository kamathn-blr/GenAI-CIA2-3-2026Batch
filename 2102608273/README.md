# DataForge
A college project starter for generating synthetic relational test data. Review and adapt the code yourself before submitting. You are responsible for deployment and your course's independent-work rules.

## 1. Run locally
Use Node.js 22.13 or later (Node 24 recommended). In Windows PowerShell, open the extracted folder containing package.json.

    Copy-Item .env.example .env
    npm.cmd test
    npm.cmd start

Open http://127.0.0.1:3000 in a browser. Do not open index.html directly or use Live Server. No npm install is required. Ctrl+C stops the server. Restart after editing .env. A configured key is optional for manual generation.

DataForge opens on the sign-in page. Sign in, create an account, or choose **Continue as guest** to open the workspace. If you already have an active session, choose **Open workspace**. With no Supabase Auth settings, the local server uses `.dataforge-accounts.sqlite` for local accounts. When a Supabase project is configured, sign-in and sign-up use Supabase Auth. Hosted Vercel deployments run in guest mode.

History saves up to 40 plans and seeds per account or guest in the current browser. Sign out to return to guest history. Local accounts and their saved runs stay associated with the original local account when you switch to Supabase Auth.

### Store user IDs in Supabase

1. In the DataForge Supabase project, run `supabase-auth.sql` in **SQL Editor**. It adds `public.dataforge_profiles` and copies the UUID for each Auth user, including existing users.
2. Set `SUPABASE_URL` to the project URL and `SUPABASE_PUBLISHABLE_KEY` to its `sb_publishable_...` key in `.env`. The secret key is only used for the separate generated-data insert feature.
3. If email confirmation is enabled, add `http://127.0.0.1:3000/login` in **Authentication → URL Configuration → Redirect URLs**. Use the exact local host and port you open in the browser.
4. Restart DataForge, sign up and confirm your email if prompted. Go to **Authentication → Users** or **Table Editor → dataforge_profiles** to find the same user UUID. Existing SQLite accounts can sign up separately with Supabase Auth.

## 2. Try the generator
Click Generate data for the built-in example. Switch the chart to City or Status. Click column headings to sort, search within a column and select CSV, JSON, SQL or XLSX. Export downloads the full selected table, independent of the search. For related SQL files, execute the parent inserts first in an empty test database. Review SQL before use. CSV prefixes formula-like text with an apostrophe for spreadsheet safety. JSON preserves raw strings.

For related data, import example.sql under Schema. Set customers to 100 and orders to 500. For status select choice and enter Active,Pending,Inactive. Generate and inspect orders.customer_id. To create your own field choose Add field, enter a simple identifier and choose its generator. Examples include format STU-####, choice CSE,IT,ECE, integer 18 to 60, or date 2000-01-01 to 2005-12-31. Mark the parent key PK and enter table.field under Parent key for the child. A reference supplies the parent value directly. Generate again after edits. Change the seed to vary the sample.

## 3. Enable Gemini
Get a key from https://aistudio.google.com/apikey and add it only to GEMINI_API_KEY in .env. Never commit .env. The server calls Google's generateContent API directly. The model is configurable through GEMINI_MODEL. For a 404 from Gemini check the model available to your key at https://ai.google.dev/gemini-api/docs/models. For a 429 check your quota. For a route 404 check that you opened the Node server or deployed the full repository including api/forge.js.

Try "Create 300 students with id, full_name, email and age between 18 and 24". Then "Add a branch with CSE, ECE and IT and a linked table of 600 enrolments". Apply with Gemini edits the configuration. Review it before clicking Generate data. The current schema and prompt go to Google. Do not send private data or secrets. The model does not receive the generated rows. Follow-ups use the current configuration, not a permanent transcript.

## 4. Optional local Supabase inserts
Create a fresh Supabase test project and run `supabase-setup.sql` once in its SQL editor. If you ran the older account-based setup, use a fresh project for this schema. The setup script creates new tables. Add the HTTPS project URL as `SUPABASE_URL` and the project's [secret API key](https://supabase.com/docs/guides/getting-started/api-keys) as `SUPABASE_SECRET_KEY` in your local `.env`. Keep `TEST_TABLES=customers,orders` and restart the local server.

Generate rows with `example.sql` or the built-in customers example. In Preview, click **Insert all tables into Supabase**, confirm, and check the Supabase table editor. The local server inserts parent tables first in batches of 250. Existing keys will conflict. Completed batches remain if a later batch fails, so check the database before retrying. Use distinct ID ranges for later runs.

## 5. Deploy on Vercel
Push the extracted project root to a private Git repository without `.env`. In Vercel import the repository as Other. Keep `api/` and `public/` in the same project root. No build command is necessary. The output directory is `public`. Deploy and test generation and downloads.

Hosted Gemini is off by default. If your deployment restricts access to trusted viewers, set `ENABLE_HOSTED_GEMINI=true` and `GEMINI_API_KEY` in Vercel, then redeploy. Anyone with access to an enabled deployment can use its Gemini quota. Use the local server for direct Supabase inserts or export SQL from the hosted app.

## Scope
India-focused sample dictionaries, linked names/emails and city/state/postal/address values. No general business-rule interpreter. Required fields are filled, optional fields may also be populated. Duplicate validation applies to unique and primary fields. The first 50 issues are shown. The format generator supports index and letter placeholders, not arbitrary regex. Simple CREATE TABLE only, single-column references, no cycles or composite keys. Review inferred types, length, defaults and SQL-specific constraints manually. Uploaded SQL is never executed. Use simple lowercase column names for Supabase.

Generation runs in a cancellable browser worker up to 100,000 total rows and 1.5 million cells. Memory use varies. Sorting, charts and export run on the main thread and large files can take time. Reduce the dataset on low-memory devices. History rebuilds from seeds and can differ after changing generator code. This prototype has no hosted job queue, distributed rate limiter or persistent cloud history.

## Files
- public/engine.js handles schema validation, deterministic rows and references.
- public/app.js controls the responsive dashboard, account and history.
- public/sql.js reads schema text. public/export.js builds the four file formats.
- api/forge.js is the Vercel endpoint. server.js provides local hosting.
- test.js checks the generator and mocks external requests. No live credentials are used.
