import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  LayoutGrid,
  Layers,
} from 'lucide-react';
import {
  PATTERN_COMPARISONS,
  type PatternComparison,
} from '../../shared/comparisons';
import { ALLOWED_LANGUAGES, type SupportedLanguage } from '../../shared/patterns';
import { useAuth } from '../context/AuthContext';
import { getCategoryColorClasses } from './CategoryLabel';
import { CodeBlock } from './CodeBlock';
import { PREMIUM_EASE } from './MotionPrimitives';

interface PatternComparisonsProps {
  activeId: string;
  onSelectActiveId: (id: string) => void;
  showAll: boolean;
  onToggleShowAll: (showAll: boolean) => void;
  onSelectPatternId: (patternId: string) => void;
  onTryInWorkbench?: (patternName: string) => void;
  disableKeyboardNav?: boolean;
}

const MATRIX_ROWS: Array<{
  key: 'goal' | 'whenToPick' | 'keyClue' | 'commonTrap' | 'languageNote' | 'analogy';
  label: string;
}> = [
  { key: 'goal', label: 'Core goal' },
  { key: 'whenToPick', label: 'When to pick it' },
  { key: 'keyClue', label: 'Code clue' },
  { key: 'commonTrap', label: 'Common trap' },
  { key: 'languageNote', label: 'Language tip' },
  { key: 'analogy', label: 'Analogy' },
];

