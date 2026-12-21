# CloudPilot | INR project planner

## Start on Windows
Extract the ZIP into a fresh folder. Open the folder containing package.json in VS Code. Node.js 24 is sufficient. There are no npm packages to install. Open a PowerShell terminal.

If you already have a .env.local, copy it into this folder. Otherwise run these two commands once.

    Copy-Item .env.example .env.local
    notepad .env.local

Paste your Google AI Studio key after GEMINI_API_KEY= and save. Obtain a key at https://aistudio.google.com/apikey. Never put the key in public, a chat, a screenshot or Git. Leave GEMINI_MODEL unchanged unless you need another Gemini model supporting generateContent and JSON schemas. Complete the Supabase setup below before starting the app.

    npm.cmd start

Open the exact URL printed in the terminal. The server starts at http://127.0.0.1:3210 and automatically tries the next port if occupied. Ctrl+C stops the server. Restart after changing the key. Chat works with basic English descriptions even without a key. Local mode uses simple patterns and cannot answer general AI questions. Gemini runs when configured. Refresh clears the project. Only share non-sensitive project descriptions. Gemini receives questions, recent conversation and relevant plan data when you send a message.

## Supabase authentication and project sync

1. Create a Supabase project. Open **SQL Editor**, paste the contents of `supabase/migrations/202612210001_create_cloudpilot_projects.sql`, and run it once. This creates the project table, removes anonymous access, and adds owner-only Row Level Security policies for select, insert, update, and delete.
2. In **Authentication > Providers > Email**, keep email/password enabled and turn on **Confirm email**.
3. In **Authentication > URL Configuration**, set **Site URL** to the deployed site. Add every origin used by the app to **Redirect URLs**, including the exact local URL printed by `npm.cmd start` and the production URL. Verification and password-reset links return to these URLs.
4. In **Project Settings > Data API**, copy the Project URL and public publishable key into `.env.local`:

       SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
       SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

   A legacy `SUPABASE_ANON_KEY` also works. Never put a secret key or `service_role` key in this app. The public key is sent to the browser; data access is enforced by the signed-in user's JWT and the table's RLS policies.
5. Restart the local server after editing `.env.local`.

Users can create an account, verify their email, sign in, resend verification, reset a forgotten password, and set a new password from the recovery link. Saved plans sync requirements, provider choice, assumptions, and recent project conversation across devices. Any projects previously stored by the demo version are uploaded to the verified account on its first successful sign-in and removed from browser storage only after migration succeeds.

## Five-minute demo
1. Enter "I am building an event booking site for 3,000 students per day. Ticket sales get five times the normal traffic. I need background jobs for confirmation emails. Budget ₹20,000 per month."
2. Reply to follow-ups in chat or ask "What does outbound data mean?" Say "estimate" to accept example values for missing details. The overview opens automatically when workload, daily users, budget, storage and monthly outbound data are known. Growth defaults to 40% and peak to 2× when omitted. Review the sample assumptions and edit in chat. The guided form remains optional. The budget is a monthly ceiling.
3. Compare providers and tiers. Open Architecture. Ask Gemini why the database and queue are included. A queue does not include email delivery charges.
4. In What-if analysis increase storage or change peak load. Try manual CPU and RAM overrides for comparison only. Apply demand changes to update the active plan.
5. Open Report. Save as PDF using your browser print dialog or download the nine combinations as CSV.
6. Start a new project and compare a static portfolio with a real-time chat app. Template cards populate example data. Replace example values or start fresh for your own project.

## How it works
The browser in public/app.js collects and validates inputs. api/chat.js sends direct server-side requests to Gemini. Gemini extracts changes, recommends a workload profile and optional services, asks follow-ups and answers questions. Check suggestions before applying. Unsupported projects such as GPU training require separate specialist estimates.

public/model.js uses illustrative INR rates. Demand units are daily users multiplied by workload weight and peak multiplier, divided by 10,000 and rounded up. Tier headroom is 1, 1.3 or 1.7. Server count depends on CPU and memory capacity. High performance has a two-server minimum for dynamic workloads. Each DB unit is a pricing placeholder for six demand units, doubled for high performance. Static hosting uses no DB or app server. The model assumes a 22% outbound cost reduction with CDN and backup space of 25%, 50% or 100% of stored GB. Annual totals use twelve flat months. Forecast growth is linear. Recommendation targets Balanced, High performance for peak multiplier five or above, or Economy for static hosting. If over budget the least expensive option is shown with any shortfall.

These are teaching assumptions, not live rates, benchmarks or deployment guarantees. Review provider calculators, region, backup retention, request volume, taxes and actual load before purchasing. Run node tests.cjs for automated checks using mocked Gemini data.

## Vercel
Use a private Git repository containing this folder's files at its root. Exclude `.env.local`. Import into Vercel as Other, leave build command empty, output directory `public`, and keep `api` at the repository root. Add `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in Vercel environment variables. Deploy, add the final Vercel URL to Supabase's Site URL and Redirect URLs, then redeploy and test signup, verification, password recovery, project save, and project loading from a second browser. Protect the Gemini endpoint or configure usage limits before sharing because authenticated visitors can still consume your Gemini quota.
