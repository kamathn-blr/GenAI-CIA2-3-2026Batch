# SLATE — Database Inspection & Google Sign-In Setup Guide

## 1. Where to See & Access ALL Live Project Data (Supabase)

Your live production database is **PostgreSQL on Supabase**.

1. Go to **`https://supabase.com/dashboard`**.
2. Open your **`SLATE`** project.
3. Click **`Table Editor`** in the left sidebar — you will see all **14 organized tables**:

| Table | What It Stores |
| --- | --- |
| `users` | Accounts (`full_name`, `email`, `auth_provider`, `email_verified`, `country`, `preferred_currency`) — passwords are `scrypt`-hashed |
| `user_preferences` | Timezone, language, theme, notification settings per user |
| `groups` | Groups (`name`, `category`, `default_currency`, `created_by`) |
| `group_members` | Who belongs to each group + role (`owner` / `admin` / `member`) |
| `invitations` | Pending / accepted / revoked email & shareable group invites |
| `expenses` | All expenses with exact integer minor units (`amount_minor`), `currency`, `category`, `split_method`, and historical FX snapshot |
| `expense_participants` | Which members participated in each expense |
| `expense_allocations` | Exact per-person share (`share_minor`), percentage/shares input, and custom labels |
| `settlements` | Recorded payments (`pending`, `completed`, `cancelled`), method, and notes |
| `settlement_records` | Immutable audit trail of every settlement action |
| `api_keys` | Developer API keys (only HMAC-SHA256 hash + prefix, scopes, usage count, revocation) |
| `activity_logs` | Chronological group event history |
| `notifications` | In-app notifications and read/unread state |
| `exchange_rate_cache` | Cached verified live FX rates and fetch timestamps |

### Bonus: Easy Human-Readable Summary Views
Open **Supabase → `SQL Editor` → New Query**, paste the contents of [backend/docs/supabase_views.sql](../backend/docs/supabase_views.sql), and click **Run**.

Now **Table Editor** also shows **5 clean summary views**:
- `v_user_accounts` — users + auth provider (`email` / `google`) + verified flag + timezone
- `v_group_overview` — groups + owner + member count + expense count
- `v_expenses_detailed` — readable decimal amounts (not minor units), category, payer, FX rate
- `v_spending_by_category` — total spending grouped by group, currency, and category
- `v_settlements_detailed` — who paid whom, decimal amount, status, and payment method

### Export Your Own Data Inside SLATE
Any logged-in user can go to **Settings → Export My Data → Download JSON Backup** (`GET /api/users/me/export`) to download only their own categorized profile, groups, expenses, allocations, and settlements (zero passwords or secrets).

---

## 2. How to Enable Real "Continue with Google" Login (5 Minutes, Free)

SLATE's backend and frontend already support **Google Identity Services OAuth 2.0** cryptographically — it just needs your free **Google OAuth Web Client ID**.

1. Go to **`https://console.cloud.google.com/apis/credentials`**.
2. Click **`Create Credentials`** → **`OAuth client ID`** *(if prompted, set up the OAuth Consent Screen first as **External**, fill in App Name = `SLATE` and your email, and save)*.
3. Choose:
   - **Application type:** `Web application`
   - **Name:** `SLATE Web`
   - **Authorized JavaScript origins** (add both):
     - `https://slate-split.vercel.app`
     - `http://localhost:5173`
4. Click **`Create`** and copy the **Client ID** (looks like `1234567890-abcdef.apps.googleusercontent.com` — **you do NOT need the Client Secret**).
5. Add that Client ID in **Render → `SLATE` → `Environment`**:
   - **Key:** `GOOGLE_CLIENT_ID`
   - **Value:** `1234567890-abcdef.apps.googleusercontent.com`
   - Click **`Save Changes`**.

*(That's it! SLATE's frontend automatically fetches the enabled Client ID from `GET /api/auth/providers`, so the official **Continue with Google** button automatically appears on both **Login** and **Register** pages with zero Vercel rebuild needed!)*
