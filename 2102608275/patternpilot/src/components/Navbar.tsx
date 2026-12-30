import { useEffect, useRef, useState } from 'react';
import { Moon, Sun, Menu, X, LogOut, Clock, Bookmark, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { PREMIUM_EASE } from './MotionPrimitives';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenCommandPalette?: () => void;
}

const NAV_ITEMS = [
  { label: 'Home', path: '/' },
  { label: 'Pattern Lab', path: '/app' },
  { label: 'Patterns', path: '/patterns' },
  { label: 'API Docs', path: '/docs' },
];

export function Navbar({ currentPath, onNavigate, onOpenCommandPalette }: NavbarProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, profile, authReady, authBusy, signOutUser } = useAuth();
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const navMenuRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    if (!navMenuOpen && !accountOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (navMenuOpen && navMenuRef.current && !navMenuRef.current.contains(target)) {
        setNavMenuOpen(false);
      }
      if (accountOpen && accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNavMenuOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [navMenuOpen, accountOpen]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    setNavMenuOpen(false);
    setAccountOpen(false);
    onNavigate(path);
  };

  const setThemeMode = (target: 'light' | 'dark') => {
    if (theme !== target) toggleTheme();
  };

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Account';
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'U';

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'border-b hairline-rule bg-[var(--surface-canvas)]/88 backdrop-blur-xl dark:bg-[#010314]/82'
          : 'bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        {/* Left: Minimal geometric mark + crisp wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="inline-flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.025em] text-[#0c0e1f] whitespace-nowrap shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:text-white"
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0c0e1f] text-white dark:bg-white dark:text-[#010314]"
            aria-hidden="true"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="square"
            >
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
              <path d="M14 17.5h7" />
              <path d="M17.5 14v7" />
            </svg>
          </span>
          <span>PatternPilot</span>
        </a>

        {/* Center: Signature floating pill nav */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-0.5 rounded-full border border-black/[0.08] bg-white/80 p-1 shadow-xs backdrop-blur-xl dark:border-white/[0.09] dark:bg-white/[0.04]"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentPath === item.path;
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLinkClick(e, item.path)}
                aria-current={active ? 'page' : undefined}
                className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
                  active
                    ? 'text-[#0c0e1f] dark:text-white'
                    : 'text-neutral-500 hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-floating-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-full bg-black/[0.06] dark:bg-white/[0.1]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Right: Quick menu + Sign in / Open app pill */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center" ref={navMenuRef}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setAccountOpen(false);
                setNavMenuOpen((v) => !v);
              }}
              aria-label={navMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={navMenuOpen}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white/80 text-neutral-600 transition-colors hover:text-[#0c0e1f] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#9c9eb8] dark:hover:text-white"
            >
              {navMenuOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5" />}
            </motion.button>

            <AnimatePresence>
              {navMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: PREMIUM_EASE }}
                  className="absolute right-0 top-full mt-2.5 w-60 overflow-hidden rounded-2xl border hairline-rule bg-[var(--surface-elevated)] shadow-2xl dark:bg-[#080a1f]"
                >
                  <div className="border-b hairline-rule p-1.5 md:hidden">
                    {NAV_ITEMS.map((item) => {
                      const active = currentPath === item.path;
                      return (
                        <a
                          key={item.path}
                          href={item.path}
                          onClick={(e) => handleLinkClick(e, item.path)}
                          aria-current={active ? 'page' : undefined}
                          className={`block rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                            active
                              ? 'bg-black/[0.06] text-[#0c0e1f] dark:bg-white/[0.1] dark:text-white'
                              : 'text-neutral-600 hover:bg-black/[0.04] dark:text-[#9c9eb8] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {item.label}
                        </a>
                      );
                    })}
                  </div>

                  <div className="border-b hairline-rule p-1.5">
                    {onOpenCommandPalette && (
                      <button
                        type="button"
                        onClick={() => {
                          setNavMenuOpen(false);
                          onOpenCommandPalette();
                        }}
                        className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-neutral-700 transition-colors hover:bg-black/[0.04] cursor-pointer dark:text-[#e2e3f4] dark:hover:bg-white/[0.06]"
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Search className="h-4 w-4 text-neutral-400" />
                          <span>Quick search</span>
                        </span>
                        <kbd className="rounded-md border hairline-rule bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:text-[#9c9eb8]">
                          ⌘K
                        </kbd>
                      </button>
                    )}
                    {user && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setNavMenuOpen(false);
                            onNavigate('/app?history=1');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-neutral-700 transition-colors hover:bg-black/[0.04] cursor-pointer dark:text-[#e2e3f4] dark:hover:bg-white/[0.06]"
                        >
                          <Clock className="h-4 w-4 text-neutral-400" />
                          <span>Saved history</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNavMenuOpen(false);
                            onNavigate('/patterns?saved=1');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-neutral-700 transition-colors hover:bg-black/[0.04] cursor-pointer dark:text-[#e2e3f4] dark:hover:bg-white/[0.06]"
                        >
                          <Bookmark className="h-4 w-4 text-neutral-400" />
                          <span>Saved patterns</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="p-3">
                    <p className="mb-2 px-1 text-xs font-medium text-neutral-500 dark:text-[#7f82a0]">
                      Appearance
                    </p>
                    <div
                      role="group"
                      aria-label="Theme mode"
                      className="grid grid-cols-2 rounded-full border hairline-rule bg-[var(--surface-subtle)] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setThemeMode('light')}
                        aria-pressed={theme === 'light'}
                        className={`relative flex h-7 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          theme === 'light'
                            ? 'text-[#0c0e1f]'
                            : 'text-neutral-500 hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:text-white'
                        }`}
                      >
                        {theme === 'light' && (
                          <motion.span
                            layoutId="navbar-theme-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-white shadow-xs"
                          />
                        )}
                        <Sun className="relative z-10 h-3 w-3" />
                        <span className="relative z-10">Light</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setThemeMode('dark')}
                        aria-pressed={theme === 'dark'}
                        className={`relative flex h-7 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          theme === 'dark'
                            ? 'text-white'
                            : 'text-neutral-500 hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:text-white'
                        }`}
                      >
                        {theme === 'dark' && (
                          <motion.span
                            layoutId="navbar-theme-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#1a1f45] shadow-xs"
                          />
                        )}
                        <Moon className="relative z-10 h-3 w-3" />
                        <span className="relative z-10">Dark</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {authReady && (
            <>
              {user ? (
                <div className="relative flex items-center" ref={accountRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setNavMenuOpen(false);
                      setAccountOpen((v) => !v);
                    }}
                    aria-expanded={accountOpen}
                    aria-label="Account menu"
                    title={displayName}
                    className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black/[0.1] bg-[var(--surface-elevated)] transition-colors hover:border-[#8b73ff] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:border-white/[0.15]"
                  >
                    {user.photoURL && !avatarError ? (
                      <img
                        src={user.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-[#0c0e1f] text-[11px] font-bold text-white dark:bg-white dark:text-[#010314]">
                        {initials}
                      </span>
                    )}
                  </button>

                  <AnimatePresence>
                    {accountOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: PREMIUM_EASE }}
                        className="absolute right-0 top-full mt-2.5 w-60 overflow-hidden rounded-2xl border hairline-rule bg-[var(--surface-elevated)] shadow-2xl dark:bg-[#080a1f]"
                      >
                        <div className="border-b hairline-rule px-4 py-3">
                          <p className="truncate text-sm font-semibold text-[#0c0e1f] dark:text-white">
                            {displayName}
                          </p>
                          <p className="truncate text-xs text-neutral-500 dark:text-[#9c9eb8]">
                            {user.email || user.phoneNumber}
                          </p>
                        </div>
                        <div className="p-1.5">
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => {
                              setAccountOpen(false);
                              void signOutUser();
                            }}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <LogOut className="h-4 w-4" />
                            <span>Sign out</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="hidden text-[13px] font-medium text-neutral-600 transition-colors hover:text-[#0c0e1f] cursor-pointer sm:inline dark:text-[#b4b6cc] dark:hover:text-white"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/app')}
                    className="inline-flex h-8 items-center rounded-full border border-black/[0.12] bg-[#0c0e1f] px-3.5 text-[12.5px] font-medium text-white transition-all hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:border-white/[0.18] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
                  >
                    Open app
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