/** Interactive architectural schematic linked two-ways to the hovered/active pattern column. */
function InteractiveSchematic({
  id,
  activePatternId,
  onHoverPattern,
}: {
  id: string;
  activePatternId: string | null;
  onHoverPattern: (patternId: string | null) => void;
}) {
  const strokePrimary = 'stroke-[#232645] dark:stroke-[#e2e4f5]';
  const strokeMuted = 'stroke-[#c7cae0] dark:stroke-[#43486e]';
  const strokeAccent = 'stroke-[#6d4aff] dark:stroke-[#a796ff]';
  const strokeAlt = 'stroke-amber-600 dark:stroke-amber-400';
  const strokeThird = 'stroke-cyan-600 dark:stroke-cyan-400';
  const fillAccent = 'fill-[#6d4aff]/14 dark:fill-[#8b73ff]/22';
  const fillAlt = 'fill-amber-500/14 dark:fill-amber-400/20';
  const fillThird = 'fill-cyan-500/14 dark:fill-cyan-400/20';
  const textClass = 'fill-[#6c7090] dark:fill-[#9c9eb8] text-[9px] font-mono';

  const groupClass = (pid: string) => {
    const dimmed = activePatternId !== null && activePatternId !== pid;
    return `cursor-pointer transition-opacity duration-200 ease-out ${
      dimmed ? 'opacity-25' : 'opacity-100'
    }`;
  };

  if (id === 'strategy-vs-state') {
    return (
      <svg
        viewBox="0 0 340 66"
        className="h-[64px] w-full max-w-[340px]"
        aria-label="Strategy vs State structural diagram"
        onMouseLeave={() => onHoverPattern(null)}
      >
        <g
          className={groupClass('strategy')}
          onMouseEnter={() => onHoverPattern('strategy')}
        >
          <rect x="0" y="0" width="160" height="66" fill="transparent" />
          <text x="6" y="12" className={textClass}>strategy · caller picks</text>
          <rect x="6" y="25" width="34" height="22" rx="4" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
          <line x1="40" y1="36" x2="72" y2="23" className={strokeAccent} strokeWidth="1.25" />
          <line x1="40" y1="36" x2="72" y2="36" className={strokeMuted} strokeWidth="1.1" strokeDasharray="3 3" />
          <line x1="40" y1="36" x2="72" y2="49" className={strokeMuted} strokeWidth="1.1" strokeDasharray="3 3" />
          <rect x="72" y="16" width="52" height="13" rx="3" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
          <rect x="72" y="31" width="52" height="10" rx="3" fill="none" className={strokeMuted} strokeWidth="1" />
          <rect x="72" y="44" width="52" height="10" rx="3" fill="none" className={strokeMuted} strokeWidth="1" />
        </g>

        <line x1="168" y1="10" x2="168" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

        <g
          className={groupClass('state')}
          onMouseEnter={() => onHoverPattern('state')}
        >
          <rect x="176" y="0" width="164" height="66" fill="transparent" />
          <text x="190" y="12" className={textClass}>state · self-transitions</text>
          <circle cx="208" cy="36" r="11" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
          <circle cx="258" cy="36" r="11" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="308" cy="36" r="11" fill="none" className={strokeMuted} strokeWidth="1.2" />
          <path d="M219 36 L245 36" className={strokeAlt} strokeWidth="1.25" />
          <path d="M241 32.5 L246 36 L241 39.5" fill="none" className={strokeAlt} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M269 36 L295 36" className={strokePrimary} strokeWidth="1.2" />
          <path d="M291 32.5 L296 36 L291 39.5" fill="none" className={strokePrimary} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M308 47 C308 60, 208 60, 208 48" fill="none" className={strokeMuted} strokeWidth="1.1" strokeDasharray="3 3" />
        </g>
      </svg>
    );
  }

  if (id === 'factory-method-vs-abstract-factory') {
    return (
      <svg
        viewBox="0 0 340 66"
        className="h-[64px] w-full max-w-[340px]"
        aria-label="Factory Method vs Abstract Factory structural diagram"
        onMouseLeave={() => onHoverPattern(null)}
      >
        <g
          className={groupClass('factory-method')}
          onMouseEnter={() => onHoverPattern('factory-method')}
        >
          <rect x="0" y="0" width="160" height="66" fill="transparent" />
          <text x="6" y="12" className={textClass}>factory · one product</text>
          <rect x="6" y="25" width="48" height="22" rx="4" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
          <line x1="54" y1="36" x2="88" y2="36" className={strokeAccent} strokeWidth="1.25" />
          <path d="M84 32.5 L89 36 L84 39.5" fill="none" className={strokeAccent} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="92" y="25" width="38" height="22" rx="4" fill="none" className={strokePrimary} strokeWidth="1.2" />
        </g>

        <line x1="168" y1="10" x2="168" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

        <g
          className={groupClass('abstract-factory')}
          onMouseEnter={() => onHoverPattern('abstract-factory')}
        >
          <rect x="176" y="0" width="164" height="66" fill="transparent" />
          <text x="190" y="12" className={textClass}>abstract · family set</text>
          <rect x="190" y="25" width="46" height="22" rx="4" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
          <line x1="236" y1="36" x2="262" y2="22" className={strokeAlt} strokeWidth="1.2" />
          <line x1="236" y1="36" x2="262" y2="36" className={strokeAlt} strokeWidth="1.2" />
          <line x1="236" y1="36" x2="262" y2="50" className={strokeAlt} strokeWidth="1.2" />
          <rect x="264" y="16" width="58" height="11" rx="3" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.1" />
          <rect x="264" y="30.5" width="58" height="11" rx="3" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.1" />
          <rect x="264" y="45" width="58" height="11" rx="3" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.1" />
        </g>
      </svg>
    );
  }

  if (id === 'adapter-decorator-facade') {
    return (
      <svg
        viewBox="0 0 340 66"
        className="h-[64px] w-full max-w-[340px]"
        aria-label="Adapter vs Decorator vs Facade structural diagram"
        onMouseLeave={() => onHoverPattern(null)}
      >
        <g
          className={groupClass('adapter')}
          onMouseEnter={() => onHoverPattern('adapter')}
        >
          <rect x="0" y="0" width="106" height="66" fill="transparent" />
          <text x="6" y="12" className={textClass}>adapter</text>
          <circle cx="16" cy="36" r="9" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <rect x="33" y="27" width="22" height="18" rx="3" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
          <rect x="63" y="27" width="19" height="18" rx="2" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <line x1="25" y1="36" x2="33" y2="36" className={strokeAccent} strokeWidth="1.25" />
          <line x1="55" y1="36" x2="63" y2="36" className={strokeAccent} strokeWidth="1.25" />
        </g>

        <line x1="108" y1="10" x2="108" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

        <g
          className={groupClass('decorator')}
          onMouseEnter={() => onHoverPattern('decorator')}
        >
          <rect x="112" y="0" width="106" height="66" fill="transparent" />
          <text x="128" y="12" className={textClass}>decorator</text>
          <rect x="128" y="18" width="60" height="36" rx="8" fill="none" className={strokeMuted} strokeWidth="1.1" strokeDasharray="3 2" />
          <rect x="137" y="25" width="42" height="22" rx="6" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
          <rect x="148" y="31" width="20" height="10" rx="3" fill="none" className={strokePrimary} strokeWidth="1.2" />
        </g>

        <line x1="214" y1="10" x2="214" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

        <g
          className={groupClass('facade')}
          onMouseEnter={() => onHoverPattern('facade')}
        >
          <rect x="218" y="0" width="122" height="66" fill="transparent" />
          <text x="232" y="12" className={textClass}>facade</text>
          <rect x="230" y="25" width="26" height="22" rx="4" className={`${fillThird} ${strokeThird}`} strokeWidth="1.25" />
          <line x1="256" y1="36" x2="278" y2="23" className={strokeThird} strokeWidth="1.1" />
          <line x1="256" y1="36" x2="278" y2="36" className={strokeThird} strokeWidth="1.1" />
          <line x1="256" y1="36" x2="278" y2="49" className={strokeThird} strokeWidth="1.1" />
          <rect x="280" y="17" width="48" height="11" rx="3" fill="none" className={strokePrimary} strokeWidth="1.1" />
          <rect x="280" y="30.5" width="48" height="11" rx="3" fill="none" className={strokePrimary} strokeWidth="1.1" />
          <rect x="280" y="44" width="48" height="11" rx="3" fill="none" className={strokePrimary} strokeWidth="1.1" />
        </g>
      </svg>
    );
  }

  if (id === 'observer-vs-mediator') {
    return (
      <svg
        viewBox="0 0 340 66"
        className="h-[64px] w-full max-w-[340px]"
        aria-label="Observer vs Mediator structural diagram"
        onMouseLeave={() => onHoverPattern(null)}
      >
        <g
          className={groupClass('observer')}
          onMouseEnter={() => onHoverPattern('observer')}
        >
          <rect x="0" y="0" width="160" height="66" fill="transparent" />
          <text x="6" y="12" className={textClass}>observer · broadcast</text>
          <circle cx="24" cy="36" r="11" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
          <line x1="35" y1="36" x2="88" y2="21" className={strokeAccent} strokeWidth="1.2" />
          <line x1="35" y1="36" x2="88" y2="36" className={strokeAccent} strokeWidth="1.2" />
          <line x1="35" y1="36" x2="88" y2="51" className={strokeAccent} strokeWidth="1.2" />
          <circle cx="96" cy="21" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="96" cy="36" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="96" cy="51" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
        </g>

        <line x1="168" y1="10" x2="168" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

        <g
          className={groupClass('mediator')}
          onMouseEnter={() => onHoverPattern('mediator')}
        >
          <rect x="176" y="0" width="164" height="66" fill="transparent" />
          <text x="190" y="12" className={textClass}>mediator · central hub</text>
          <circle cx="256" cy="36" r="10" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
          <circle cx="204" cy="24" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="204" cy="48" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="308" cy="24" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <circle cx="308" cy="48" r="6" fill="none" className={strokePrimary} strokeWidth="1.2" />
          <line x1="210" y1="26" x2="246" y2="34" className={strokeAlt} strokeWidth="1.15" />
          <line x1="210" y1="46" x2="246" y2="38" className={strokeAlt} strokeWidth="1.15" />
          <line x1="302" y1="26" x2="266" y2="34" className={strokeAlt} strokeWidth="1.15" />
          <line x1="302" y1="46" x2="266" y2="38" className={strokeAlt} strokeWidth="1.15" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 340 66"
      className="h-[64px] w-full max-w-[340px]"
      aria-label="Builder vs Prototype structural diagram"
      onMouseLeave={() => onHoverPattern(null)}
    >
      <g
        className={groupClass('builder')}
        onMouseEnter={() => onHoverPattern('builder')}
      >
        <rect x="0" y="0" width="160" height="66" fill="transparent" />
        <text x="6" y="12" className={textClass}>builder · step-by-step</text>
        <rect x="6" y="29" width="22" height="14" rx="3" fill="none" className={strokePrimary} strokeWidth="1.2" />
        <line x1="28" y1="36" x2="40" y2="36" className={strokeMuted} strokeWidth="1.2" />
        <rect x="40" y="26" width="26" height="20" rx="3" fill="none" className={strokePrimary} strokeWidth="1.2" />
        <line x1="66" y1="36" x2="78" y2="36" className={strokeMuted} strokeWidth="1.2" />
        <rect x="78" y="22" width="42" height="28" rx="4" className={`${fillAccent} ${strokeAccent}`} strokeWidth="1.25" />
      </g>

      <line x1="168" y1="10" x2="168" y2="58" className={strokeMuted} strokeWidth="1" strokeDasharray="2 3" />

      <g
        className={groupClass('prototype')}
        onMouseEnter={() => onHoverPattern('prototype')}
      >
        <rect x="176" y="0" width="164" height="66" fill="transparent" />
        <text x="190" y="12" className={textClass}>prototype · clone preset</text>
        <rect x="192" y="22" width="44" height="28" rx="4" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
        <line x1="236" y1="36" x2="268" y2="36" className={strokeAlt} strokeWidth="1.25" strokeDasharray="3 2" />
        <path d="M264 32.5 L269 36 L264 39.5" fill="none" className={strokeAlt} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="272" y="22" width="44" height="28" rx="4" className={`${fillAlt} ${strokeAlt}`} strokeWidth="1.25" />
        <rect x="279" y="28" width="16" height="3.5" rx="1.5" className="fill-amber-500/45 dark:fill-amber-400/45" />
        <rect x="279" y="34.5" width="28" height="2.5" rx="1.25" className="fill-neutral-400/45" />
        <rect x="279" y="40" width="22" height="2.5" rx="1.25" className="fill-neutral-400/45" />
      </g>
    </svg>
  );
}

interface ComparisonSheetProps {
  group: PatternComparison;
  index: number;
  codeLang: SupportedLanguage;
  onChangeCodeLang: (lang: SupportedLanguage) => void;
  onSelectPatternId: (patternId: string) => void;
  onTryInWorkbench?: (patternName: string) => void;
}

function ComparisonSheet({
  group,
  index,
  codeLang,
  onChangeCodeLang,
  onSelectPatternId,
  onTryInWorkbench,
}: ComparisonSheetProps) {
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const [linkedPatternId, setLinkedPatternId] = useState<string | null>(null);
  const [pickedPatternId, setPickedPatternId] = useState<string | null>(null);

  const isThreeCol = group.columns.length === 3;
  const gridCols = isThreeCol
    ? 'md:grid-cols-[140px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]'
    : 'md:grid-cols-[148px_minmax(0,1fr)_minmax(0,1fr)]';

  const pickedColumn = group.columns.find((c) => c.patternId === pickedPatternId) ?? null;

  const cellTextClass = (key: (typeof MATRIX_ROWS)[number]['key']) => {
    switch (key) {
      case 'goal':
        return 'text-[15px] font-medium leading-[1.5] text-neutral-950 dark:text-white';
      case 'whenToPick':
        return 'text-[14px] leading-[1.6] text-neutral-700 dark:text-[#dfe3ec]';
      case 'keyClue':
        return 'text-[14px] leading-[1.6] text-neutral-700 dark:text-[#d5dae6]';
      case 'commonTrap':
        return 'text-[14px] leading-[1.6] text-amber-950/90 dark:text-amber-100/90';
      case 'languageNote':
        return 'text-[14px] leading-[1.6] text-[#1d1450]/90 dark:text-[#f4f1ff]/90';
      case 'analogy':
        return 'text-[14px] italic leading-[1.6] text-neutral-600 dark:text-neutral-300';
    }
  };

  return (
    <article>
      {/* Open Editorial Header + Interactive Linked Schematic */}
      <div className="relative flex flex-col gap-5 border-b hairline-rule pb-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <div className="min-w-0">
          <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
            Guide {String(index + 1).padStart(2, '0')} · {group.columns.length}-way guide ·{' '}
            {group.columns[0]?.category}
          </p>
          <h2 className="mt-1.5 font-display text-[1.75rem] font-extrabold tracking-[-0.03em] text-neutral-950 [text-wrap:balance] sm:text-[2.1rem] sm:leading-[1.12] dark:text-white">
            {group.title}
          </h2>
          <p className="mt-2 max-w-[64ch] text-[15px] leading-[1.6] text-neutral-700 dark:text-[#d4d9e5]">
            {group.ruleOfThumb}
          </p>
        </div>

        <div className="shrink-0">
          <InteractiveSchematic
            id={group.id}
            activePatternId={linkedPatternId}
            onHoverPattern={setLinkedPatternId}
          />
        </div>
      </div>

      {/* Column Headers — cleanly stacked category above pattern name, linked to schematic */}
      <div
        className={`grid border-b hairline-rule ${gridCols}`}
        onMouseLeave={() => setLinkedPatternId(null)}
      >
        <div className="hidden items-end px-5 py-4 md:flex">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Dimension
          </span>
        </div>

        {group.columns.map((col) => {
          const catStyles = getCategoryColorClasses(col.category);
          const isLinked = linkedPatternId === col.patternId;
          return (
            <button
              key={col.patternId}
              type="button"
              onMouseEnter={() => setLinkedPatternId(col.patternId)}
              onFocus={() => setLinkedPatternId(col.patternId)}
              onBlur={() => setLinkedPatternId(null)}
              onClick={() => onSelectPatternId(col.patternId)}
              className={`group flex items-start justify-between gap-3 border-t hairline-rule px-5 py-4 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8b73ff] md:border-l md:border-t-0 ${
                isLinked
                  ? 'bg-[#6d4aff]/[0.06] dark:bg-[#8b73ff]/[0.085]'
                  : 'hover:bg-neutral-950/[0.02] dark:hover:bg-white/[0.03]'
              }`}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className={`text-xs font-semibold ${catStyles.text}`}>
                  {col.category}
                </span>
                <span className="font-display text-lg font-bold tracking-[-0.02em] text-neutral-950 transition-colors duration-150 group-hover:text-[#5b3df5] sm:text-xl dark:text-white dark:group-hover:text-[#dcd5ff]">
                  {col.name}
                </span>
              </div>
              <ArrowUpRight
                aria-hidden="true"
                className="mt-1 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#5b3df5] dark:text-neutral-500 dark:group-hover:text-[#b4a6ff]"
              />
            </button>
          );
        })}
      </div>

      {/* Highly Readable Comparison Matrix — zero body dimming, distinct visual hierarchy per row */}
      <div className="divide-y hairline-rule border-b hairline-rule">
        {MATRIX_ROWS.map((row) => {
          const isRowHovered = hoveredRow === row.key;
          const isTrapRow = row.key === 'commonTrap';
          const isLangRow = row.key === 'languageNote';
          const rowLabel = isLangRow ? `In ${codeLang}` : row.label;
          return (
            <div
              key={row.key}
              onMouseEnter={() => setHoveredRow(row.key)}
              onMouseLeave={() => setHoveredRow(null)}
              className={`grid transition-colors duration-150 ${gridCols} ${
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

              {group.columns.map((col) => {
                const textValue =
                  row.key === 'languageNote' ? col.languageNote[codeLang] : col[row.key];
                return (
                  <div
                    key={`${row.key}-${col.patternId}`}
                    className="px-5 pb-4 pt-1 md:border-l md:hairline-rule md:py-4"
                  >
                    <span className="mb-1 block text-xs font-medium text-neutral-500 md:hidden dark:text-neutral-400">
                      {col.name}
                    </span>
                    <p className={`max-w-[46ch] ${cellTextClass(row.key)}`}>{textValue}</p>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Clear Quick-Check Strip */}
      <div className="border-b hairline-rule py-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
          <span className="shrink-0 text-[13px] font-semibold text-neutral-700 dark:text-neutral-200">
            Quick check:
          </span>
          <div
            className={`grid flex-1 gap-2.5 ${
              isThreeCol ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            {group.columns.map((col) => {
              const selected = pickedPatternId === col.patternId;
              return (
                <motion.button
                  key={`pick-${col.patternId}`}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() =>
                    setPickedPatternId((prev) =>
                      prev === col.patternId ? null : col.patternId
                    )
                  }
                  aria-pressed={selected}
                  className={`flex items-center justify-between gap-2.5 rounded-lg border px-4 py-2.5 text-left text-[13.5px] leading-snug transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
                    selected
                      ? 'border-[#6d4aff]/65 bg-[#6d4aff]/[0.1] font-medium text-neutral-950 dark:border-[#9e8aff]/65 dark:bg-[#8b73ff]/[0.16] dark:text-white'
                      : 'hairline-rule bg-transparent text-neutral-700 hover:border-neutral-300 hover:text-neutral-950 dark:text-neutral-200 dark:hover:border-white/25 dark:hover:text-white'
                  }`}
                >
                  <span>{col.decisionCue}</span>
                  {selected && (
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-[#5b3df5] dark:text-[#a796ff]"
                    />
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {pickedColumn && (
            <motion.div
              key={pickedColumn.patternId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: PREMIUM_EASE }}
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t hairline-rule pt-3.5 text-sm"
            >
              <p className="text-neutral-700 dark:text-neutral-200">
                Best fit:{' '}
                <strong className="font-display font-bold text-neutral-950 dark:text-white">
                  {pickedColumn.name}
                </strong>
                {' — '}
                <span className="text-neutral-600 dark:text-neutral-300">
                  {pickedColumn.goal}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {onTryInWorkbench && (
                  <button
                    type="button"
                    onClick={() => onTryInWorkbench(pickedColumn.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg border hairline-rule px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:border-[#6d4aff]/60 hover:text-[#5b3df5] cursor-pointer whitespace-nowrap dark:text-neutral-200 dark:hover:border-[#6d4aff]/55 dark:hover:text-[#dcd5ff]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open in Pattern Lab</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectPatternId(pickedColumn.patternId)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0c0e1f] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] dark:bg-white dark:text-[#06081a]"
                >
                  <span>Open {pickedColumn.name}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Below-the-Fold Side-by-Side Real Code Comparison */}
      <section className="pt-9">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Same problem, side-by-side in code
            </h3>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {group.codeScenario}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Code example language"
            className="inline-flex flex-wrap items-center rounded-lg border hairline-rule bg-[var(--surface-subtle)] p-0.5"
          >
            {ALLOWED_LANGUAGES.map((lang) => {
              const active = codeLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeCodeLang(lang)}
                  className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-neutral-950 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`compareCodeLang-${group.id}`}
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

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${group.id}-${codeLang}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: PREMIUM_EASE }}
            className={`grid gap-4 ${isThreeCol ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`}
          >
            {group.columns.map((col) => (
              <CodeBlock
                key={`code-${col.patternId}`}
                label={`${col.name} · ${codeLang}`}
                code={col.code[codeLang]}
                maxHeightClass="max-h-[300px]"
              />
            ))}
          </motion.div>
        </AnimatePresence>
      </section>
    </article>
  );
}

export function PatternComparisons({
  activeId,
  onSelectActiveId,
  showAll,
  onToggleShowAll,
  onSelectPatternId,
  onTryInWorkbench,
  disableKeyboardNav = false,
}: PatternComparisonsProps) {
  const { profile } = useAuth();
  const [codeLang, setCodeLang] = useState<SupportedLanguage>(() =>
    profile?.preferredLanguage && ALLOWED_LANGUAGES.includes(profile.preferredLanguage)
      ? profile.preferredLanguage
      : 'JavaScript'
  );

  const activeIndex = Math.max(
    0,
    PATTERN_COMPARISONS.findIndex((p) => p.id === activeId)
  );
  const activeGroup = PATTERN_COMPARISONS[activeIndex];
  const prevGroup =
    PATTERN_COMPARISONS[
      (activeIndex - 1 + PATTERN_COMPARISONS.length) % PATTERN_COMPARISONS.length
    ];
  const nextGroup = PATTERN_COMPARISONS[(activeIndex + 1) % PATTERN_COMPARISONS.length];

  // Arrow-key flipping between guides when focus is not inside a form control, tab, or drawer
  useEffect(() => {
    if (showAll || disableKeyboardNav) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.getAttribute('role') === 'tab' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSelectActiveId(prevGroup.id);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onSelectActiveId(nextGroup.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAll, disableKeyboardNav, onSelectActiveId, prevGroup.id, nextGroup.id]);

  return (
    <div className="space-y-4">
      {/* Ultra-slim Single-Row Toolbar so the Matrix Starts High in the Viewport */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b hairline-rule pb-2.5">
        <div className="flex items-center gap-2.5 text-xs text-neutral-500 dark:text-neutral-400">
          <span className="font-mono font-medium tabular-nums text-neutral-900 dark:text-white">
            {showAll
              ? `All ${PATTERN_COMPARISONS.length} guides`
              : `${String(activeIndex + 1).padStart(2, '0')} / ${String(PATTERN_COMPARISONS.length).padStart(2, '0')}`}
          </span>
          {!showAll && (
            <>
              <span aria-hidden="true">·</span>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <kbd className="rounded border hairline-rule bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-neutral-600 dark:text-neutral-300">
                  ←
                </kbd>
                <kbd className="rounded border hairline-rule bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-neutral-600 dark:text-neutral-300">
                  →
                </kbd>
                <span className="ml-0.5">to flip</span>
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Comparison language"
            className="inline-flex items-center rounded-lg border hairline-rule bg-[var(--surface-subtle)] p-0.5"
          >
            {ALLOWED_LANGUAGES.map((lang) => {
              const active = codeLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCodeLang(lang)}
                  className={`relative z-10 rounded-md px-2 py-1 text-[11.5px] font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-neutral-950 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="compareToolbarLang"
                      transition={{ duration: 0.2, ease: PREMIUM_EASE }}
                      className="absolute inset-0 -z-10 rounded-md bg-[var(--surface-elevated)] shadow-xs"
                    />
                  )}
                  {lang}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onToggleShowAll(!showAll)}
            className="inline-flex items-center gap-1.5 rounded-lg border hairline-rule bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:border-neutral-300 hover:text-neutral-950 cursor-pointer whitespace-nowrap dark:text-neutral-300 dark:hover:border-white/20 dark:hover:text-white"
          >
            {showAll ? (
              <>
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Focus view</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Show all {PATTERN_COMPARISONS.length}</span>
              </>
            )}
          </button>

          {!showAll && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectActiveId(prevGroup.id)}
                aria-label={`Previous comparison: ${prevGroup.title}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg border hairline-rule bg-[var(--surface-elevated)] text-neutral-600 transition-colors hover:border-neutral-300 hover:text-neutral-950 cursor-pointer dark:text-neutral-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectActiveId(nextGroup.id)}
                aria-label={`Next comparison: ${nextGroup.title}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg border hairline-rule bg-[var(--surface-elevated)] text-neutral-600 transition-colors hover:border-neutral-300 hover:text-neutral-950 cursor-pointer dark:text-neutral-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Animated Editorial Stage */}
      <AnimatePresence mode="wait" initial={false}>
        {showAll ? (
          <motion.div
            key="all-comparisons"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: PREMIUM_EASE }}
            className="space-y-16 pt-2"
          >
            {PATTERN_COMPARISONS.map((group, idx) => (
              <ComparisonSheet
                key={group.id}
                group={group}
                index={idx}
                codeLang={codeLang}
                onChangeCodeLang={setCodeLang}
                onSelectPatternId={onSelectPatternId}
                onTryInWorkbench={onTryInWorkbench}
              />
            ))}
          </motion.div>
        ) : (
          <motion.div
            key={activeGroup.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: PREMIUM_EASE }}
          >
            <ComparisonSheet
              group={activeGroup}
              index={activeIndex}
              codeLang={codeLang}
              onChangeCodeLang={setCodeLang}
              onSelectPatternId={onSelectPatternId}
              onTryInWorkbench={onTryInWorkbench}
            />

            {/* Bottom Prev / Next Guide Previews */}
            <div className="mt-10 grid gap-3 border-t hairline-rule pt-6 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSelectActiveId(prevGroup.id)}
                className="group flex items-start gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
              >
                <ArrowLeft
                  aria-hidden="true"
                  className="mt-1 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-[#5b3df5] dark:group-hover:text-[#b4a6ff]"
                />
                <span className="min-w-0">
                  <span className="block font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">
                    Previous guide
                  </span>
                  <span className="mt-0.5 block font-display text-sm font-bold text-neutral-900 group-hover:text-[#5b3df5] dark:text-white dark:group-hover:text-[#dcd5ff]">
                    {prevGroup.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-neutral-500 dark:text-neutral-400">
                    {prevGroup.subtitle}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectActiveId(nextGroup.id)}
                className="group flex items-start justify-end gap-3 rounded-xl px-4 py-3 text-right transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff]"
              >
                <span className="min-w-0">
                  <span className="block font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">
                    Next guide
                  </span>
                  <span className="mt-0.5 block font-display text-sm font-bold text-neutral-900 group-hover:text-[#5b3df5] dark:text-white dark:group-hover:text-[#dcd5ff]">
                    {nextGroup.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-neutral-500 dark:text-neutral-400">
                    {nextGroup.subtitle}
                  </span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="mt-1 h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#5b3df5] dark:group-hover:text-[#b4a6ff]"
                />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
