# Beginner-Friendly Vercel Deployment Guide

> **Deployment Status:** Prepared locally — **NOT deployed publicly yet.**
> No live Vercel URL exists until you authorize and complete the account steps below.

---

## 1. Pre-Deployment Verification Summary

| Check | Status | Notes |
| :--- | :--- | :--- |
| Production build (`npm run build`) | **PASS** | All 26 routes compiled cleanly with Next.js `16.5.3` |
| Runtime compatibility | **PASS** | All API routes use Node.js runtime (required for `crypto` hashing & HMAC sessions; zero Edge conflicts) |
| Vercel Hobby limits | **PASS** | External API CSV limit is **4 MB** (safely under Vercel's **4.5 MB** default body limit); browser CSV uploads run locally in the browser; `maxDuration = 30s` (well under Hobby's **300s** Fluid Compute max) |
| Secret hygiene | **PASS** | Zero hardcoded keys found; `.gitignore` blocks `.env*` while keeping blank `.env.example` |
| Production route checks | **PASS** | Verified in `next start` mode (all pages + sample CSVs + `/api/v1/health` + `/api/openapi.json` return HTTP `200`; unconfigured API routes fail closed with `503`) |
| Automated tests (`npm test`) | **PASS** | 25 / 25 tests passing |
| Live Gemini integration | **Needs Your Key** | Requires `GEMINI_API_KEY` from Google AI Studio |
| External API key checkpoint | **Pending Faculty Review** | See [`API_CHECKPOINT.md`](API_CHECKPOINT.md) — must be reviewed with live Supabase credentials before external access is submission-ready |

---

## 2. Steps Requiring Your Account Access & Credentials

Because these services belong to your personal accounts, **you** will need to complete them (all offer free tiers with no credit card required):

