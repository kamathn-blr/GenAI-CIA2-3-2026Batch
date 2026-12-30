import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Code2, Lightbulb, ShieldAlert, Trash2, Wrench, X, LogIn } from 'lucide-react';
import type { AnalysisKind, AnalysisRecord } from '../lib/userData';
import { CategoryLabel } from './CategoryLabel';
import { PREMIUM_EASE } from './MotionPrimitives';

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  items: AnalysisRecord[];
  loading: boolean;
  onSelect: (record: AnalysisRecord) => void;
  onDelete: (id: string) => void;
  deletingId: string | null;
}

const KIND_META: Record<
  AnalysisKind,
  { label: string; icon: typeof Code2 }
> = {
  identify: { label: 'Identify', icon: Code2 },
  recommend: { label: 'Recommend', icon: Lightbulb },
  antipatterns: { label: 'Anti-patterns', icon: ShieldAlert },
  refactor: { label: 'Refactor', icon: Wrench },
};

function formatDate(record: AnalysisRecord): string {
  const ts = record.createdAt;
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function HistoryDrawer({
  open,
  onClose,
  signedIn,
  authBusy,
  onSignIn,
  items,
  loading,
  onSelect,
  onDelete,
  deletingId,
}: HistoryDrawerProps) {
  const [filterKind, setFilterKind] = useState<'all' | AnalysisKind>('all');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    if (filterKind === 'all') return items;
    return items.filter((item) => item.kind === filterKind);
  }, [items, filterKind]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex h-dvh w-full justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.32, ease: PREMIUM_EASE }}
            className="relative z-10 h-full w-full max-w-lg overflow-y-auto overscroll-contain border-l hairline-rule bg-[var(--surface-elevated)] shadow-2xl"
          >
            <div className="min-h-full p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b hairline-rule pb-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] dark:text-[#a796ff]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Personal workspace</span>
                  </div>
                  <h2
                    id="history-drawer-title"
                    className="mt-1 font-display text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-white"
                  >
                    Your saved history
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close history"
                  className="rounded-lg p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {!signedIn ? (
                <div className="mt-10 rounded-2xl border hairline-rule bg-[var(--surface-subtle)] p-6 text-center">
                  <p className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Sign in to keep your analyses private
                  </p>
                  <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                    Every user gets their own separate history, language preference, and saved patterns.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={onSignIn}
                    className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#0c0e1f] px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-88 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:bg-white dark:text-[#06081a]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Sign in</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-5 flex flex-wrap gap-1.5">
                    {(['all', 'identify', 'recommend', 'antipatterns', 'refactor'] as const).map(
                      (k) => {
                        const active = filterKind === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setFilterKind(k)}
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0c0e1f] text-white dark:bg-white dark:text-[#06081a]'
                                : 'bg-[var(--surface-subtle)] text-[#565872] hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:text-white'
                            }`}
                          >
                            {k === 'all' ? `All (${items.length})` : KIND_META[k].label}
                          </button>
                        );
                      }
                    )}
                  </div>

                  {loading ? (
                    <div className="mt-10 space-y-3">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="ev-shimmer h-24 rounded-xl border hairline-rule"
                        />
                      ))}
                    </div>
                  ) : filtered.length === 0 ? (
                    <div className="mt-10 rounded-2xl border border-dashed hairline-rule px-6 py-12 text-center">
                      <div
                        aria-hidden="true"
                        className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl border hairline-rule bg-[var(--surface-subtle)] text-neutral-400"
                      >
                        <Clock className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                        {items.length > 0 && filterKind !== 'all'
                          ? `No ${KIND_META[filterKind].label} analyses yet`
                          : 'No saved analyses yet'}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        {items.length > 0 && filterKind !== 'all'
                          ? 'Try switching back to All to see your other saved runs.'
                          : 'Run any check on this page and it will appear here automatically.'}
                      </p>
                      {items.length > 0 && filterKind !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setFilterKind('all')}
                          className="mt-4 inline-flex items-center rounded-full border hairline-rule bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[#5b3df5] transition-colors hover:border-[#8b73ff]/40 dark:text-[#a796ff] dark:hover:border-[#8b73ff]/40"
                        >
                          Show all ({items.length})
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-5 divide-y hairline-rule rounded-xl border hairline-rule overflow-hidden">
                      {filtered.map((item) => {
                        const meta = KIND_META[item.kind] || KIND_META.identify;
                        const Icon = meta.icon;
                        return (
                          <div
                            key={item.id}
                            className="group bg-[var(--surface-elevated)] p-4 transition-colors hover:bg-neutral-50 dark:hover:bg-[#0c0f28]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelect(item);
                                  onClose();
                                }}
                                className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] rounded-md"
                              >
                                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-[#9c9eb8]">
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#5b3df5] dark:text-[#a796ff]">
                                    <Icon className="h-3 w-3" />
                                    {meta.label}
                                  </span>
                                  <span>· {item.language}</span>
                                  <span>· {formatDate(item)}</span>
                                </div>
                                <p className="mt-1 truncate font-display text-sm font-semibold text-[#0c0e1f] group-hover:text-[#5b3df5] dark:text-white dark:group-hover:text-[#c8bcff]">
                                  {item.title}
                                </p>
                                {item.resultCategory && (
                                  <div className="mt-1.5">
                                    <CategoryLabel category={item.resultCategory} />
                                  </div>
                                )}
                                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                                  {item.resultSummary}
                                </p>
                              </button>

                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => onDelete(item.id)}
                                aria-label={`Delete ${item.title}`}
                                className="shrink-0 rounded-lg p-1.5 text-neutral-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
