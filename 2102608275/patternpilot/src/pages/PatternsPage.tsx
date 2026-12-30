import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, X, CheckCircle2, ArrowUpRight, Bookmark, SlidersHorizontal } from 'lucide-react';
import {
  DESIGN_PATTERNS,
  type DesignPattern,
  type PatternCategory,
} from '../../shared/patterns';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listUserBookmarks, setPatternBookmark } from '../lib/userData';
import { CategoryLabel, getCategoryColorClasses } from '../components/CategoryLabel';
import { CodeBlock } from '../components/CodeBlock';
import { PATTERN_COMPARISONS } from '../../shared/comparisons';
import { PatternComparisons } from '../components/PatternComparisons';
import { CustomPatternCompare } from '../components/CustomPatternCompare';
import { AnimatedHeading, PREMIUM_EASE, Reveal } from '../components/MotionPrimitives';

const CATEGORY_ORDER: PatternCategory[] = ['Creational', 'Structural', 'Behavioral'];
type FilterOption = 'All' | 'Saved' | PatternCategory;

interface PatternsPageProps {
  search?: string;
  onNavigate?: (path: string) => void;
  onReplaceSearch?: (nextSearch: string) => void;
}

export function PatternsPage({ search = '', onNavigate, onReplaceSearch }: PatternsPageProps) {
  const { user, authReady, profileReady, signInWithGoogle } = useAuth();
  const { showToast } = useToast();
  const uid = user?.uid ?? null;

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'catalog' | 'compare'>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    return params.get('view') === 'compare' ? 'compare' : 'catalog';
  });
  const [activeComparisonId, setActiveComparisonId] = useState<string>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const requested = params.get('compare');
    if (requested === 'custom') return 'custom';
    if (requested && PATTERN_COMPARISONS.some((c) => c.id === requested)) {
      return requested;
    }
    return PATTERN_COMPARISONS[0].id;
  });
  const [customPair, setCustomPair] = useState<[string, string]>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const aParam = params.get('a');
    const bParam = params.get('b');
    const validA = aParam && DESIGN_PATTERNS.some((p) => p.id === aParam) ? aParam : 'singleton';
    const validB =
      bParam && DESIGN_PATTERNS.some((p) => p.id === bParam) && bParam !== validA
        ? bParam
        : validA === 'factory-method'
          ? 'singleton'
          : 'factory-method';
    return [validA, validB];
  });
  const [showAllComparisons, setShowAllComparisons] = useState(false);

  const handleSetViewMode = useCallback(
    (nextMode: 'catalog' | 'compare') => {
      setViewMode(nextMode);
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      if (nextMode === 'compare') {
        params.set('view', 'compare');
      } else {
        params.delete('view');
        params.delete('compare');
        params.delete('a');
        params.delete('b');
      }
      const nextStr = params.toString();
      const nextSearch = nextStr ? `?${nextStr}` : '';
      if (onReplaceSearch) onReplaceSearch(nextSearch);
      else window.history.replaceState({}, '', `/patterns${nextSearch}`);
    },
    [onReplaceSearch]
  );

  const handleSelectComparison = useCallback(
    (nextId: string) => {
      setActiveComparisonId(nextId);
      setShowAllComparisons(false);
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      params.set('view', 'compare');
      params.set('compare', nextId);
      if (nextId === 'custom') {
        params.set('a', customPair[0]);
        params.set('b', customPair[1]);
      } else {
        params.delete('a');
        params.delete('b');
      }
      const nextSearch = `?${params.toString()}`;
      if (onReplaceSearch) onReplaceSearch(nextSearch);
      else window.history.replaceState({}, '', `/patterns${nextSearch}`);
    },
    [onReplaceSearch, customPair]
  );

  const handleChangeCustomPair = useCallback(
    (nextA: string, nextB: string) => {
      setCustomPair([nextA, nextB]);
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      params.set('view', 'compare');
      params.set('compare', 'custom');
      params.set('a', nextA);
      params.set('b', nextB);
      const nextSearch = `?${params.toString()}`;
      if (onReplaceSearch) onReplaceSearch(nextSearch);
      else window.history.replaceState({}, '', `/patterns${nextSearch}`);
    },
    [onReplaceSearch]
  );
  const [filter, setFilter] = useState<FilterOption>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    if (params.get('saved') === '1') return 'Saved';
    const param = params.get('category');
    if (param === 'Creational' || param === 'Structural' || param === 'Behavioral') {
      return param;
    }
    return 'All';
  });
  const [selected, setSelected] = useState<DesignPattern | null>(() => {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const patId = params.get('pattern');
    if (!patId) return null;
    return DESIGN_PATTERNS.find((p) => p.id === patId) ?? null;
  });
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => new Set());
  const [bookmarkBusyId, setBookmarkBusyId] = useState<string | null>(null);

  const prevSearchRef = useRef(search);

  // Sync URL query params when navigating within /patterns (e.g. from Command Palette or Menu)
  useEffect(() => {
    const prevSearch = prevSearchRef.current;
    prevSearchRef.current = search;

    const params = new URLSearchParams(search);
    if (params.get('saved') === '1') {
      setFilter(uid ? 'Saved' : 'All');
    } else {
      const cat = params.get('category');
      if (cat === 'Creational' || cat === 'Structural' || cat === 'Behavioral') {
        setFilter(cat);
      } else if (prevSearch !== search) {
        setFilter('All');
      }
    }
    const patId = params.get('pattern');
    if (patId) {
      const match = DESIGN_PATTERNS.find((p) => p.id === patId) ?? null;
      if (match) setSelected(match);
    } else if (prevSearch !== search) {
      setSelected(null);
    }
    if (params.get('view') === 'compare') {
      setViewMode('compare');
      const requested = params.get('compare');
      if (requested === 'custom') {
        setActiveComparisonId('custom');
        const aParam = params.get('a');
        const bParam = params.get('b');
        if (
          aParam &&
          bParam &&
          aParam !== bParam &&
          DESIGN_PATTERNS.some((p) => p.id === aParam) &&
          DESIGN_PATTERNS.some((p) => p.id === bParam)
        ) {
          setCustomPair([aParam, bParam]);
        }
      } else if (requested && PATTERN_COMPARISONS.some((c) => c.id === requested)) {
        setActiveComparisonId(requested);
      }
    } else if (prevSearch !== search) {
      setViewMode('catalog');
    }
  }, [search, uid]);

  const closeDrawer = useCallback(() => {
    setSelected(null);
    if (typeof window !== 'undefined' && window.location.search.includes('pattern=')) {
      const params = new URLSearchParams(window.location.search);
      params.delete('pattern');
      const nextStr = params.toString();
      const nextSearch = nextStr ? `?${nextStr}` : '';
      if (onReplaceSearch) onReplaceSearch(nextSearch);
      else window.history.replaceState({}, '', `/patterns${nextSearch}`);
    }
  }, [onReplaceSearch]);

  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setBookmarkedIds(new Set());
      setFilter((prev) => (prev === 'Saved' ? 'All' : prev));
      return;
    }
    if (!profileReady) return;

    let cancelled = false;
    listUserBookmarks(uid)
      .then((items) => {
        if (!cancelled) {
          setBookmarkedIds(new Set(items.map((b) => b.patternId)));
        }
      })
      .catch(() => {
        if (!cancelled) {
          showToast('Could not load your saved patterns.', 'error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, profileReady, uid, showToast]);

  const handleToggleBookmark = async (pattern: DesignPattern) => {
    if (!uid || !profileReady) {
      showToast('Sign in to save patterns to your account.', 'info');
      setSelected(null);
      if (onNavigate) onNavigate('/login');
      else void signInWithGoogle();
      return;
    }

    const currentlySaved = bookmarkedIds.has(pattern.id);
    setBookmarkBusyId(pattern.id);
    try {
      await setPatternBookmark(uid, pattern, !currentlySaved);
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (currentlySaved) next.delete(pattern.id);
        else next.add(pattern.id);
        return next;
      });
      showToast(currentlySaved ? 'Removed from saved patterns.' : 'Saved to your account.');
    } catch {
      showToast('Could not update bookmark. Please try again.', 'error');
    } finally {
      setBookmarkBusyId(null);
    }
  };

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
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
  }, [selected, closeDrawer]);

  const counts = useMemo(() => {
    const map: Record<FilterOption, number> = {
      All: DESIGN_PATTERNS.length,
      Saved: bookmarkedIds.size,
      Creational: 0,
      Structural: 0,
      Behavioral: 0,
    };
    for (const p of DESIGN_PATTERNS) {
      map[p.category] += 1;
    }
    return map;
  }, [bookmarkedIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESIGN_PATTERNS.filter((p) => {
      const matchesCat =
        filter === 'All'
          ? true
          : filter === 'Saved'
            ? bookmarkedIds.has(p.id)
            : p.category === filter;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.oneLiner.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.analogy.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [query, filter, bookmarkedIds]);

  const grouped = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: filtered.filter((p) => p.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filtered]);

  return (
    <div className="ev-page-ambient">
      <div
        className={`relative z-10 mx-auto px-5 sm:px-6 transition-[max-width] duration-200 ${
          viewMode === 'compare' ? 'max-w-7xl py-6 lg:py-8' : 'max-w-6xl py-12 lg:py-16'
        }`}
      >
      <div
        className={`grid ${
          viewMode === 'compare'
            ? 'gap-7 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-10'
            : 'gap-10 lg:grid-cols-12'
        }`}
      >
        {/* Sticky Left Index */}
        <aside className={viewMode === 'compare' ? '' : 'lg:col-span-3'}>
          <div className="lg:sticky lg:top-20">
            <AnimatedHeading
              text="Design patterns"
              className="font-display text-3xl font-extrabold tracking-[-0.03em] text-neutral-950 dark:text-white"
            />

            <Reveal immediate delay={0.12} y={10} className="mt-7">
              <div
                role="tablist"
                aria-label="Library view mode"
                className="relative mb-5 grid grid-cols-2 rounded-xl border hairline-rule bg-[var(--surface-subtle)] p-1"
              >
                {(['catalog', 'compare'] as const).map((mode) => {
                  const isActive = viewMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSetViewMode(mode)}
                      className={`relative z-10 rounded-lg py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
                        isActive
                          ? 'text-neutral-950 dark:text-white'
                          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="patternsViewModeThumb"
                          transition={{ duration: 0.24, ease: PREMIUM_EASE }}
                          className="absolute inset-0 -z-10 rounded-lg bg-[var(--surface-elevated)] shadow-xs"
                        />
                      )}
                      {mode === 'catalog' ? 'All 23' : 'Compare'}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {viewMode === 'catalog' ? (
                  <motion.div
                    key="sidebar-catalog"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                  >
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search patterns..."
                        aria-label="Search design patterns"
                        className="w-full rounded-xl border hairline-rule bg-[var(--surface-elevated)] py-2.5 pl-9 pr-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                      />
                    </div>

                    <div
                      role="group"
                      aria-label="Filter by category"
                      className="mt-5 flex flex-row flex-wrap gap-1 lg:flex-col lg:border-t lg:hairline-rule lg:pt-3"
                    >
                      {(['All', ...(uid ? (['Saved'] as const) : []), ...CATEGORY_ORDER] as FilterOption[]).map(
                        (cat) => {
                          const active = filter === cat;
                          const dotClass =
                            cat === 'All'
                              ? 'bg-neutral-400'
                              : cat === 'Saved'
                                ? 'bg-[#8b73ff]'
                                : getCategoryColorClasses(cat).dot;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setFilter(cat)}
                              className={`group relative z-10 flex items-center justify-between gap-4 rounded-full px-3.5 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                                active
                                  ? 'text-white dark:text-[#06081a]'
                                  : 'text-neutral-600 hover:bg-black/[0.04] hover:text-[#0c0e1f] dark:text-[#9c9eb8] dark:hover:bg-white/[0.05] dark:hover:text-white'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="patternsCategoryHighlight"
                                  transition={{ duration: 0.22, ease: PREMIUM_EASE }}
                                  className="absolute inset-0 -z-10 rounded-full bg-[#0c0e1f] dark:bg-white"
                                />
                              )}
                              <span className="inline-flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
                                <span>{cat}</span>
                              </span>
                              <span
                                className={`font-mono text-xs tabular-nums ${
                                  active ? 'opacity-80' : 'text-neutral-400'
                                }`}
                              >
                                {String(counts[cat]).padStart(2, '0')}
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="sidebar-compare"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                  >
                    <p className="mb-3 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Side-by-side blueprint guides for the most commonly confused GoF patterns.
                    </p>
                    <nav
                      aria-label="Comparison guides"
                      className="flex flex-col gap-1 border-t hairline-rule pt-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectComparison('custom')}
                        className={`relative z-10 mb-1.5 flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                          !showAllComparisons && activeComparisonId === 'custom'
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-600 hover:bg-neutral-950/[0.04] hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                        }`}
                      >
                        {!showAllComparisons && activeComparisonId === 'custom' && (
                          <motion.span
                            layoutId="patternsComparisonHighlight"
                            transition={{ duration: 0.22, ease: PREMIUM_EASE }}
                            className="absolute inset-0 -z-10 rounded-lg border hairline-rule bg-[var(--surface-elevated)] shadow-xs"
                          />
                        )}
                        <SlidersHorizontal
                          aria-hidden="true"
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            !showAllComparisons && activeComparisonId === 'custom'
                              ? 'text-[#5b3df5] dark:text-[#a796ff]'
                              : 'text-neutral-400 dark:text-neutral-500'
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-semibold leading-snug">
                            Compare any two
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-neutral-500 dark:text-neutral-400">
                            Pick from all 23 patterns
                          </span>
                        </span>
                      </button>

                      <div className="mb-1 px-3 pt-1.5 text-[11px] font-medium text-neutral-400 dark:text-neutral-500">
                        Curated guides
                      </div>

                      {PATTERN_COMPARISONS.map((pair, idx) => {
                        const isActive = !showAllComparisons && activeComparisonId === pair.id;
                        return (
                          <button
                            key={pair.id}
                            type="button"
                            onClick={() => handleSelectComparison(pair.id)}
                            className={`relative z-10 flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                              isActive
                                ? 'text-neutral-950 dark:text-white'
                                : 'text-neutral-600 hover:bg-neutral-950/[0.04] hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                            }`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="patternsComparisonHighlight"
                                transition={{ duration: 0.22, ease: PREMIUM_EASE }}
                                className="absolute inset-0 -z-10 rounded-lg border hairline-rule bg-[var(--surface-elevated)] shadow-xs"
                              />
                            )}
                            <span
                              className={`mt-0.5 font-mono text-xs tabular-nums ${
                                isActive
                                  ? 'font-semibold text-[#5b3df5] dark:text-[#a796ff]'
                                  : 'text-neutral-400 dark:text-neutral-500'
                              }`}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13.5px] font-semibold leading-snug">
                                {pair.title}
                              </span>
                              <span className="mt-0.5 block text-xs leading-snug text-neutral-500 dark:text-neutral-400">
                                {pair.subtitle}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </nav>
                  </motion.div>
                )}
              </AnimatePresence>
            </Reveal>
          </div>
        </aside>

        {/* Right Architectural Ledger Grid / Comparison Stage */}
        <div className={viewMode === 'compare' ? 'min-w-0' : 'lg:col-span-9'}>
          <AnimatePresence mode="wait" initial={false}>
            {viewMode === 'compare' ? (
              <motion.div
                key="view-compare"
                initial={{ opacity: 0, y: 12, filter: 'blur(2px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(2px)' }}
                transition={{ duration: 0.24, ease: PREMIUM_EASE }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {activeComparisonId === 'custom' && !showAllComparisons ? (
                    <motion.div
                      key="compare-custom"
                      initial={{ opacity: 0, y: 10, filter: 'blur(2px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -8, filter: 'blur(2px)' }}
                      transition={{ duration: 0.22, ease: PREMIUM_EASE }}
                    >
                      <CustomPatternCompare
                        patternAId={customPair[0]}
                        patternBId={customPair[1]}
                        onChangePair={handleChangeCustomPair}
                        onTryInWorkbench={
                          onNavigate
                            ? (patternName) =>
                                onNavigate(`/app?tab=recommend&pattern=${encodeURIComponent(patternName)}`)
                            : undefined
                        }
                        onSelectPatternId={(id) => {
                          const match = DESIGN_PATTERNS.find((p) => p.id === id);
                          if (match) setSelected(match);
                        }}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key="compare-curated"
                      initial={{ opacity: 0, y: 10, filter: 'blur(2px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -8, filter: 'blur(2px)' }}
                      transition={{ duration: 0.22, ease: PREMIUM_EASE }}
                    >
                      <PatternComparisons
                        activeId={activeComparisonId}
                        onSelectActiveId={handleSelectComparison}
                        showAll={showAllComparisons}
                        onToggleShowAll={setShowAllComparisons}
                        disableKeyboardNav={Boolean(selected) || activeComparisonId === 'custom'}
                        onTryInWorkbench={
                          onNavigate
                            ? (patternName) =>
                                onNavigate(`/app?tab=recommend&pattern=${encodeURIComponent(patternName)}`)
                            : undefined
                        }
                        onSelectPatternId={(id) => {
                          const match = DESIGN_PATTERNS.find((p) => p.id === id);
                          if (match) setSelected(match);
                        }}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                key="view-catalog"
                initial={{ opacity: 0, y: 14, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -10, filter: 'blur(2px)' }}
                transition={{ duration: 0.26, ease: PREMIUM_EASE }}
              >
              {grouped.length === 0 ? (
            <div className="rounded-2xl border border-dashed hairline-rule bg-[var(--surface-elevated)] px-6 py-16 text-center">
              <div
                aria-hidden="true"
                className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border hairline-rule bg-[var(--surface-subtle)] text-neutral-400"
              >
                {filter === 'Saved' ? (
                  <Bookmark className="h-5 w-5" />
                ) : (
                  <Search className="h-5 w-5" />
                )}
              </div>
              <p className="text-base font-semibold text-neutral-900 dark:text-white">
                {filter === 'Saved' && !query
                  ? 'No saved patterns yet'
                  : `No patterns matched “${query}”`}
              </p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-neutral-500 dark:text-neutral-400">
                {filter === 'Saved' && !query
                  ? 'Open any pattern and click Save to keep it bookmarked here.'
                  : 'Try a different keyword or reset the active category filter.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('All');
                  if (typeof window !== 'undefined') {
                    const params = new URLSearchParams(window.location.search);
                    params.delete('category');
                    params.delete('saved');
                    const nextStr = params.toString();
                    const nextSearch = nextStr ? `?${nextStr}` : '';
                    if (onReplaceSearch) onReplaceSearch(nextSearch);
                    else window.history.replaceState({}, '', `/patterns${nextSearch}`);
                  }
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border hairline-rule bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[#5b3df5] transition-colors hover:border-[#9e8aff]/70 cursor-pointer dark:text-[#c8bcff] dark:hover:border-[#8b73ff]/60"
              >
                Show all 23 patterns
              </button>
            </div>
          ) : (
            <div className="space-y-12">
              {grouped.map(({ category, items }) => (
                <section key={category}>
                  <div className="flex items-center gap-3 border-b hairline-rule pb-3">
                    <CategoryLabel category={category} />
                    <span className="font-mono text-xs tabular-nums text-neutral-400">
                      · {items.length}
                    </span>
                  </div>

                  <div className="grid divide-y hairline-rule sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-[var(--rule-hairline)] sm:border-b sm:hairline-rule">
                    {items.map((pattern, idx) => (
                      <motion.button
                        key={pattern.id}
                        layout
                        type="button"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.3,
                          delay: Math.min(idx * 0.025, 0.2),
                          ease: PREMIUM_EASE,
                        }}
                        onClick={() => setSelected(pattern)}
                        className="group flex h-full flex-col justify-between bg-[var(--surface-elevated)] p-6 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8b73ff] dark:hover:bg-[#0c0f28]"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-neutral-950 transition-colors group-hover:text-[#5b3df5] dark:text-white dark:group-hover:text-[#dcd5ff]">
                              <span>{pattern.name}</span>
                              {bookmarkedIds.has(pattern.id) && (
                                <Bookmark
                                  className="h-3.5 w-3.5 shrink-0 fill-[#5b3df5] text-[#5b3df5] dark:fill-[#a796ff] dark:text-[#a796ff]"
                                  aria-label="Saved"
                                />
                              )}
                            </h2>
                            <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-neutral-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#5b3df5] dark:text-neutral-600 dark:group-hover:text-[#b4a6ff]" />
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                            {pattern.oneLiner}
                          </p>
                        </div>
                      </motion.button>
                    ))}
                    {items.length % 2 === 1 && (
                      <div aria-hidden="true" className="hidden bg-[var(--surface-canvas)] sm:block" />
                    )}
                  </div>
                </section>
              ))}
            </div>
              )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right Slide-Over Pattern Detail Drawer (portaled to body so it always fills the viewport) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selected && (
              <div className="fixed inset-0 z-50 flex h-dvh w-full justify-end">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  onClick={closeDrawer}
                  className="absolute inset-0 bg-neutral-950/45 backdrop-blur-xs"
                />
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="pattern-drawer-title"
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ duration: 0.34, ease: PREMIUM_EASE }}
                  className="relative z-10 h-full w-full max-w-xl overflow-y-auto overscroll-contain border-l hairline-rule bg-[var(--surface-elevated)] shadow-2xl"
                >
                  <div className="min-h-full p-6 sm:p-8">
                    <div className="flex items-start justify-between gap-4 border-b hairline-rule pb-5">
                      <div>
                        <CategoryLabel category={selected.category} />
                        <h2
                          id="pattern-drawer-title"
                          className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white"
                        >
                          {selected.name}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={bookmarkBusyId === selected.id}
                          onClick={() => void handleToggleBookmark(selected)}
                          aria-label={
                            bookmarkedIds.has(selected.id)
                              ? 'Remove from saved patterns'
                              : 'Save pattern to your account'
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            bookmarkedIds.has(selected.id)
                              ? 'border-[#c4b8ff] bg-[#f2efff] text-[#5b3df5] dark:border-[#4b38b3]/65 dark:bg-[#231a54]/60 dark:text-[#c8bcff]'
                              : 'hairline-rule text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white'
                          }`}
                        >
                          <Bookmark
                            className={`h-4 w-4 ${
                              bookmarkedIds.has(selected.id) ? 'fill-current' : ''
                            }`}
                          />
                          <span>{bookmarkedIds.has(selected.id) ? 'Saved' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={closeDrawer}
                          aria-label="Close pattern details"
                          className="rounded-lg p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-6 text-base leading-relaxed text-neutral-700 dark:text-neutral-300">
                      {selected.summary}
                    </p>

                    <div className="mt-6 rounded-xl border hairline-rule bg-[var(--surface-subtle)] p-5">
                      <h3 className="text-xs font-semibold text-[#5b3df5] dark:text-[#a796ff]">
                        Everyday analogy
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                        {selected.analogy}
                      </p>
                    </div>

                    <div className="mt-6 grid gap-5 sm:grid-cols-2">
                      <div>
                        <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                          When to use it
                        </h3>
                        <ul className="mt-2 space-y-2">
                          {selected.whenToUse.map((tip, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300"
                            >
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                          When to skip it
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
                          {selected.whenNotToUse}
                        </p>
                      </div>
                    </div>

                    <div className="mt-7">
                      <CodeBlock
                        label={`${selected.exampleLanguage} example`}
                        code={selected.exampleCode}
                        maxHeightClass="max-h-none"
                      />
                    </div>

                    {onNavigate && (
                      <div className="mt-7 flex items-center justify-between gap-4 border-t hairline-rule pt-5">
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Want to see this pattern on a real problem?
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const name = selected.name;
                            setSelected(null);
                            onNavigate(`/app?tab=recommend&pattern=${encodeURIComponent(name)}`);
                          }}
                          className="ev-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-medium cursor-pointer"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          <span>Open in Pattern Lab</span>
                        </button>
                      </div>
                    )}
                  </div>
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
      </div>
    </div>
  );
}