1. **GitHub account** (to host your source code so Vercel can build it automatically)
2. **Google AI Studio** (`GEMINI_API_KEY` for live Gemini AI insights)
3. **Supabase account** (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` for persistent API keys, logs, and saved dataset history)
4. **Vercel account** (Hobby Free tier — sign in using your GitHub account)

---

## 3. Step-by-Step Deployment Instructions (Plain English)

### Step 1: Get Your Free Gemini API Key
1. Go to **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)** and sign in with Google.
2. Click **Create API Key**.
3. Copy the key somewhere safe temporarily (e.g., Notepad — never paste it into public chats or GitHub).
   - **What you should see:** A key starting with `AIza...` listed in your Google AI Studio dashboard.

### Step 2: Create Your Free Supabase Database
1. Go to **[supabase.com](https://supabase.com)** → click **Start your project** → sign in with GitHub.
2. Click **New project**, pick a name (like `data-dictionary-app`), choose a strong database password, select a nearby region, and click **Create new project**. Wait ~1–2 minutes until the dashboard finishes loading.
3. On the left sidebar, click **SQL Editor** → **New query**.
4. Open [`supabase/schema.sql`](supabase/schema.sql) from this project, copy **all** of it, paste it into the SQL Editor, and click **Run**.
   - **What you should see:** `Success. No rows returned` (this creates the `datasets`, `api_keys`, and `api_usage_logs` tables with Row Level Security enabled).
5. On the left sidebar, click **Project Settings** (gear icon) → **API** and copy:
   - **Project URL** (`https://xxxxx.supabase.co`) → this is `SUPABASE_URL`
   - **service_role (secret)** key → this is `SUPABASE_SERVICE_ROLE_KEY` *(keep strictly secret!)*

### Step 3: Push This Project to GitHub
Open a terminal inside `C:\Users\HP\.gemini\antigravity\scratch\data-dictionary-app` and run:

```bash
git init
git add .
git commit -m "Initial commit: Dataset Profiling and Automatic Data Dictionary Generator"
```

1. Go to **[github.com/new](https://github.com/new)**.
2. Enter a repository name like `data-dictionary-app`, keep it **Private** (or Public if required for your submission), and **do NOT** check "Add a README". Click **Create repository**.
3. Copy the 3 commands GitHub shows under *"or push an existing repository from the command line"* and run them in your terminal:
   ```bash
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/data-dictionary-app.git
   git push -u origin main
   ```
   - **What you should see:** Your project files on GitHub — confirm `.env.local` and `node_modules` are **NOT** listed there!

### Step 4: Import the Project Into Vercel
1. Go to **[vercel.com](https://vercel.com)** → click **Sign Up / Log In** → choose **Continue with GitHub**.
2. On your Vercel dashboard, click **Add New…** → **Project**.
3. Find `data-dictionary-app` in the GitHub list and click **Import**.
   - **What you should see:** Vercel automatically detects **Framework Preset: Next.js**, Build Command `next build`, and Output Directory `.next`. Leave those defaults alone!

### Step 5: Add Environment Variables in Vercel
Before clicking Deploy, expand **Environment Variables** and add these rows one by one:

| Name | Value | Required For |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Your `AIza...` key from Google AI Studio | Live Gemini AI insights (`/insights`, `/api/v1/dictionary/enrich`) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Free-tier Flash-Lite model (optional; defaults to this) |
| `SUPABASE_URL` | `https://xxxxx.supabase.co` | Saved history & external API keys |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` secret | Backend DB access (server-only!) |
| `ADMIN_PASSWORD` | A strong password only you know | Protecting the `/api-keys` page |
| `SESSION_SECRET` | Any random 32+ character string | Signing the admin login cookie |
| `NEXT_PUBLIC_MAX_CSV_SIZE_MB` | `10` | Optional default max CSV upload size in MB |

> **Tip:** Generate a random `SESSION_SECRET` locally with:
> `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### Step 6: Click Deploy!
1. Click the **Deploy** button.
2. Wait ~1–2 minutes while Vercel installs packages and runs `next build`.
   - **What you should see:** Confetti 🎉 and a live HTTPS URL like `https://data-dictionary-app-xxxx.vercel.app`. Click **Continue to Dashboard** → **Visit** to open your live site!

---

## 4. Post-Deployment Verification Checklist (Using Sample Data)

After your site is live, verify every item below:

1. **Overview (`/`):** Loads over HTTPS with zero browser console errors.
2. **Sample Data (`Try Sample Dataset`):** Loads `ecommerce_sales.csv` (`20 rows × 11 columns`, quality `93.4/100`).
3. **Profile & Charts (`/profile`):** All 4 Recharts charts render; Column Inspector shows `order_date` (`2026-10-01 → 2026-10-18`) and `customer_email` (`1` invalid).
4. **Data Dictionary (`/dictionary`):** Sort by `Missing %`, edit a field name & description, confirm `User Edited` badge.
5. **AI Insights (`/insights`):** Expand the Privacy Protection JSON preview, then click **Generate AI Insights** and confirm **live Gemini** returns descriptions, domain summary, cleaning actions, and anomaly explanations (no `503` error).
6. **Export Reports (`/export`):** Download all 4 dated files (`Profile JSON`, `Dictionary CSV`, `Dictionary JSON`, `Report MD`) and confirm they open cleanly.
7. **Health & OpenAPI:** Open `/api/v1/health` (confirm `gemini: "configured"` and `supabase: "configured"`) and `/api/openapi.json`.
8. **Admin API Keys (`/api-keys`):** Sign in with `ADMIN_PASSWORD`, create a scoped test key, test `POST /api/v1/profile` with and without the key (`200` vs `401`/`403`), and complete the faculty review checklist in [`API_CHECKPOINT.md`](API_CHECKPOINT.md).

---

## 5. Common Beginner Troubleshooting

| Problem | Likely Cause | Simple Fix |
| :--- | :--- | :--- |
| `503` on AI Insights or API Keys | Missing env var on Vercel | Add the missing variable in **Project Settings → Environment Variables**, then click **Redeploy** |
| `413` on external API upload | CSV body > 4.5 MB Vercel Hobby limit | Send smaller CSVs (< 4 MB) to `/api/v1/profile`; large CSVs still work directly in the browser UI |
| `429` from Gemini | Free-tier per-minute quota hit | Wait ~60 seconds and retry |
| Supabase errors after 1 week | Free-tier project paused due to inactivity | Open your Supabase dashboard and click **Resume project** the day before your faculty review |
| Old env var still used after edit | Vercel only applies env changes on new builds | Go to **Deployments** → **⋯** → **Redeploy** |
