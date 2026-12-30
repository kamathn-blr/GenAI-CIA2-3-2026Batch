import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'framer-motion';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Menu,
  Moon,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AuthActionError, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { PREMIUM_EASE } from '../components/MotionPrimitives';

interface CodeToken {
  text: string;
  tone?: 'keyword' | 'fn' | 'type' | 'string' | 'plain' | 'punct';
}

interface ShowcaseItem {
  id: string;
  index: string;
  name: string;
  category: string;
  confidence: number;
  language: string;
  lines: CodeToken[][];
  nodes: { from: string; to: string; relation: string };
}

const SHOWCASE_ITEMS: ShowcaseItem[] = [
  {
    id: 'observer',
    index: '01',
    name: 'Observer',
    category: 'Behavioral',
    confidence: 96,
    language: 'Python',
    lines: [
      [
        { text: 'def ', tone: 'keyword' },
        { text: 'upload', tone: 'fn' },
        { text: '(self, title):', tone: 'punct' },
      ],
      [
        { text: '    for ', tone: 'keyword' },
        { text: 'user ', tone: 'plain' },
        { text: 'in ', tone: 'keyword' },
        { text: 'self.subs:', tone: 'plain' },
      ],
      [
        { text: '        user.', tone: 'plain' },
        { text: 'notify', tone: 'fn' },
        { text: '(title)', tone: 'punct' },
      ],
    ],
    nodes: { from: 'Channel', to: 'Subscriber', relation: 'notifies' },
  },
  {
    id: 'singleton',
    index: '02',
    name: 'Singleton',
    category: 'Creational',
    confidence: 94,
    language: 'JavaScript',
    lines: [
      [
        { text: 'static ', tone: 'keyword' },
        { text: 'getInstance', tone: 'fn' },
        { text: '() {', tone: 'punct' },
      ],
      [
        { text: '  if ', tone: 'keyword' },
        { text: '(!this.inst) this.inst = ', tone: 'plain' },
        { text: 'new ', tone: 'keyword' },
        { text: 'Config', tone: 'type' },
        { text: '();', tone: 'punct' },
      ],
      [
        { text: '  return ', tone: 'keyword' },
        { text: 'this.inst;', tone: 'plain' },
      ],
      [{ text: '}', tone: 'punct' }],
    ],
    nodes: { from: 'App', to: 'Config', relation: 'shares' },
  },
  {
    id: 'factory',
    index: '03',
    name: 'Factory Method',
    category: 'Creational',
    confidence: 92,
    language: 'Java',
    lines: [
      [
        { text: 'Notifier ', tone: 'type' },
        { text: 'create', tone: 'fn' },
        { text: '(String kind) {', tone: 'punct' },
      ],
      [
        { text: '  return ', tone: 'keyword' },
        { text: 'kind.equals(', tone: 'plain' },
        { text: '"sms"', tone: 'string' },
        { text: ')', tone: 'punct' },
      ],
      [
        { text: '    ? ', tone: 'punct' },
        { text: 'new ', tone: 'keyword' },
        { text: 'Sms', tone: 'type' },
        { text: '() : ', tone: 'punct' },
        { text: 'new ', tone: 'keyword' },
        { text: 'Email', tone: 'type' },
        { text: '();', tone: 'punct' },
      ],
      [{ text: '}', tone: 'punct' }],
    ],
    nodes: { from: 'Factory', to: 'Notifier', relation: 'creates' },
  },
];

const TOKEN_CLASSES: Record<NonNullable<CodeToken['tone']>, string> = {
  keyword: 'text-[#a796ff]',
  fn: 'text-[#dcd5ff]',
  type: 'text-amber-300',
  string: 'text-emerald-300',
  plain: 'text-[#e8e9f8]',
  punct: 'text-[#7f82a0]',
};

const AUTO_ADVANCE_MS = 4800;

type AuthMode = 'login' | 'register';

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function BrandGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <path d="M14 17.5h7" />
      <path d="M17.5 14v7" />
    </svg>
  );
}

