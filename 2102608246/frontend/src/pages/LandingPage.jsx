import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Globe2,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Moon,
  Scale,
  Sparkles,
  Sun,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../lib/format';

const DEMO_PEOPLE = [
  { id: 'aarav', name: 'Aarav', weight: 2 },
  { id: 'diya', name: 'Diya', weight: 1 },
  { id: 'kabir', name: 'Kabir', weight: 1 },
  { id: 'meera', name: 'Meera', weight: 1 },
];

const FEATURES = [
  {
    icon: Scale,
    title: 'Exact minor-unit math',
    desc: 'Split equally, by percentage, exact amounts, weighted shares, or custom labels — zero floating-point drift.',
  },
  {
    icon: Layers,
    title: 'Smart debt simplification',
    desc: 'Turns tangled group IOUs into the fewest possible settlement payments with full zero-sum proof.',
  },
  {
    icon: Globe2,
    title: 'INR default, 40+ currencies',
    desc: 'Built for rupees first with verified live exchange-rate snapshots whenever trips cross borders.',
  },
  {
    icon: Sparkles,
    title: 'Grounded AI assistant',
    desc: 'Ask natural questions about balances, categories, and settlements backed strictly by your real ledger.',
  },
  {
    icon: KeyRound,
    title: 'REST API & scoped keys',
    desc: '48 documented OpenAPI endpoints with hashed, revocable X-API-Key access for external integrations.',
  },
  {
    icon: Lock,
    title: 'Privacy & consent-first',
    desc: 'Every group invite requires explicit Accept or Decline, protected by scrypt hashing and strict isolation.',
  },
];

