# Smriti — Digital Diary & Personal Activity Summarisation Assistant

**Smriti** is a 100% local-first Generative AI personal journaling and activity-summarisation web application built for a university Generative AI CIA project. It pairs a **"Warm Dusk Editorial"** aesthetic (`#0F1115` obsidian slate, `#171A21` cards, `#F5B742` amber accent, `#4ECDC4` sage teal, `Instrument Serif` + `Inter` + `JetBrains Mono`) with a **Three-Zone Split Editorial + Bento Dashboard** layout and installable **PWA** support.

---

## ✨ Key Features

- **Privacy-First Per-User Accounts & Guest Demo Mode**
  - Clean Sign In / Create Account screen with client-side **salted SHA-256 password hashing** via the browser Web Crypto API (`src/utils/auth.js`).
  - One-click **"Try as Guest / Demo User (6 Sample Entries)"** for instant evaluation.
  - Strict per-user `localStorage` isolation so multiple users on the same browser never see each other's entries, drafts, summaries, or API keys.

- **Voice-First Capture & Auto-Saved Drafts**
  - Prominent **Start Voice Entry** bar using the Web Speech API with a pulsing amber waveform, live interim transcript preview, and automatic punctuation/filler-word cleanup (`cleanVoiceTranscript`), plus a **Voice Transcript Cleaner** fallback modal.
  - Continuous per-user draft auto-saving (`smriti_user_<id>_draft`) with a `"Draft saved"` indicator so refreshing never loses in-progress writing.
  - One-click **Try Sample Raw Dump** button in Today's Entry for instant testing.

- **Automatic Focus Detection & Live Mood Signals**
  - Automatically infers focus areas (`Coding`, `Study`, `Fitness`, `Social`, `Idea`, `Reflection`) in real time as you type and during AI summarisation, with optional one-click manual overrides.

- **Instant AI Summarisation & Raw → Distilled Comparison**
  - Transforms messy raw notes or voice dumps into a **2-Line TL;DR**, **Mood & Energy Score (1–10)**, **Auto-generated Tags**, **Wins**, **Learnings**, interactive **Pending Tasks**, and a contextual **AI Follow-Up Reflection Prompt**.
  - Includes an **AI Distilled | Raw Entry** toggle in the AI Companion drawer and a **Side-by-Side | Raw | Distilled** comparison view in the Activity Timeline.

- **Time-of-Day Activity Timeline**
  - Automatically stamps entries with `HH:MM AM/PM` and groups them chronologically into **Morning** (`05:00 AM – 11:59 AM`), **Afternoon** (`12:00 PM – 05:59 PM`), and **Night** (`06:00 PM – 04:59 AM`) zones.

- **Bento Analytics & Grounded "Ask My Diary" RAG**
  - Asymmetric Bento Grid featuring a **7-Day Executive Summary**, **Time-Distribution Donut Chart** (Recharts), **14-Day Mood & Energy Trend Line Chart** (Recharts), and **7-Day Normalized Habits & Streaks**.
  - Natural-language **Ask My Diary** Q&A returns clickable grounded citation chips (e.g., `[Dec 18 · Night]`) that jump directly to and highlight that entry on the Activity Timeline.

- **Weekly Digest, Backup & PWA**
  - One-click **Weekly Digest** synthesis exportable as **Markdown (`.md`)** or **Print / Save as PDF** (`@media print` light-paper editorial layout).
  - Scoped **Export My Data (`.json`)** and **Import Backup (`.json`)** in Settings.
  - Installable **PWA** via `public/manifest.json` and `public/sw.js`.

---

## 🏗️ Architecture Summary

