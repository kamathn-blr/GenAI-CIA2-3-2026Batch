import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Clock,
  Code2,
  Home,
  Layers,
  Lightbulb,
  LogIn,
  LogOut,
  Moon,
  Search,
  Sun,
  Wrench,
} from 'lucide-react';
import { DESIGN_PATTERNS } from '../../shared/patterns';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getCategoryColorClasses } from './CategoryLabel';
import { PREMIUM_EASE } from './MotionPrimitives';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

interface CommandItem {
  id: string;
  group: 'Navigation' | 'Quick actions' | 'Patterns';
  label: string;
  subtitle?: string;
  keywords?: string;
  icon: typeof Home;
  dotClass?: string;
  action: () => void;
}

export function CommandPalette({ open, onClose, onNavigate }: CommandPaletteProps) {
  const { theme, toggleTheme } = useTheme();
  const { user, signOutUser } = useAuth();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      onClose();
      onNavigate(path);
    };

    const nav: CommandItem[] = [
      { id: 'nav-home', group: 'Navigation', label: 'Home', subtitle: 'Overview & pattern families', icon: Home, action: go('/') },
      { id: 'nav-identify', group: 'Navigation', label: 'Pattern Lab — Identify pattern', subtitle: 'Paste code to detect its pattern', icon: Code2, action: go('/app?tab=identify') },
      { id: 'nav-recommend', group: 'Navigation', label: 'Pattern Lab — Recommend pattern', subtitle: 'Describe a problem in plain English', icon: Lightbulb, action: go('/app?tab=recommend') },
      { id: 'nav-messy', group: 'Navigation', label: 'Pattern Lab — Messy code & Refactor', subtitle: 'Spot anti-patterns and rewrite cleanly', icon: Wrench, action: go('/app?tab=antipatterns') },
      { id: 'nav-patterns', group: 'Navigation', label: 'All 23 Design Patterns', subtitle: 'Browse Creational, Structural, Behavioral', icon: Layers, action: go('/patterns') },
      { id: 'nav-docs', group: 'Navigation', label: 'API Docs', subtitle: 'REST endpoints, auth, OpenAPI spec', icon: BookOpen, action: go('/docs') },
    ];

    const actions: CommandItem[] = [
      ...(user
        ? [
            {
              id: 'act-history',
              group: 'Quick actions' as const,
              label: 'Open saved history',
              subtitle: 'Revisit your past analyses',
              keywords: 'past recent analyses logs',
              icon: Clock,
              action: go('/app?history=1'),
            },
            {
              id: 'act-saved-patterns',
              group: 'Quick actions' as const,
              label: 'View saved patterns',
              subtitle: 'Your bookmarked patterns',
              keywords: 'bookmarks favorites',
              icon: Bookmark,
              action: go('/patterns?saved=1'),
            },
          ]
        : [
            {
              id: 'act-signin',
              group: 'Quick actions' as const,
              label: 'Sign in',
              subtitle: 'Save history & bookmark patterns',
              keywords: 'login account register google',
              icon: LogIn,
              action: go('/login'),
            },
          ]),
      {
        id: 'act-theme',
        group: 'Quick actions',
        label: theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode',
        subtitle: 'Toggle workspace appearance',
        keywords: 'theme appearance dark light mode',
        icon: theme === 'dark' ? Sun : Moon,
        action: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    if (user) {
      actions.push({
        id: 'act-signout',
        group: 'Quick actions',
        label: 'Sign out',
        subtitle: user.email || undefined,
        keywords: 'logout exit account',
        icon: LogOut,
        action: () => {
          onClose();
          void signOutUser();
        },
      });
    }

    const patterns: CommandItem[] = DESIGN_PATTERNS.map((p) => ({
      id: `pat-${p.id}`,
      group: 'Patterns',
      label: p.name,
      subtitle: `${p.category} · ${p.oneLiner}`,
      keywords: `${p.category} ${p.analogy} ${p.summary}`,
      icon: Layers,
      dotClass: getCategoryColorClasses(p.category).dot,
      action: go(`/patterns?pattern=${p.id}`),
    }));

    return [...nav, ...actions, ...patterns];
  }, [onClose, onNavigate, signOutUser, theme, toggleTheme, user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show navigation, actions, and top 8 patterns cleanly before typing
      const nonPatterns = items.filter((i) => i.group !== 'Patterns');
      const topPatterns = items.filter((i) => i.group === 'Patterns').slice(0, 8);
      return [...nonPatterns, ...topPatterns];
    }
    return items.filter((item) => {
      const hay = `${item.label} ${item.subtitle || ''} ${item.keywords || ''}`.toLowerCase();
      return q.split(/\s+/).every((part) => hay.includes(part));
    });
  }, [items, query]);

  const grouped = useMemo(() => {
    const order: CommandItem['group'][] = ['Navigation', 'Quick actions', 'Patterns'];
    return order
      .map((g) => ({
        group: g,
        items: filtered.filter((i) => i.group === g),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [filtered]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, filtered, onClose, open]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-cmd-index="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (typeof document === 'undefined') return null;

  let runningIndex = -1;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-neutral-950/50 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Quick command palette"
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: PREMIUM_EASE }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border hairline-rule bg-[var(--surface-elevated)] shadow-2xl shadow-neutral-950/25 dark:shadow-black/70"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 border-b hairline-rule px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-neutral-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a pattern, page, or action..."
                aria-label="Search commands and patterns"
                className="w-full bg-transparent text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-white dark:placeholder:text-neutral-500"
              />
              <kbd className="hidden shrink-0 rounded-md border hairline-rule bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-neutral-500 sm:inline-block dark:text-neutral-400">
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div
              ref={listRef}
              className="max-h-[380px] overflow-y-auto overscroll-contain p-2"
            >
              {grouped.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No matches for “{query}”
                </div>
              ) : (
                grouped.map((section) => (
                  <div key={section.group} className="mb-2 last:mb-0">
                    <p className="px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                      {section.group}
                    </p>
                    {section.items.map((item) => {
                      runningIndex += 1;
                      const idx = runningIndex;
                      const isActive = idx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-cmd-index={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={item.action}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-[#f2efff] text-[#1d1450] dark:bg-[#231a54]/60 dark:text-white'
                              : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {item.dotClass ? (
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border hairline-rule bg-[var(--surface-canvas)]`}
                              >
                                <span className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                              </span>
                            ) : (
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                  isActive
                                    ? 'border-[#d8d0ff] bg-white text-[#5b3df5] dark:border-[#4b38b3]/65 dark:bg-[#2b2066]/55 dark:text-[#c8bcff]'
                                    : 'hairline-rule bg-[var(--surface-canvas)] text-neutral-500 dark:text-neutral-400'
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{item.label}</p>
                              {item.subtitle && (
                                <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          {isActive && (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#5b3df5] dark:text-[#a796ff]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer Key Hints */}
            <div className="flex items-center justify-between border-t hairline-rule bg-[var(--surface-subtle)]/60 px-4 py-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border hairline-rule bg-[var(--surface-elevated)] px-1 font-mono text-[10px]">↑↓</kbd>
                  navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border hairline-rule bg-[var(--surface-elevated)] px-1 font-mono text-[10px]">↵</kbd>
                  open
                </span>
              </div>
              <span className="font-mono text-[10px] opacity-75">23 GoF patterns</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