function InteractiveSplitPreview() {
  const [rawAmount, setRawAmount] = useState('2400');
  const [selected, setSelected] = useState(['aarav', 'diya', 'kabir']);
  const [mode, setMode] = useState('equal'); // 'equal' | 'shares'

  const togglePerson = (id) => {
    setSelected((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const calculation = useMemo(() => {
    const num = Math.max(0, Number.parseFloat(String(rawAmount).replace(/[^0-9.]/g, '')) || 0);
    const totalPaise = Math.round(num * 100);
    const active = DEMO_PEOPLE.filter((p) => selected.includes(p.id));
    if (!active.length || totalPaise === 0) {
      return { totalPaise: 0, rows: active.map((p) => ({ ...p, paise: 0, shareLabel: '0' })) };
    }
    const weights = active.map((p) => (mode === 'shares' ? p.weight : 1));
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const rawShares = weights.map((w) => (totalPaise * w) / weightSum);
    const floored = rawShares.map((s) => Math.floor(s));
    let remainder = totalPaise - floored.reduce((a, b) => a + b, 0);
    // Largest-remainder distribution guarantees exact sum
    const order = rawShares
      .map((s, idx) => ({ idx, frac: s - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < remainder; i += 1) {
      floored[order[i % order.length].idx] += 1;
    }
    return {
      totalPaise,
      rows: active.map((p, i) => ({
        ...p,
        paise: floored[i],
        shareLabel: mode === 'shares' ? `${p.weight}x` : '1/n',
      })),
    };
  }, [rawAmount, selected, mode]);

  return (
    <div className="rounded-xl border border-[#E5E5E2] bg-white p-5 shadow-card sm:p-6 dark:border-[#26262A] dark:bg-[#161618]">
      <div className="flex items-center justify-between border-b border-[#EFEFEB] pb-4 dark:border-[#242428]">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Live split calculator
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#111111] dark:text-white">
            Try editing the bill
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#E5E5E2] bg-[#F7F7F5] p-0.5 dark:border-[#2A2A2F] dark:bg-[#111113]">
          {['equal', 'shares'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                mode === m
                  ? 'bg-white text-[#111111] shadow-sm dark:bg-[#26262A] dark:text-white'
                  : 'text-neutral-500 hover:text-[#111111] dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              {m === 'equal' ? 'Equal' : 'Weighted'}
            </button>
          ))}
        </div>
      </div>

      {/* Amount input */}
      <div className="mt-4">
        <label className="slate-label" htmlFor="demo-bill-amount">
          Bill total (INR)
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-2 text-sm font-medium text-neutral-400">
            ₹
          </span>
          <input
            id="demo-bill-amount"
            type="number"
            min="0"
            step="1"
            value={rawAmount}
            onChange={(e) => setRawAmount(e.target.value)}
            className="slate-input tabular-nums pl-7 text-base font-semibold"
            placeholder="2400"
          />
        </div>
      </div>

      {/* Member selector */}
      <div className="mt-4">
        <p className="slate-label">Split between</p>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_PEOPLE.map((person) => {
            const active = selected.includes(person.id);
            return (
              <button
                key={person.id}
                type="button"
                onClick={() => togglePerson(person.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#111111] bg-[#111111] text-white dark:border-[#F4F4F5] dark:bg-[#F4F4F5] dark:text-[#111111]'
                    : 'border-[#DCDCD8] bg-white text-neutral-600 hover:bg-[#F5F5F3] dark:border-[#2E2E33] dark:bg-[#111113] dark:text-neutral-400 dark:hover:bg-[#1C1C1F]'
                }`}
              >
                {person.name}
                {mode === 'shares' && active && (
                  <span className="ml-1 opacity-70">({person.weight}x)</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Breakdown rows */}
      <div className="mt-5 divide-y divide-[#EFEFEB] border-y border-[#EFEFEB] dark:divide-[#242428] dark:border-[#242428]">
        {calculation.rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between py-2.5 text-sm">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2F2EE] text-[10px] font-semibold text-[#111111] dark:bg-[#242428] dark:text-neutral-200">
                {row.name[0]}
              </span>
              <span className="font-medium text-[#111111] dark:text-neutral-100">{row.name}</span>
              <span className="text-[11px] text-neutral-400">{row.shareLabel}</span>
            </div>
            <span className="tabular-nums font-medium text-[#111111] dark:text-white">
              {formatCurrency(row.paise / 100, 'INR')}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-3.5 flex items-center justify-between text-xs">
        <span className="font-medium text-[#15803D] dark:text-[#4ADE80]">
          Reconciled · ₹0.00 rounding drift
        </span>
        <span className="tabular-nums font-semibold text-neutral-600 dark:text-neutral-300">
          Sum: {formatCurrency(calculation.totalPaise / 100, 'INR')}
        </span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { mode, setMode } = useTheme();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111] dark:bg-[#0E0E10] dark:text-[#F4F4F5]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E2] bg-[#F7F7F5]/90 backdrop-blur-md dark:border-[#232327] dark:bg-[#0E0E10]/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark size={28} />
          <div className="flex items-center gap-2.5">
            <div
              className="hidden items-center gap-0.5 rounded-lg border border-[#E2E2DD] bg-white p-0.5 sm:inline-flex dark:border-[#28282C] dark:bg-[#161618]"
              role="group"
              aria-label="Color theme"
            >
              {[
                { id: 'light', icon: Sun, title: 'Light mode' },
                { id: 'dark', icon: Moon, title: 'Dark mode' },
                { id: 'system', icon: Monitor, title: 'System mode' },
              ].map((opt) => {
                const OptIcon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    title={opt.title}
                    aria-label={opt.title}
                    className={`rounded-md p-1.5 transition-colors ${
                      mode === opt.id
                        ? 'bg-[#F0F0EC] text-[#111111] dark:bg-[#2A2A2F] dark:text-white'
                        : 'text-neutral-400 hover:text-[#111111] dark:hover:text-white'
                    }`}
                  >
                    <OptIcon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn-primary py-1.5 text-xs">
                Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-1.5 text-sm font-medium text-neutral-600 transition-colors hover:text-[#111111] dark:text-neutral-300 dark:hover:text-white"
                >
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary py-1.5 text-sm">
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Split Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
              Group Expense Ledger
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em] text-[#111111] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.06] dark:text-white">
              Split bills cleanly.
              <br />
              Settle in fewer transfers.
            </h1>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-400">
              Track shared trips, flats, and dinners with exact rupee math, automatic debt
              simplification, consent-based group invites, and a grounded AI assistant.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="btn-primary px-5 py-2.5 text-sm"
              >
                {isAuthenticated ? 'Open workspace' : 'Create free account'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="btn-secondary px-5 py-2.5 text-sm">
                Sign in
              </Link>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E5E5E2] pt-6 text-xs text-neutral-500 dark:border-[#242428] dark:text-neutral-400">
              <span>Zero rounding drift</span>
              <span className="h-1 w-1 rounded-full bg-neutral-300 dark:bg-neutral-700" />
              <span>INR default · 40+ currencies</span>
              <span className="h-1 w-1 rounded-full bg-neutral-300 dark:bg-neutral-700" />
              <span>48 REST API endpoints</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <InteractiveSplitPreview />
          </div>
        </div>
      </section>

      {/* Feature index — calm hairline grid, no card soup */}
      <section className="border-t border-[#E5E5E2] bg-white py-16 dark:border-[#232327] dark:bg-[#111113]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-xl">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
              Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-[#111111] sm:text-3xl dark:text-white">
              Built like a real ledger, not a spreadsheet.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-x-8 gap-y-10 border-t border-[#E5E5E2] pt-10 md:grid-cols-2 lg:grid-cols-3 dark:border-[#242428]">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title}>
                  <Icon className="h-5 w-5 stroke-[1.75] text-[#111111] dark:text-[#F4F4F5]" />
                  <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.01em] text-[#111111] dark:text-white">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E5E2] bg-[#F7F7F5] py-7 dark:border-[#232327] dark:bg-[#0E0E10]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-neutral-500 sm:flex-row sm:px-6 lg:px-8 dark:text-neutral-400">
          <div className="flex items-center gap-2.5">
            <BrandMark size={22} />
            <span>· Split Fair. Settle Smart.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/privacy" className="hover:text-[#111111] dark:hover:text-white">
              Privacy
            </Link>
            <Link to="/login" className="hover:text-[#111111] dark:hover:text-white">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#111111] dark:hover:text-white">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
