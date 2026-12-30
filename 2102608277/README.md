# CloudPilot — Cloud Infrastructure Resource Planning and Cost Estimation Assistant

CloudPilot is an AI-assisted web application that helps users translate a project idea into an initial cloud infrastructure plan. It collects workload requirements in plain language or through a guided form, estimates the resources the application may need, compares illustrative costs across AWS, Microsoft Azure, and Google Cloud, and recommends an option based on the user's workload and monthly budget.

The application is intended for early planning, learning, and provider comparison. It does not use live provider prices and should not be treated as a production sizing guarantee or a final purchasing quote.

## Project objective

Cloud infrastructure planning can be difficult for beginners because it requires decisions about compute, databases, storage, networking, scaling, reliability, and cost. CloudPilot brings these decisions into one guided workspace. A user describes the proposed application, supplies expected usage and budget information, and receives a transparent estimate with architecture guidance and alternatives.

## Key features

- **AI-assisted requirement gathering:** Gemini interprets natural-language project descriptions, extracts planning inputs, decides whether a project-specific follow-up is essential, and explains cloud concepts in beginner-friendly language. It can proceed with clearly disclosed estimates when an unknown is not important enough to ask about.
- **Guided planning fallback:** The application can collect and validate requirements through a structured form even when Gemini is not configured.
- **Multiple workload profiles:** Supports web applications, online stores, static websites, media streaming, data analytics, and real-time chat applications.
- **Resource estimation:** Calculates suggested server count, vCPU, RAM, database capacity, object storage, backup space, outbound data, load balancing, firewall, CDN, cache, and queue requirements.
- **Multi-cloud comparison:** Produces Economy, Balanced, and High Performance estimates for AWS, Microsoft Azure, and Google Cloud, giving nine combinations for each project.
- **Budget-aware recommendations:** Selects an option based on workload type, peak demand, and monthly budget, and shows the shortfall when no option fits the budget.
- **What-if analysis:** Lets users change demand assumptions or manually compare CPU, RAM, and server-count scenarios before applying them to the active plan.
- **Complete project reports:** Includes project requirements, planning assumptions, recommended architecture and mapped services, security guidance, itemized costs, all provider and tier comparisons, growth forecasts, savings ideas, and the available project conversation. Export as PDF through the browser print dialog, Word-compatible DOC, or CSV.
- **Secure project workspace:** Supabase email authentication and Row Level Security allow users to save, reopen, update, and delete only their own projects.

## Planning inputs and outputs

CloudPilot uses the following inputs:

- Workload or application type
- Daily active users
- Stored data in GB
- Monthly outbound data in GB
- Monthly budget in INR
- Expected annual growth
- Peak-load multiplier
- Optional CDN, shared cache, and background queue requirements

For each plan, CloudPilot returns a proposed architecture, estimated resource quantities, provider and service mapping, itemized monthly costs, annual cost, budget status, assumptions, and scaling considerations.

## Technology stack

- **Frontend:** HTML, CSS, and vanilla JavaScript
- **Backend:** Node.js serverless API handlers
- **AI assistant:** Google Gemini `generateContent` API with structured JSON responses
- **Authentication and storage:** Supabase Auth and PostgreSQL with Row Level Security
- **Deployment target:** Vercel
- **Testing:** Node.js built-in test runner with mocked AI responses

## Start on Windows
Extract the ZIP into a fresh folder. Open the folder containing package.json in VS Code. Node.js 24 is sufficient. There are no npm packages to install. Open a PowerShell terminal.

Create a `.env.local` file in the project folder:

    notepad .env.local

Add the following configuration and replace the placeholder values:

    GEMINI_API_KEY=YOUR_GEMINI_API_KEY
    GEMINI_MODEL=gemini-3.1-flash-lite
    SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
    SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY

Obtain a Gemini key from https://aistudio.google.com/apikey. Never put keys in a public repository, chat, screenshot, or committed file. Leave `GEMINI_MODEL` unchanged unless you need another Gemini model that supports `generateContent` and JSON schemas. Complete the Supabase setup below before starting the app.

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
2. Reply to any project-specific follow-up or ask "What does outbound data mean?" Gemini decides whether it needs more context for this workload. Say "estimate" to accept clearly labeled values for anything else it can safely assume. Review assumptions and edit them in chat. The guided form remains optional. The budget is a monthly ceiling.
3. Compare providers and tiers. Open Architecture. Ask Gemini why the database and queue are included. A queue does not include email delivery charges.
4. In What-if analysis increase storage or change peak load. Try manual CPU and RAM overrides for comparison only. Apply demand changes to update the active plan.
5. Open Report. Save as PDF through your browser print dialog, download a Word-compatible DOC, or download the nine combinations as CSV.
6. Start a new project and compare a static portfolio with a real-time chat app. Template cards populate example data. Replace example values or start fresh for your own project.

## How it works
The browser in public/app.js collects and validates inputs and prepares complete project reports. api/chat.js sends direct server-side requests to Gemini. Gemini extracts changes, recommends a workload profile and optional services, decides when a project-specific follow-up is necessary, and answers questions. Check suggestions before applying. Unsupported components such as GPU training require separate specialist estimates.

public/model.js uses illustrative INR rates. Demand units are daily users multiplied by workload weight and peak multiplier, divided by 10,000 and rounded up. Tier headroom is 1, 1.3 or 1.7. Server count depends on CPU and memory capacity. High performance has a two-server minimum for dynamic workloads. Each DB unit is a pricing placeholder for six demand units, doubled for high performance. Static hosting uses no DB or app server. The model assumes a 22% outbound cost reduction with CDN and backup space of 25%, 50% or 100% of stored GB. Annual totals use twelve flat months. Forecast growth is linear. Recommendation targets Balanced, High performance for peak multiplier five or above, or Economy for static hosting. If over budget the least expensive option is shown with any shortfall.

These are teaching assumptions, not live rates, benchmarks or deployment guarantees. Review provider calculators, region, backup retention, request volume, taxes and actual load before purchasing. Run node tests.cjs for automated checks using mocked Gemini data.

## Vercel
Use a private Git repository containing this folder's files at its root. Exclude `.env.local`. Import into Vercel as Other, leave build command empty, output directory `public`, and keep `api` at the repository root. Add `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` in Vercel environment variables. Deploy, add the final Vercel URL to Supabase's Site URL and Redirect URLs, then redeploy and test signup, verification, password recovery, project save, and project loading from a second browser. Protect the Gemini endpoint or configure usage limits before sharing because authenticated visitors can still consume your Gemini quota.