### 1. Local-First Per-User Storage Design
All state is persisted locally in the browser's `localStorage` with zero external backend dependencies:
- `smriti_users_v1` — Registered user profiles (`id`, `name`, `email`, `salt`, `passwordHash`)
- `smriti_session_v1` — Active user session
- `smriti_user_<userId>_entries` — User-scoped diary entries and AI summaries
- `smriti_user_<userId>_settings` — User preferences, AI mode, and personal Gemini API key
- `smriti_user_<userId>_weekly_digest` — Compiled 7-day editorial digest
- `smriti_user_<userId>_draft` — Auto-saved in-progress editor draft

### 2. Dual-Mode AI Engine (`src/services/aiEngine.js`)
Smriti is engineered so live classroom evaluations never fail due to Wi-Fi or API quota limits:

| Mode | How It Works | When to Use |
| :--- | :--- | :--- |
| **Smart Demo Mode (Default)** | Deterministic NLP heuristics, focus detection, sentiment/energy scoring (1–10), task/learning/follow-up extraction, voice cleanup, and keyword+intent RAG retrieval running 100% in-browser. | Classroom demos, offline testing, instant evaluation. |
| **Gemini Live Mode** | Calls the Google Gemini REST API (`gemini-2.5-flash`, `gemini-2.5-pro`, or `gemini-2.0-flash`) directly from the browser using your locally stored API key. | Live Gen AI inference with your own Gemini API key. |

To switch to **Gemini Live Mode**, open **Settings** (or click the **Demo Mode Active** badge in the top bar), select **Gemini Live Mode**, and paste your Gemini API key.

### 3. Keyboard Shortcuts
| Shortcut | Action |
| :--- | :--- |
| `Ctrl / Cmd + Enter` | Generate AI Daily Summary on Today's Entry |
| `Ctrl / Cmd + K` | Jump directly to **Search & Memory** |

---

## 📁 Project Structure

```text
├── public/
│   ├── icon.svg               # Smriti vector app icon
│   ├── manifest.json          # PWA web app manifest
│   └── sw.js                  # Service worker for offline caching
├── src/
│   ├── components/
│   │   ├── AISummariesView.jsx    # Weekly Digest & daily summary cards (.md / PDF)
│   │   ├── ActivityTimeline.jsx   # Morning/Afternoon/Night zones & Raw->Distilled diff
│   │   ├── AuthScreen.jsx         # Sign In, Create Account & Guest Demo entry
│   │   ├── BentoDashboard.jsx     # 7-Day Executive Summary, Recharts & Ask My Diary
│   │   ├── CompanionDrawer.jsx    # Frosted-glass AI sidebar & follow-up prompt
│   │   ├── NavRail.jsx            # Responsive navigation rail & user session badge
│   │   ├── SearchMemoryView.jsx   # RAG Q&A, keyword search & tag filtering
│   │   ├── SettingsView.jsx       # Dual-Mode AI config, prompt & JSON backup/restore
│   │   └── WritingDesk.jsx        # Voice-first editor, auto-focus chips & draft telemetry
│   ├── data/
│   │   └── seedEntries.js         # 6 realistic seed entries & time-zone helpers
│   ├── services/
│   │   └── aiEngine.js            # Dual-Mode AI engine (Smart Demo + Gemini REST API)
│   ├── utils/
│   │   ├── auth.js                # Web Crypto salted SHA-256 authentication
│   │   └── storage.js             # Per-user isolated localStorage persistence
│   ├── App.jsx                    # Main app shell, session routing & shortcuts
│   ├── index.css                  # Warm Dusk Editorial theme, shimmer & print CSS
│   └── main.jsx                   # React mount & production SW registration
├── index.html
├── package.json
└── vite.config.js
```

---

## 🛠️ Tech Stack

- **Frontend**: React 19 + Vite 8
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) with `Instrument Serif`, `Inter`, and `JetBrains Mono`
- **Animations & Icons**: Framer Motion + Lucide React
- **Charts**: Recharts
- **Auth & Storage**: Web Crypto API (`SHA-256`) + Browser `localStorage`

---

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run linter
npm run lint

# Build for production
npm run build
```
