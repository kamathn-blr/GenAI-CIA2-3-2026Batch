import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, Check, ChevronDown, Search } from 'lucide-react';
import {
  DESIGN_PATTERNS,
  type DesignPattern,
  type PatternCategory,
} from '../../shared/patterns';
import { getCategoryColorClasses } from './CategoryLabel';
import { PREMIUM_EASE } from './MotionPrimitives';

type PickerFilter = 'All' | PatternCategory;
const FILTERS: PickerFilter[] = ['All', 'Creational', 'Structural', 'Behavioral'];

interface PatternPickerProps {
  id?: string;
  label: string;
  value: string;
  otherValue: string;
  onChange: (patternId: string) => void;
  onSwapWithOther: () => void;
  align?: 'left' | 'right';
}

export function PatternPicker({
  id,
  label,
  value,
  otherValue,
  onChange,
  onSwapWithOther,
  align = 'left',
}: PatternPickerProps) {
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<PickerFilter>('All');
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selected = DESIGN_PATTERNS.find((p) => p.id === value) ?? DESIGN_PATTERNS[0];
  const selectedStyles = getCategoryColorClasses(selected.category);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESIGN_PATTERNS.filter((p) => {
      if (catFilter !== 'All' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.oneLiner.toLowerCase().includes(q)
      );
    });
  }, [query, catFilter]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, catFilter]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const optionEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
    optionEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);

    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleChoose = (pattern: DesignPattern) => {
    if (pattern.id === otherValue) {
      onSwapWithOther();
    } else if (pattern.id !== value) {
      onChange(pattern.id);
    }
    setOpen(false);
    setQuery('');
    setCatFilter('All');
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) handleChoose(target);
    }
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
          open
            ? 'border-[#6d4aff]/65 bg-[var(--surface-elevated)] shadow-sm dark:border-[#9e8aff]/60 dark:bg-[#0e1230]'
            : 'hairline-rule bg-[var(--surface-elevated)] hover:border-neutral-300 dark:hover:border-white/20'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-neutral-400 dark:text-neutral-500">{label}</span>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
              ·
            </span>
            <span className={`font-semibold ${selectedStyles.text}`}>{selected.category}</span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={selected.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: PREMIUM_EASE }}
              className="mt-0.5 block truncate font-display text-lg font-bold tracking-[-0.02em] text-neutral-950 dark:text-white"
            >
              {selected.name}
            </motion.span>
          </AnimatePresence>
        </div>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 ease-out group-hover:text-neutral-700 dark:text-neutral-500 dark:group-hover:text-neutral-200 ${
            open ? 'rotate-180 text-[#5b3df5] dark:text-[#a796ff]' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={listboxId}
            role="dialog"
            aria-label={`Choose ${label}`}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: PREMIUM_EASE }}
            className={`absolute top-[calc(100%+8px)] z-50 w-full min-w-[300px] max-w-[min(420px,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-neutral-200/95 bg-white/98 shadow-[0_24px_60px_-16px_rgba(14,16,21,0.28)] backdrop-blur-xl dark:border-white/12 dark:bg-[#06081a]/98 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.82)] ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {/* Search Input */}
            <div className="border-b hairline-rule p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search 23 patterns..."
                  aria-label="Search patterns"
                  className="w-full rounded-lg border hairline-rule bg-[var(--surface-canvas)] py-2 pl-9 pr-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-[#8b73ff] focus:outline-none focus:ring-2 focus:ring-[#8b73ff]/20 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>

              {/* Category Filter Strip */}
              <div
                role="tablist"
                aria-label="Filter pattern category"
                className="mt-2.5 flex items-center gap-1"
              >
                {FILTERS.map((cat) => {
                  const isActive = catFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setCatFilter(cat)}
                      className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'text-neutral-950 dark:text-white'
                          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={`pickerCat-${generatedId}`}
                          transition={{ duration: 0.18, ease: PREMIUM_EASE }}
                          className="absolute inset-0 -z-10 rounded-md bg-neutral-950/[0.06] dark:bg-white/[0.1]"
                        />
                      )}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Pattern List */}
            <div ref={listRef} role="listbox" className="max-h-[300px] overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No patterns matched “{query}”.
                </p>
              ) : (
                filtered.map((pattern, idx) => {
                  const isCurrent = pattern.id === value;
                  const isOther = pattern.id === otherValue;
                  const isHighlighted = idx === activeIndex;
                  const catStyles = getCategoryColorClasses(pattern.category);
                  return (
                    <button
                      key={pattern.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrent}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleChoose(pattern)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-100 cursor-pointer ${
                        isCurrent
                          ? 'bg-[#6d4aff]/[0.1] dark:bg-[#8b73ff]/[0.16]'
                          : isHighlighted
                            ? 'bg-neutral-100 dark:bg-white/[0.06]'
                            : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${catStyles.dot}`} aria-hidden="true" />
                          <span className="truncate font-display text-sm font-semibold text-neutral-950 dark:text-white">
                            {pattern.name}
                          </span>
                          <span className="shrink-0 text-[11px] text-neutral-400 dark:text-neutral-500">
                            {pattern.category}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 pl-3.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {pattern.oneLiner}
                        </p>
                      </div>

                      <span className="mt-1 shrink-0 text-neutral-400">
                        {isCurrent ? (
                          <Check className="h-4 w-4 text-[#5b3df5] dark:text-[#a796ff]" aria-hidden="true" />
                        ) : isOther ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5b3df5] dark:text-[#a796ff]">
                            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                            <span>Swap</span>
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