function CornerCrosshair({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute z-10 h-3.5 w-3.5 text-neutral-400/80 dark:text-neutral-600 ${className}`}
    >
      <svg viewBox="0 0 14 14" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M7 0v14M0 7h14" />
      </svg>
    </span>
  );
}

function FamilyGlyphs() {
  return (
    <div className="flex items-center justify-center gap-7" aria-hidden="true">
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className="text-[#6d4aff]/85 dark:text-[#b7a9ff]/85"
      >
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.75">
          <rect x="3" y="13" width="9" height="9" rx="2" />
          <rect x="9.5" y="9" width="9" height="9" rx="2" />
          <rect x="16" y="5" width="9" height="9" rx="2" />
        </svg>
      </motion.div>

      <span className="h-3.5 w-px bg-[var(--rule-hairline)]" />

      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className="text-cyan-600/85 dark:text-cyan-300/85"
      >
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.75">
          <circle cx="7" cy="8" r="3.5" />
          <circle cx="21" cy="8" r="3.5" />
          <circle cx="14" cy="21" r="3.5" />
          <path d="M10 9.5L12.5 18M18 9.5L15.5 18M10.5 8h7" />
        </svg>
      </motion.div>

      <span className="h-3.5 w-px bg-[var(--rule-hairline)]" />

      <motion.div
        whileHover={{ y: -2 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        className="text-amber-600/85 dark:text-amber-300/85"
      >
        <svg width="20" height="20" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.75">
          <circle cx="6" cy="14" r="3" />
          <circle cx="22" cy="7" r="2.5" />
          <circle cx="22" cy="14" r="2.5" />
          <circle cx="22" cy="21" r="2.5" />
          <path d="M9 13l10.5-5M9 14h10.5M9 15l10.5 5" />
        </svg>
      </motion.div>
    </div>
  );
}

function LoginMenuButton({
  theme,
  onToggle,
}: {
  theme: 'light' | 'dark';
  onToggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const setMode = (target: 'light' | 'dark') => {
    if (theme !== target) onToggle();
  };

  return (
    <div className="relative flex items-center" ref={ref}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border hairline-rule bg-[var(--surface-elevated)] text-neutral-700 transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:text-[#e2e3f4]"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: PREMIUM_EASE }}
            className="absolute right-0 top-full z-30 mt-2 w-52 overflow-hidden rounded-xl border hairline-rule bg-[var(--surface-elevated)] p-3 shadow-xl"
          >
            <p className="mb-2 px-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Appearance
            </p>
            <div
              role="group"
              aria-label="Theme mode"
              className="grid grid-cols-2 rounded-lg border hairline-rule bg-[var(--surface-subtle)] p-1"
            >
              <button
                type="button"
                onClick={() => setMode('light')}
                aria-pressed={theme === 'light'}
                className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('dark')}
                aria-pressed={theme === 'dark'}
                className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                  theme === 'dark'
                    ? 'bg-[#1a1f45] text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function passwordStrength(pw: string): number {
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d|[^A-Za-z0-9]/.test(pw)) score += 1;
  return score;
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val.trim());
}

interface LoginPageProps {
  onBackHome?: () => void;
}

export function LoginPage({ onBackHome }: LoginPageProps = {}) {
  const { signInWithGoogle, signInWithEmailPassword, registerWithEmail, authBusy } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeIndex, setActiveIndex] = useState(0);
  const leftRef = useRef<HTMLElement>(null);

  const [mode, setMode] = useState<AuthMode>('login');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formErrorAction, setFormErrorAction] = useState<'register' | 'login' | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    };
  }, []);

  const mouseX = useMotionValue(420);
  const mouseY = useMotionValue(320);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 24 });
  const spotlight = useMotionTemplate`radial-gradient(520px circle at ${smoothX}px ${smoothY}px, rgba(109, 74, 255, 0.16), rgba(139, 115, 255, 0.05) 45%, transparent 72%)`;

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SHOWCASE_ITEMS.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [activeIndex]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = leftRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const clearError = () => {
    setFormError(null);
    setFormErrorAction(null);
  };

  const switchMode = (next: AuthMode, focusField?: 'name' | 'password') => {
    clearError();
    setShowPassword(false);
    setConfirmPasswordInput('');
    setMode(next);
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    if (focusField === 'name') {
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        nameInputRef.current?.focus();
      }, 60);
    } else if (focusField === 'password') {
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        passwordInputRef.current?.focus();
      }, 60);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    clearError();

    const email = emailInput.trim();

    if (mode === 'register') {
      if (!nameInput.trim()) {
        setFormError('Enter your full name.');
        return;
      }
      if (!isValidEmail(email)) {
        setFormError('Enter a valid email address.');
        return;
      }
      if (passwordInput.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setFormError('Passwords do not match.');
        return;
      }
      try {
        await registerWithEmail(nameInput.trim(), email, passwordInput);
      } catch (err) {
        const code = err instanceof AuthActionError ? err.code : '';
        setFormError(err instanceof Error ? err.message : 'Could not create account.');
        if (code === 'auth/email-already-in-use') {
          setFormErrorAction('login');
        }
      }
      return;
    }

    if (!isValidEmail(email)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (!passwordInput) {
      setFormError('Enter your password.');
      return;
    }
    try {
      await signInWithEmailPassword(email, passwordInput);
    } catch (err) {
      const code = err instanceof AuthActionError ? err.code : '';
      setFormError(err instanceof Error ? err.message : 'Incorrect email or password.');
      if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
        setFormErrorAction('register');
      }
    }
  };

  const current = SHOWCASE_ITEMS[activeIndex];
  const strength = passwordStrength(passwordInput);

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[var(--surface-canvas)] text-[var(--ink-primary)] lg:grid lg:grid-cols-12">
      {/* Left Architectural Drafting Column */}
      <section
        ref={leftRef}
        onMouseMove={handleMouseMove}
        className="relative flex flex-col overflow-hidden bg-drafting-grid lg:col-span-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] opacity-55 dark:opacity-100 ev-bottom-horizon"
        />
        <motion.div
          aria-hidden="true"
          style={{ background: spotlight }}
          className="pointer-events-none absolute inset-0"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-12 hidden w-px bg-[var(--rule-hairline)] xl:block"
        />

        {/* Top Aligned Rail (h-16) */}
        <header className="relative z-10 flex h-16 shrink-0 items-center justify-between border-b hairline-rule bg-[var(--surface-canvas)]/70 px-6 backdrop-blur-sm sm:px-10 lg:px-12 xl:pl-20">
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: PREMIUM_EASE }}
          >
            <button
              type="button"
              onClick={() => onBackHome?.()}
              className="inline-flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0c0e1f] text-white dark:bg-white dark:text-[#010314]">
                <BrandGlyph size={14} />
              </span>
              <span className="font-display text-[16px] font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
                PatternPilot
              </span>
            </button>
          </motion.div>

          <div className="lg:hidden">
            <LoginMenuButton theme={theme} onToggle={toggleTheme} />
          </div>
        </header>

        {/* Main Centerpiece Band */}
        <div className="relative z-10 flex flex-1 flex-col justify-center px-6 py-12 sm:px-10 lg:px-12 lg:py-10 xl:pl-20 xl:pr-16">
          <div className="max-w-xl">
            <h1 className="font-display text-[clamp(2.45rem,4.6vw,4rem)] font-bold leading-[1.03] tracking-[-0.036em] text-neutral-950 [text-wrap:balance] dark:text-white">
              <span className="block overflow-hidden pb-1">
                <motion.span
                  initial={{ y: '110%', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.62, ease: PREMIUM_EASE }}
                  className="block"
                >
                  Spot the pattern,
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-2 -mb-1">
                <motion.span
                  initial={{ y: '110%', opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.62, delay: 0.08, ease: PREMIUM_EASE }}
                  className="block pb-[0.06em] text-[#5b3df5] dark:text-[#b4a6ff]"
                >
                  instantly.
                </motion.span>
              </span>
            </h1>

            {/* Structured Blueprint Inspector */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: PREMIUM_EASE }}
              className="mt-10"
            >
              <div
                role="tablist"
                aria-label="Preview sample patterns"
                className="flex items-center gap-6 border-b hairline-rule"
              >
                {SHOWCASE_ITEMS.map((item, idx) => {
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveIndex(idx)}
                      className={`relative flex items-center gap-2 pb-3 pt-1 text-[13px] font-semibold tracking-tight transition-colors focus-visible:outline-none focus-visible:text-[#5b3df5] dark:focus-visible:text-[#c8bcff] ${
                        active
                          ? 'text-neutral-950 dark:text-white'
                          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      <span className="font-mono text-[11px] tabular-nums opacity-60">
                        {item.index}
                      </span>
                      <span>{item.name}</span>
                      {active && (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 -bottom-px h-[2px] bg-neutral-200 dark:bg-white/10"
                          />
                          <motion.span
                            key={`progress-${current.id}`}
                            aria-hidden="true"
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                            style={{ transformOrigin: '0% 50%' }}
                            className="absolute inset-x-0 -bottom-px h-[2px] bg-[#5b3df5] dark:bg-[#9e8aff]"
                          />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="relative mt-6">
                <CornerCrosshair className="-left-[7px] -top-[7px]" />
                <CornerCrosshair className="-right-[7px] -top-[7px]" />
                <CornerCrosshair className="-bottom-[7px] -left-[7px]" />
                <CornerCrosshair className="-bottom-[7px] -right-[7px]" />

                <div className="overflow-hidden rounded-xl border hairline-rule bg-[var(--surface-elevated)] shadow-2xl shadow-neutral-900/[0.06] dark:shadow-black/45">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={current.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: PREMIUM_EASE }}
                    >
                      <div className="relative overflow-hidden border-b hairline-rule bg-[#06081a] px-5 pb-5 pt-3.5">
                        <motion.div
                          key={`scan-${current.id}`}
                          aria-hidden="true"
                          initial={{ y: '-100%', opacity: 0 }}
                          animate={{ y: '280%', opacity: [0, 0.7, 0] }}
                          transition={{ duration: 1.35, ease: 'easeInOut' }}
                          className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-[#8b73ff]/20 to-transparent"
                        />
                        <div className="mb-3.5 flex items-center justify-between border-b border-white/[0.06] pb-2.5 font-mono text-[11px] text-neutral-400">
                          <span>{current.language}</span>
                          <span className="tabular-nums">{current.lines.length} lines</span>
                        </div>
                        <div className="overflow-x-auto font-mono text-[12.5px] leading-[1.75]">
                          {current.lines.map((tokens, lineIdx) => (
                            <div key={lineIdx} className="flex min-w-max">
                              <span className="mr-4 w-5 select-none text-right tabular-nums text-neutral-600">
                                {String(lineIdx + 1).padStart(2, '0')}
                              </span>
                              <span>
                                {tokens.map((token, tIdx) => (
                                  <span
                                    key={tIdx}
                                    className={TOKEN_CLASSES[token.tone ?? 'plain']}
                                  >
                                    {token.text}
                                  </span>
                                ))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 divide-y hairline-rule sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                        <div className="flex flex-col justify-between p-5 sm:col-span-5">
                          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                            <span>{current.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#5b3df5] dark:text-[#b4a6ff]">
                              {current.confidence}%
                            </span>
                          </div>
                          <p className="mt-1 font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                            {current.name}
                          </p>
                          <div className="mt-3.5 h-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10">
                            <motion.div
                              key={`bar-${current.id}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${current.confidence}%` }}
                              transition={{ duration: 0.65, ease: PREMIUM_EASE }}
                              className="h-full rounded-full bg-gradient-to-r from-[#5b3df5] to-[#b4a6ff]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center p-5 sm:col-span-7">
                          <div className="flex w-full items-center gap-3 font-mono text-[11.5px] text-neutral-600 dark:text-neutral-300">
                            <span className="shrink-0 font-semibold text-neutral-900 dark:text-white">
                              {current.nodes.from}
                            </span>
                            <span className="relative flex flex-1 flex-col items-center">
                              <span className="mb-1 text-[10px] tracking-wide text-neutral-400 dark:text-neutral-500">
                                {current.nodes.relation}
                              </span>
                              <svg
                                viewBox="0 0 120 12"
                                className="h-3 w-full text-[#6d4aff] dark:text-[#9e8aff]"
                                fill="none"
                                aria-hidden="true"
                              >
                                <motion.line
                                  key={`line-${current.id}`}
                                  x1="0"
                                  y1="6"
                                  x2="114"
                                  y2="6"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeDasharray="4 3"
                                  initial={{ pathLength: 0 }}
                                  animate={{ pathLength: 1 }}
                                  transition={{ duration: 0.7, ease: PREMIUM_EASE }}
                                />
                                <path
                                  d="M110 2l5 4-5 4"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>
                            <span className="shrink-0 font-semibold text-neutral-900 dark:text-white">
                              {current.nodes.to}
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Aligned Rail (h-14) */}
        <footer className="relative z-10 flex h-14 shrink-0 items-center justify-between border-t hairline-rule bg-[var(--surface-canvas)]/70 px-6 text-xs text-neutral-500 backdrop-blur-sm sm:px-10 lg:px-12 xl:pl-20 dark:text-neutral-400">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span>23 GoF</span>
            <span aria-hidden="true">·</span>
            <span>3 Families</span>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Select pattern preview">
            {SHOWCASE_ITEMS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show ${item.name}`}
                className={`h-8 w-8 rounded-full font-mono text-[11px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
                  idx === activeIndex
                    ? 'bg-[#0c0e1f] text-white dark:bg-white dark:text-[#06081a]'
                    : 'text-neutral-500 hover:bg-[var(--surface-subtle)] hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:text-white'
                }`}
              >
                {item.index}
              </button>
            ))}
          </div>
        </footer>
      </section>

      {/* Right Structured Sign-In Vault */}
      <section
        id="main-content"
        tabIndex={-1}
        className="relative flex flex-1 flex-col overflow-hidden border-t hairline-rule bg-[var(--surface-elevated)] focus:outline-none lg:col-span-5 lg:border-l lg:border-t-0"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-drafting-grid opacity-55 [mask-image:radial-gradient(circle_at_50%_50%,black_0%,transparent_72%)]"
        />

        {/* Top Aligned Rail (h-16) */}
        <div className="relative z-20 hidden h-16 shrink-0 items-center justify-end border-b hairline-rule px-6 sm:px-10 lg:flex lg:px-12">
          <LoginMenuButton theme={theme} onToggle={toggleTheme} />
        </div>

        {/* Centered Auth Frame */}
        <div className="relative z-10 flex flex-1 items-center justify-center px-6 py-10 sm:px-10">
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.56, delay: 0.12, ease: PREMIUM_EASE }}
            className="relative w-full max-w-[400px]"
          >
            <CornerCrosshair className="-left-[7px] -top-[7px]" />
            <CornerCrosshair className="-right-[7px] -top-[7px]" />
            <CornerCrosshair className="-bottom-[7px] -left-[7px]" />
            <CornerCrosshair className="-bottom-[7px] -right-[7px]" />

            <div className="overflow-hidden rounded-xl border hairline-rule bg-[var(--surface-elevated)]/95 shadow-2xl shadow-neutral-900/[0.06] backdrop-blur-sm dark:shadow-black/50">
              {/* Header datum */}
              <div className="flex items-center justify-between border-b hairline-rule px-7 py-5">
                <h2 className="font-display text-xl font-bold tracking-[-0.025em] text-neutral-950 dark:text-white">
                  {mode === 'login' ? 'Sign in' : 'Create account'}
                </h2>
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0c0e1f] text-white dark:bg-white dark:text-[#010314]">
                  <BrandGlyph size={15} />
                </span>
              </div>

              <div className="px-7 py-6">
                {/* Clean Sign in / Create account Switch */}
                <div
                  role="tablist"
                  aria-label="Account mode"
                  className="mb-5 grid grid-cols-2 rounded-full border hairline-rule bg-[var(--surface-subtle)] p-1"
                >
                  {(['login', 'register'] as const).map((tab) => {
                    const active = mode === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchMode(tab)}
                        className={`relative h-9 rounded-full text-xs font-semibold transition-colors ${
                          active
                            ? 'text-[#0c0e1f] dark:text-white'
                            : 'text-neutral-500 hover:text-neutral-800 dark:text-[#9c9eb8] dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[var(--surface-elevated)] shadow-xs"
                          />
                        )}
                        <span className="relative z-10">
                          {tab === 'login' ? 'Sign in' : 'Create account'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <AnimatePresence initial={false}>
                    {mode === 'register' && (
                      <motion.div
                        key="field-name"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="auth-name"
                          className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                        >
                          Full name
                        </label>
                        <div className="relative">
                          <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                          <input
                            ref={nameInputRef}
                            id="auth-name"
                            type="text"
                            autoComplete="name"
                            placeholder="Alex Rivera"
                            value={nameInput}
                            onChange={(e) => {
                              clearError();
                              setNameInput(e.target.value);
                            }}
                            className="h-11 w-full rounded-lg border border-neutral-200 bg-[var(--surface-canvas)] pl-9 pr-3 text-sm text-[#0c0e1f] placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:border-white/10 dark:bg-[#0c0f28]/70 dark:text-white"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={emailInput}
                        onChange={(e) => {
                          clearError();
                          setEmailInput(e.target.value);
                        }}
                        className="h-11 w-full rounded-lg border border-neutral-200 bg-[var(--surface-canvas)] pl-9 pr-3 text-sm text-[#0c0e1f] placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:border-white/10 dark:bg-[#0c0f28]/70 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <input
                        ref={passwordInputRef}
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        placeholder={mode === 'login' ? '••••••••' : 'At least 6 characters'}
                        value={passwordInput}
                        onChange={(e) => {
                          clearError();
                          setPasswordInput(e.target.value);
                        }}
                        className="h-11 w-full rounded-lg border border-neutral-200 bg-[var(--surface-canvas)] pl-9 pr-10 text-sm text-[#0c0e1f] placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:border-white/10 dark:bg-[#0c0f28]/70 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {mode === 'register' && passwordInput.length > 0 && (
                      <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
                        {[1, 2, 3, 4].map((level) => (
                          <span
                            key={level}
                            className={`h-1 rounded-full transition-colors ${
                              strength >= level
                                ? level <= 1
                                  ? 'bg-rose-500'
                                  : level <= 2
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                                : 'bg-neutral-200 dark:bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {mode === 'register' && (
                      <motion.div
                        key="field-confirm"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="auth-confirm"
                          className="mb-1.5 block text-xs font-medium text-neutral-600 dark:text-neutral-400"
                        >
                          Confirm password
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                          <input
                            id="auth-confirm"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Repeat password"
                            value={confirmPasswordInput}
                            onChange={(e) => {
                              clearError();
                              setConfirmPasswordInput(e.target.value);
                            }}
                            className="h-11 w-full rounded-lg border border-neutral-200 bg-[var(--surface-canvas)] pl-9 pr-3 text-sm text-[#0c0e1f] placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:border-white/10 dark:bg-[#0c0f28]/70 dark:text-white"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/35"
                    >
                      <p className="font-medium leading-relaxed text-rose-700 dark:text-rose-300">
                        {formError}
                      </p>
                      {formErrorAction === 'register' && (
                        <button
                          type="button"
                          onClick={() => switchMode('register', 'name')}
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#5b3df5] underline underline-offset-2 transition-colors hover:text-[#3e22c8] dark:text-[#b4a6ff] dark:hover:text-white"
                        >
                          <span>Create account with this email</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                      {formErrorAction === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('login', 'password')}
                          className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#5b3df5] underline underline-offset-2 transition-colors hover:text-[#3e22c8] dark:text-[#b4a6ff] dark:hover:text-white"
                        >
                          <span>Sign in instead</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={authBusy}
                    whileTap={{ scale: 0.985 }}
                    className="group relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-[#0c0e1f] text-sm font-medium text-white transition-all hover:opacity-92 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-white dark:text-[#06081a]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[350%] dark:via-neutral-950/10"
                    />
                    <span>
                      {authBusy
                        ? mode === 'login'
                          ? 'Signing in...'
                          : 'Creating account...'
                        : mode === 'login'
                        ? 'Sign in'
                        : 'Create account'}
                    </span>
                    {!authBusy && (
                      <ArrowRight className="h-4 w-4 opacity-70 transition-transform group-hover:translate-x-0.5" />
                    )}
                  </motion.button>
                </form>

                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-[var(--rule-hairline)]" />
                  <span className="text-[11px] font-medium text-neutral-400">or</span>
                  <span className="h-px flex-1 bg-[var(--rule-hairline)]" />
                </div>

                <motion.button
                  type="button"
                  disabled={authBusy}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => {
                    clearError();
                    void signInWithGoogle();
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-neutral-200 bg-[var(--surface-elevated)] text-sm font-medium text-[#0c0e1f] transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] disabled:opacity-60 dark:border-white/12 dark:text-white"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom Aligned Rail (h-14) */}
        <div className="relative z-10 flex h-14 shrink-0 items-center justify-center border-t hairline-rule px-6">
          <FamilyGlyphs />
        </div>
      </section>
    </div>
  );
}
