import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import {
  ALLOWED_LANGUAGES,
  CATEGORY_META,
  DESIGN_PATTERNS,
  type DesignPattern,
  type SupportedLanguage,
} from '../../shared/patterns';
import { PATTERN_LANGUAGE_TIPS } from '../../shared/comparisons';
import { useAuth } from '../context/AuthContext';
import { getCategoryColorClasses } from './CategoryLabel';
import { CodeBlock } from './CodeBlock';
import { PatternPicker } from './PatternPicker';
import { PREMIUM_EASE } from './MotionPrimitives';

interface CustomPatternCompareProps {
  patternAId: string;
  patternBId: string;
  onChangePair: (nextAId: string, nextBId: string) => void;
  onSelectPatternId: (patternId: string) => void;
  onTryInWorkbench?: (patternName: string) => void;
}

const POPULAR_COMBOS: Array<{ label: string; a: string; b: string }> = [
  { label: 'Singleton vs Factory Method', a: 'singleton', b: 'factory-method' },
  { label: 'Proxy vs Decorator', a: 'proxy', b: 'decorator' },
  { label: 'Observer vs Strategy', a: 'observer', b: 'strategy' },
  { label: 'Composite vs Flyweight', a: 'composite', b: 'flyweight' },
];

type MatrixKey = 'oneLiner' | 'summary' | 'whenToUse' | 'whenNotToUse' | 'languageTip' | 'analogy';

const ROWS: Array<{ key: MatrixKey; label: string }> = [
  { key: 'oneLiner', label: 'Core goal' },
  { key: 'summary', label: 'How it works' },
  { key: 'whenToUse', label: 'When to pick it' },
  { key: 'whenNotToUse', label: 'When to skip' },
  { key: 'languageTip', label: 'Language tip' },
  { key: 'analogy', label: 'Analogy' },
];

function describeRelationship(a: DesignPattern, b: DesignPattern): string {
  if (a.category === b.category) {
    return `Both are ${a.category} patterns — ${CATEGORY_META[a.category].description.toLowerCase()}`;
  }
  return `${a.category} vs ${b.category} — comparing two different families side by side so you can pick the right structure.`;
}

