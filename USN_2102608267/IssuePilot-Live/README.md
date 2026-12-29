# IssuePilot AI

The Node server serves the bundled frontend and the GitHub and Gemini API routes from one URL.

## GitHub issue analysis and automatic clarification

IssuePilot uses Generative AI to triage GitHub issues. Open an issue URL, analyze the open issues in a public repository, or paste a manual report. Each analysis assigns a category and priority, summarizes the problem, and surfaces **Missing information** and **Clarification questions** when the report needs more context. Common gaps include reproduction steps, runtime and browser versions, and exact error messages or logs.

Use **AI Copilot** to ask follow-up questions about a selected issue. The **Dashboard** shows issue counts and trends, and **Classification History** keeps prior analyses in this browser. When you sign in to Supabase, that history also syncs to your account. Clarification questions are available in IssuePilot for review and sharing.

## Run locally

1. Extract the ZIP and open the `IssuePilot-Live` folder in VS Code. Use Node.js 22 or 24.
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` in that file. The key is used by the server. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to enable account-based history sync. The publishable key is public client configuration; never put a Supabase secret/service-role key in this file or frontend build variables. For public GitHub issues, leave `GITHUB_TOKEN` blank.
3. In the project folder, run `npm.cmd start` on Windows or `npm start` on macOS or Linux.
4. Visit http://localhost:8787/. Paste an issue URL and click **Analyze issue**, or paste a repository URL and click **Analyze repository**.
5. Review a proposed fix, verification steps, and any clarification questions in the analysis. The assistant can also answer follow-up questions.

The repository analysis scans each page of open issues and filters out pull requests. Analysis history stays available in your browser and syncs to Supabase after sign-in when the migration is applied. Fixes are proposals for review.

## Supabase history sync

1. In the Supabase SQL Editor for your existing project, run `supabase/migrations/20261229000000_issue_analyses.sql` once. It creates the analysis table, index, grants, and owner-scoped RLS policies. It does not create Auth users or Storage buckets.
2. Enable Email in Supabase Authentication providers. Add the app’s local URL and deployed frontend URL to Authentication URL Configuration’s redirect allow list. Magic links return to the current IssuePilot page.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on the Node API service (Render for the documented deployment). `/api/supabase-config` returns only these public client settings to the browser. Never set a Supabase secret/service-role key for this integration.
4. Run `npm install` and `npm start`. Use the **Sync history** control at the bottom-right of the app, enter an email, and follow the emailed sign-in link. Existing non-demo analysis history is merged with the account history and then synchronized. Signing out leaves browser-local history available.

If the migration is not applied or Supabase is unavailable, IssuePilot continues using its existing browser-local history and displays a sync status message.

If the site asks you to set up Gemini, check `.env` and restart the server. A configured badge confirms that the server found a key. A successful analysis confirms Gemini accepted the key and model. If the model is unavailable to your account, set `GEMINI_MODEL` to an available model that supports structured output.

## Explain issues and generate revised source

- **Analyze repository** generates an explanation and a proposed fix or clarification questions for each open issue. Review successful analyses in **Classification History**. The batch skips individual failures and stops if the AI service hits a quota or configuration error.
- Each result shows the reported problem, clarification questions, proposed solution and verification steps.
- For a specific issue, paste the affected file or snippet into **Generate revised code**. The app sends the pasted source to Gemini with the issue context. You can copy or download a proposed revision when the information supports it. If key facts are missing, answer the clarification questions or supply the required source before retrying.
- Review the proposal and run the suggested tests before applying it. Generating a proposal does not change repository files or verify that a fix works.

## Auto-correct one GitHub issue

Paste a public GitHub issue URL, select **Find issues**, and click **Analyze issue**. If the issue is classified as a bug, scroll to **Correct this GitHub bug** and click **Auto-correct this issue**. IssuePilot fetches the repository snapshot and tries a targeted correction for that issue. Download **After** if source changed, or check the correction report if more information is needed. The output is also available under **Dashboard → Repository versions · Before & After**. Verify the changes with the issue reproduction and the repository tests.

## Auto-correct open repository issues

1. On **Analyze Issue**, enter a public GitHub repository URL and click **Analyze repository**. IssuePilot lists the reported errors, possible causes, suggested fixes and clarification questions.
2. Click **Auto-correct analyzed bugs** on the same page. IssuePilot downloads a snapshot of the repository's default branch. Gemini sees the issue text, a shortlist of paths, and the selected source file when it proposes a correction.
3. Download **After** for the revised source repository, **Before** for the original snapshot, and **Download correction report** for each attempted bug correction. IssuePilot creates After when a file changes. The report marks issues that need clarification, fail, or remain pending when the provider stops the run.
4. Review the revisions and check the repository's tests before using the After version. IssuePilot writes the changes to a separate ZIP. Open a pull request yourself if you want to propose the revisions on GitHub.

The automatic flow targets ordinary bug fixes that can be made confidently in one eligible source file. It records feature requests, ambiguous bugs, and fixes that need more context in the report. Large repositories remain subject to the archive limits below. Batch runs can consume Gemini quota and may take several minutes. Keep the dashboard open until it reports completion.

## Repository versions

1. Analyze the issues for your repository. Open **Dashboard → Repository versions · Before & After**.
2. Choose the analyzed repository and upload the matching source ZIP, such as GitHub's Download ZIP archive. Use an archive of up to 25 MB, up to 60 MB expanded, and at most 5,000 entries.
3. Check the suggested paths and select one affected file per issue. Supported source files must be UTF-8 text up to 60 KB. Only selected source files are submitted to Gemini for repair.
4. Choose **Create After version**. Changes to the same file are combined sequentially. Download Before, After, and the issue report. When no file changes, only Before and the report are available.
5. Run the repository's tests on the extracted After copy before considering a fix verified. ZIP repacking can change file permissions and metadata. This workflow is intended for ordinary source files.

Version pairs are stored in this browser's IndexedDB for this site. Dashboard reset clears analysis history separately. Download a backup before clearing site data or changing browsers. To remove an individual pair, open it under Saved versions and choose Delete saved version.

## Verify an After copy with npm

1. Open a saved version and compare each revised file under **Review proposed changes**.
2. Extract **Download After**. In a terminal, open the extracted repository folder containing its `package.json`. Review its test script and install its dependencies as usual.
3. Run `node "C:\path\to\IssuePilot-Live\verify-after.cjs"`, substituting the actual path to the verifier in IssuePilot. It runs the extracted repository's existing `npm test` and saves `issuepilot-test-report.json` in the current folder.
4. Open the same version in IssuePilot and select that JSON under **Import test report**. The attached report and its pass or fail result are saved with the version in the browser. Review the output before sharing it.
