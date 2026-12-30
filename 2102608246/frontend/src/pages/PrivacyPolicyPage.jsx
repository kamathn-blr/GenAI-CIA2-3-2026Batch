import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import BrandMark from '../components/BrandMark';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-navy-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-900">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <BrandMark size={32} />
          </Link>
          <Link to="/login" className="btn-secondary px-3 py-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="slate-card space-y-6 p-6 sm:p-10">
          <div className="flex items-start gap-3 border-b border-slate-200 pb-5 dark:border-slate-800">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Privacy Policy
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                SLATE — Group Expense Splitting and Settlement Management Assistant · Last updated: December 20, 2026
              </p>
            </div>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Information We Collect</h2>
            <p>
              When you register or sign in with Google, SLATE collects only the basic account details needed
              to provide the service: your full name, email address, optional profile picture URL, country,
              preferred currency, and time zone. Passwords for email-based accounts are stored strictly as
              salted <code className="font-semibold">scrypt</code> hashes and are never stored in plain text.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Expense &amp; Group Data</h2>
            <p>
              Groups, expenses, participant allocations, and recorded settlement statuses that you create or
              join are stored in our PostgreSQL database strictly to calculate shared balances, simplify group
              repayments, and display analytics. Access is restricted solely to authorized members of each group.
              SLATE does <strong>not</strong> connect to your bank account or execute real money transfers.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">3. Google Sign-In Data</h2>
            <p>
              If you choose <strong>Continue with Google</strong>, SLATE verifies your Google ID token on the
              backend and requests only your basic profile identity (name, verified email address, and profile
              picture). SLATE does not access your Gmail messages, Drive files, contacts, or calendar.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">4. AI Assistant (SLATE AI)</h2>
            <p>
              When you voluntarily send a question to <strong>SLATE AI</strong>, only the relevant, authorized
              summaries from your own groups are sent over HTTPS to the Google Gemini API from our backend
              server to generate explanations. API credentials are never exposed to the browser.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">5. Your Controls &amp; Data Export</h2>
            <p>
              You can update your profile preferences, revoke external API keys, leave settled groups, or
              download a categorized JSON export of your personal account data at any time from{' '}
              <strong>Settings → Export My Data</strong>.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">6. Security</h2>
            <p>
              SLATE uses HTTPS encryption in transit, hashed credentials and API keys at rest, role-based
              group authorization, CORS restrictions, and rate limiting. We do not sell your personal or
              financial data to third parties.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">7. Contact</h2>
            <p>
              For questions or data-deletion requests regarding this application, please contact the project
              administrator via the official SLATE repository at{' '}
              <a
                href="https://github.com/ShauryaJha07/SLATE"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                github.com/ShauryaJha07/SLATE
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