export function CustomPatternCompare({
  patternAId,
  patternBId,
  onChangePair,
  onSelectPatternId,
  onTryInWorkbench,
}: CustomPatternCompareProps) {
  const { profile } = useAuth();
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(() =>
    profile?.preferredLanguage && ALLOWED_LANGUAGES.includes(profile.preferredLanguage)
      ? profile.preferredLanguage
      : 'JavaScript'
  );
  const [hoveredRow, setHoveredRow] = useState<MatrixKey | null>(null);
  const [swapSpin, setSwapSpin] = useState(0);

  const patternA = useMemo(
    () => DESIGN_PATTERNS.find((p) => p.id === patternAId) ?? DESIGN_PATTERNS[0],
    [patternAId]
  );
  const patternB = useMemo(() => {
    const found = DESIGN_PATTERNS.find((p) => p.id === patternBId);
    if (found && found.id !== patternA.id) return found;
    return DESIGN_PATTERNS.find((p) => p.id !== patternA.id) ?? DESIGN_PATTERNS[1];
  }, [patternBId, patternA.id]);

  const handleSwap = () => {
    setSwapSpin((s) => s + 180);
    onChangePair(patternB.id, patternA.id);
  };

  const renderCellContent = (pattern: DesignPattern, key: MatrixKey) => {
    switch (key) {
      case 'oneLiner':
        return (
          <p className="max-w-[46ch] text-[15px] font-medium leading-[1.5] text-neutral-950 dark:text-white">
            {pattern.oneLiner}
          </p>
        );
      case 'summary':
        return (
          <p className="max-w-[48ch] text-[14px] leading-[1.6] text-neutral-700 dark:text-[#dfe3ec]">
            {pattern.summary}
          </p>
        );
      case 'whenToUse':
        return (
          <ul className="max-w-[48ch] space-y-1.5 text-[14px] leading-[1.55] text-neutral-700 dark:text-[#d5dae6]">
            {pattern.whenToUse.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        );
      case 'whenNotToUse':
        return (
          <p className="max-w-[48ch] text-[14px] leading-[1.6] text-amber-950/90 dark:text-amber-100/90">
            {pattern.whenNotToUse}
          </p>
        );
      case 'languageTip':
        return (
          <p className="max-w-[48ch] text-[14px] leading-[1.6] text-[#1d1450]/90 dark:text-[#f4f1ff]/90">
            {PATTERN_LANGUAGE_TIPS[pattern.id]?.[selectedLang] ??
              'Use idiomatic interfaces or functions matching this language.'}
          </p>
        );
      case 'analogy':
        return (
          <p className="max-w-[48ch] text-[14px] italic leading-[1.6] text-neutral-600 dark:text-neutral-300">
            {pattern.analogy}
          </p>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Relationship Summary */}
      <div className="border-b hairline-rule pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
              Custom comparison · Pick any 2 of {DESIGN_PATTERNS.length} patterns
            </p>
            <h2 className="mt-1.5 font-display text-[1.75rem] font-extrabold tracking-[-0.03em] text-neutral-950 [text-wrap:balance] sm:text-[2.1rem] sm:leading-[1.12] dark:text-white">
              Compare any two patterns
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Language focus for tips"
            className="inline-flex flex-wrap items-center rounded-lg border hairline-rule bg-[var(--surface-subtle)] p-0.5"
          >
            {ALLOWED_LANGUAGES.map((lang) => {
              const active = selectedLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedLang(lang)}
                  className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-neutral-950 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="customCompareLang"
                      transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                      className="absolute inset-0 -z-10 rounded-md bg-[var(--surface-elevated)] shadow-xs"
                    />
                  )}
                  {lang}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-2 max-w-[66ch] text-[15px] leading-[1.6] text-neutral-700 dark:text-[#d4d9e5]">
          {describeRelationship(patternA, patternB)}
        </p>

        {/* Dual Searchable Pattern Pickers + Animated Swap Control */}
        <div className="mt-5 grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <PatternPicker
            id="compare-picker-a"
            label="First pattern"
            value={patternA.id}
            otherValue={patternB.id}
            onChange={(nextA) => onChangePair(nextA, patternB.id)}
            onSwapWithOther={handleSwap}
            align="left"
          />

          <motion.button
            type="button"
            onClick={handleSwap}
            animate={{ rotate: swapSpin }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.28, ease: PREMIUM_EASE }}
            aria-label={`Swap ${patternA.name} and ${patternB.name}`}
            title="Swap patterns"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border hairline-rule bg-[var(--surface-elevated)] text-neutral-600 transition-colors hover:border-[#6d4aff]/60 hover:text-[#5b3df5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:text-neutral-300 dark:hover:border-[#6d4aff]/55 dark:hover:text-[#dcd5ff]"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </motion.button>

          <PatternPicker
            id="compare-picker-b"
            label="Second pattern"
            value={patternB.id}
            otherValue={patternA.id}
            onChange={(nextB) => onChangePair(patternA.id, nextB)}
            onSwapWithOther={handleSwap}
            align="right"
          />
        </div>

        {/* Popular Combo Quick Jumps */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="font-medium text-neutral-500 dark:text-neutral-400">Popular:</span>
          {POPULAR_COMBOS.map((combo) => {
            const isCurrent =
              (patternA.id === combo.a && patternB.id === combo.b) ||
              (patternA.id === combo.b && patternB.id === combo.a);
            return (
              <button
                key={combo.label}
                type="button"
                onClick={() => onChangePair(combo.a, combo.b)}
                className={`transition-colors duration-150 cursor-pointer whitespace-nowrap underline-offset-4 ${
                  isCurrent
                    ? 'font-semibold text-[#5b3df5] underline dark:text-[#c8bcff]'
                    : 'text-neutral-600 hover:text-neutral-950 hover:underline dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {combo.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Side-by-Side Comparison Matrix — identical visual system to curated guides */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${patternA.id}-vs-${patternB.id}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: PREMIUM_EASE }}
        >
          {/* Column Headers */}
          <div className="grid border-b hairline-rule md:grid-cols-[148px_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="hidden items-end px-5 py-4 md:flex">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Dimension
              </span>
            </div>

            {[patternA, patternB].map((pat) => {
              const catStyles = getCategoryColorClasses(pat.category);
              return (
                <div
                  key={`head-${pat.id}`}
                  className="flex items-start justify-between gap-3 border-t hairline-rule px-5 py-4 md:border-l md:border-t-0"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPatternId(pat.id)}
                    className="group flex min-w-0 flex-col items-start gap-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] rounded-sm"
                  >
                    <span className={`text-xs font-semibold ${catStyles.text}`}>
                      {pat.category}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-display text-lg font-bold tracking-[-0.02em] text-neutral-950 transition-colors group-hover:text-[#5b3df5] sm:text-xl dark:text-white dark:group-hover:text-[#dcd5ff]">
                      <span>{pat.name}</span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="h-4 w-4 text-neutral-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#5b3df5] dark:text-neutral-500 dark:group-hover:text-[#b4a6ff]"
                      />
                    </span>
                  </button>

                  {onTryInWorkbench && (
                    <button
                      type="button"
                      onClick={() => onTryInWorkbench(pat.name)}
                      className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-lg border hairline-rule px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:border-[#6d4aff]/60 hover:text-[#5b3df5] cursor-pointer whitespace-nowrap dark:text-neutral-300 dark:hover:border-[#6d4aff]/55 dark:hover:text-[#dcd5ff]"
                    >
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      <span>Try</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Matrix Rows */}
          <div className="divide-y hairline-rule border-b hairline-rule">
            {ROWS.map((row) => {
              const isRowHovered = hoveredRow === row.key;
              const isTrapRow = row.key === 'whenNotToUse';
              const isLangRow = row.key === 'languageTip';
              const rowLabel = isLangRow ? `In ${selectedLang}` : row.label;
              return (
                <div
                  key={row.key}
                  onMouseEnter={() => setHoveredRow(row.key)}
                  onMouseLeave={() => setHoveredRow(null)}
                  className={`grid transition-colors duration-150 md:grid-cols-[148px_minmax(0,1fr)_minmax(0,1fr)] ${
                    isRowHovered
                      ? isTrapRow
                        ? 'bg-amber-500/[0.08] dark:bg-amber-400/[0.08]'
                        : isLangRow
                          ? 'bg-[#6d4aff]/[0.08] dark:bg-[#8b73ff]/[0.1]'
                          : 'bg-[#6d4aff]/[0.05] dark:bg-[#8b73ff]/[0.07]'
                      : isTrapRow
                        ? 'bg-amber-500/[0.035] dark:bg-amber-400/[0.04]'
                        : isLangRow
                          ? 'bg-[#6d4aff]/[0.03] dark:bg-[#8b73ff]/[0.045]'
                          : 'even:bg-neutral-950/[0.015] dark:even:bg-white/[0.018]'
                  }`}
                >
                  <div className="px-5 pt-4 pb-1 md:flex md:items-start md:py-4">
                    <span
                      className={`text-[13px] font-semibold transition-colors duration-150 ${
                        isTrapRow
                          ? isRowHovered
                            ? 'text-amber-800 dark:text-amber-200'
                            : 'text-amber-700 dark:text-amber-300'
                          : isLangRow
                            ? isRowHovered
                              ? 'text-[#392796] dark:text-[#dcd5ff]'
                              : 'text-[#5b3df5] dark:text-[#c8bcff]'
                            : isRowHovered
                              ? 'text-[#5b3df5] dark:text-[#c8bcff]'
                              : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {rowLabel}
                    </span>
                  </div>

                  {[patternA, patternB].map((pat) => (
                    <div
                      key={`${row.key}-${pat.id}`}
                      className="px-5 pb-4 pt-1 md:border-l md:hairline-rule md:py-4"
                    >
                      <span className="mb-1 block text-xs font-medium text-neutral-500 md:hidden dark:text-neutral-400">
                        {pat.name}
                      </span>
                      {renderCellContent(pat, row.key)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Side-by-Side Real Code Examples */}
          <section className="pt-9">
            <div className="mb-4">
              <h3 className="font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Reference code side-by-side
              </h3>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                Compare each pattern’s canonical implementation from the PatternPilot library.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <CodeBlock
                label={`${patternA.name} · ${patternA.exampleLanguage}`}
                code={patternA.exampleCode}
                maxHeightClass="max-h-[340px]"
              />
              <CodeBlock
                label={`${patternB.name} · ${patternB.exampleLanguage}`}
                code={patternB.exampleCode}
                maxHeightClass="max-h-[340px]"
              />
            </div>
          </section>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
