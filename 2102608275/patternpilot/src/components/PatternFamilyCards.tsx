import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { CATEGORY_META, type PatternCategory } from '../../shared/patterns';
import { PREMIUM_EASE } from './MotionPrimitives';
import { SpotlightCard } from './SpotlightCard';
import { useTheme } from '../context/ThemeContext';

interface FamilyConfig {
  key: PatternCategory;
  count: string;
  numericCount: number;
  examples: string;
  glowColor: string;
  glowColorLight: string;
  auraTop: string;
  auraBottom: string;
  auraTopLight: string;
  auraBottomLight: string;
  outerHalo: string;
  outerHaloLight: string;
  hairlineHex: string;
  activeBorder: string;
  activeBorderLight: string;
  numberClass: string;
  motifColor: string;
  accentText: string;
  strokeHex: string;
  pulseHex: string;
  pulseHexLight: string;
}

const FAMILIES: FamilyConfig[] = [
  {
    key: 'Creational',
    count: '05',
    numericCount: 5,
    examples: 'Singleton · Factory',
    glowColor: 'rgba(139, 115, 255, 0.26)',
    glowColorLight: 'rgba(91, 61, 245, 0.12)',
    auraTop: 'radial-gradient(280px circle at 86% 18%, rgba(139, 115, 255, 0.24), transparent 68%)',
    auraBottom: 'radial-gradient(320px circle at 50% 108%, rgba(109, 74, 255, 0.22), transparent 68%)',
    auraTopLight: 'radial-gradient(280px circle at 86% 18%, rgba(109, 74, 255, 0.12), transparent 68%)',
    auraBottomLight: 'radial-gradient(320px circle at 50% 108%, rgba(139, 115, 255, 0.1), transparent 68%)',
    outerHalo: 'rgba(124, 92, 255, 0.22)',
    outerHaloLight: 'rgba(91, 61, 245, 0.13)',
    hairlineHex: 'linear-gradient(90deg, transparent 0%, #8b73ff 50%, transparent 100%)',
    activeBorder: 'border-[#8b73ff]/50 shadow-[0_22px_50px_-24px_rgba(109,74,255,0.5)]',
    activeBorderLight: 'border-[#6d4aff]/40 shadow-[0_20px_44px_-22px_rgba(91,61,245,0.28)]',
    numberClass: 'text-[#6d4aff] dark:text-[#b7a9ff]',
    motifColor: 'text-[#6d4aff] dark:text-[#b7a9ff]',
    accentText: 'text-[#5b3df5] dark:text-[#c4b5fd]',
    strokeHex: '#b7a9ff',
    pulseHex: '#e2dcff',
    pulseHexLight: '#5b3df5',
  },
  {
    key: 'Structural',
    count: '07',
    numericCount: 7,
    examples: 'Adapter · Facade',
    glowColor: 'rgba(34, 211, 238, 0.24)',
    glowColorLight: 'rgba(8, 145, 178, 0.12)',
    auraTop: 'radial-gradient(280px circle at 86% 18%, rgba(34, 211, 238, 0.24), transparent 68%)',
    auraBottom: 'radial-gradient(320px circle at 50% 108%, rgba(6, 182, 212, 0.2), transparent 68%)',
    auraTopLight: 'radial-gradient(280px circle at 86% 18%, rgba(8, 145, 178, 0.12), transparent 68%)',
    auraBottomLight: 'radial-gradient(320px circle at 50% 108%, rgba(34, 211, 238, 0.09), transparent 68%)',
    outerHalo: 'rgba(34, 211, 238, 0.22)',
    outerHaloLight: 'rgba(8, 145, 178, 0.13)',
    hairlineHex: 'linear-gradient(90deg, transparent 0%, #22d3ee 50%, transparent 100%)',
    activeBorder: 'border-cyan-400/50 shadow-[0_22px_50px_-24px_rgba(6,182,212,0.48)]',
    activeBorderLight: 'border-cyan-500/45 shadow-[0_20px_44px_-22px_rgba(8,145,178,0.26)]',
    numberClass: 'text-cyan-700 dark:text-cyan-300',
    motifColor: 'text-cyan-600 dark:text-cyan-300',
    accentText: 'text-cyan-700 dark:text-cyan-300',
    strokeHex: '#67e8f9',
    pulseHex: '#cffafe',
    pulseHexLight: '#0891b2',
  },
  {
    key: 'Behavioral',
    count: '11',
    numericCount: 11,
    examples: 'Observer · Strategy',
    glowColor: 'rgba(251, 191, 36, 0.22)',
    glowColorLight: 'rgba(217, 119, 6, 0.11)',
    auraTop: 'radial-gradient(280px circle at 86% 18%, rgba(251, 191, 36, 0.22), transparent 68%)',
    auraBottom: 'radial-gradient(320px circle at 50% 108%, rgba(245, 158, 11, 0.18), transparent 68%)',
    auraTopLight: 'radial-gradient(280px circle at 86% 18%, rgba(245, 158, 11, 0.12), transparent 68%)',
    auraBottomLight: 'radial-gradient(320px circle at 50% 108%, rgba(251, 191, 36, 0.09), transparent 68%)',
    outerHalo: 'rgba(251, 191, 36, 0.2)',
    outerHaloLight: 'rgba(217, 119, 6, 0.12)',
    hairlineHex: 'linear-gradient(90deg, transparent 0%, #fbbf24 50%, transparent 100%)',
    activeBorder: 'border-amber-400/50 shadow-[0_22px_50px_-24px_rgba(245,158,11,0.44)]',
    activeBorderLight: 'border-amber-500/45 shadow-[0_20px_44px_-22px_rgba(217,119,6,0.26)]',
    numberClass: 'text-amber-600 dark:text-amber-300',
    motifColor: 'text-amber-500 dark:text-amber-300',
    accentText: 'text-amber-700 dark:text-amber-300',
    strokeHex: '#fcd34d',
    pulseHex: '#fef3c7',
    pulseHexLight: '#d97706',
  },
];

const FLUID_SPRING = { type: 'spring' as const, stiffness: 320, damping: 24, mass: 0.75 };

function CategoryMotif({
  category,
  isActive,
  pulseHex,
  reduced,
}: {
  category: PatternCategory;
  isActive: boolean;
  pulseHex: string;
  reduced: boolean;
}) {
  if (category === 'Creational') {
    return (
      <svg viewBox="0 0 96 96" fill="none" aria-hidden="true" className="h-16 w-16 overflow-visible">
        {/* Back layer */}
        <motion.g
          animate={isActive && !reduced ? { x: -4, y: 4, rotate: -6 } : { x: 0, y: 0, rotate: 0 }}
          transition={FLUID_SPRING}
          style={{ transformOrigin: '29px 57px' }}
        >
          <motion.rect
            x="14"
            y="42"
            width="30"
            height="30"
            rx="6"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            animate={{ fillOpacity: isActive && !reduced ? 0.14 : 0.04 }}
            transition={{ duration: 0.28 }}
          />
        </motion.g>
        {/* Middle layer */}
        <motion.g
          animate={isActive && !reduced ? { x: 0, y: -2, scale: 1.04 } : { x: 0, y: 0, scale: 1 }}
          transition={{ ...FLUID_SPRING, delay: 0.03 }}
          style={{ transformOrigin: '48px 42px' }}
        >
          <motion.rect
            x="33"
            y="27"
            width="30"
            height="30"
            rx="6"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            animate={{ fillOpacity: isActive && !reduced ? 0.24 : 0.1 }}
            transition={{ duration: 0.28 }}
          />
        </motion.g>
        {/* Front hero layer */}
        <motion.g
          animate={
            isActive && !reduced
              ? { x: 4, y: -6, rotate: 5, scale: 1.07 }
              : { x: 0, y: 0, rotate: 0, scale: 1 }
          }
          transition={{ ...FLUID_SPRING, delay: 0.05 }}
          style={{ transformOrigin: '67px 29px' }}
        >
          <motion.rect
            x="52"
            y="14"
            width="30"
            height="30"
            rx="6"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.6"
            animate={{ fillOpacity: isActive && !reduced ? 0.34 : 0.16 }}
            transition={{ duration: 0.28 }}
          />
          {isActive && !reduced && (
            <motion.circle
              cx="67"
              cy="29"
              r="3"
              fill={pulseHex}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0.25, 0.95, 0.25], scale: [0.65, 1.35, 0.65] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '67px 29px' }}
            />
          )}
        </motion.g>
      </svg>
    );
  }

  if (category === 'Structural') {
    const edges = [
      { id: 'top', d: 'M34 28h28', delay: 0 },
      { id: 'right', d: 'M66 37L54 59', delay: 0.35 },
      { id: 'left', d: 'M42 59L30 37', delay: 0.7 },
    ];
    return (
      <svg viewBox="0 0 96 96" fill="none" aria-hidden="true" className="h-16 w-16 overflow-visible">
        {/* Expanding radar ring around bottom core hub */}
        {isActive && !reduced && (
          <motion.circle
            cx="48"
            cy="70"
            r="12"
            stroke={pulseHex}
            strokeWidth="1.2"
            initial={{ scale: 1, opacity: 0.7 }}
            animate={{ scale: 2.35, opacity: 0 }}
            transition={{ duration: 1.7, repeat: Infinity, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '48px 70px' }}
          />
        )}

        {/* Base links */}
        {edges.map((edge) => (
          <path
            key={edge.id}
            d={edge.d}
            stroke="currentColor"
            strokeOpacity={isActive ? 0.55 : 0.6}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        ))}

        {/* Continuous fluid energy flow along triangle edges */}
        {isActive &&
          !reduced &&
          edges.map((edge) => (
            <motion.path
              key={`${edge.id}-flow`}
              d={edge.d}
              stroke={pulseHex}
              strokeWidth="2.4"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="0.34 1"
              initial={{ strokeDashoffset: 1, opacity: 0.9 }}
              animate={{ strokeDashoffset: -0.34 }}
              transition={{
                duration: 1.4,
                delay: edge.delay,
                repeat: Infinity,
                ease: 'linear',
              }}
            />
          ))}

        {/* Left top node */}
        <motion.g
          animate={isActive && !reduced ? { x: -3, y: -3, scale: 1.08 } : { x: 0, y: 0, scale: 1 }}
          transition={FLUID_SPRING}
          style={{ transformOrigin: '24px 28px' }}
        >
          <motion.circle
            cx="24"
            cy="28"
            r="10"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            animate={{ fillOpacity: isActive && !reduced ? 0.24 : 0.06 }}
            transition={{ duration: 0.28 }}
          />
        </motion.g>

        {/* Right top node */}
        <motion.g
          animate={isActive && !reduced ? { x: 3, y: -3, scale: 1.08 } : { x: 0, y: 0, scale: 1 }}
          transition={{ ...FLUID_SPRING, delay: 0.04 }}
          style={{ transformOrigin: '72px 28px' }}
        >
          <motion.circle
            cx="72"
            cy="28"
            r="10"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            animate={{ fillOpacity: isActive && !reduced ? 0.24 : 0.06 }}
            transition={{ duration: 0.28 }}
          />
        </motion.g>

        {/* Core bottom hub */}
        <motion.g
          animate={isActive && !reduced ? { y: 2, scale: 1.12 } : { y: 0, scale: 1 }}
          transition={{ ...FLUID_SPRING, delay: 0.02 }}
          style={{ transformOrigin: '48px 70px' }}
        >
          <motion.circle
            cx="48"
            cy="70"
            r="12"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.6"
            animate={{ fillOpacity: isActive && !reduced ? 0.36 : 0.14 }}
            transition={{ duration: 0.28 }}
          />
          {isActive && !reduced && (
            <motion.circle
              cx="48"
              cy="70"
              r="3.2"
              fill={pulseHex}
              animate={{ opacity: [0.4, 1, 0.4], scale: [0.8, 1.25, 0.8] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '48px 70px' }}
            />
          )}
        </motion.g>
      </svg>
    );
  }

  // Behavioral
  const branches = [
    { id: 'top', d: 'M28 45L69 24', cy: 22, delay: 0 },
    { id: 'mid', d: 'M28 48h41', cy: 48, delay: 0.25 },
    { id: 'bot', d: 'M28 51l41 21', cy: 74, delay: 0.5 },
  ];
  return (
    <svg viewBox="0 0 96 96" fill="none" aria-hidden="true" className="h-16 w-16 overflow-visible">
      {/* Expanding broadcast ripple from source hub */}
      {isActive && !reduced && (
        <motion.circle
          cx="20"
          cy="48"
          r="8"
          stroke={pulseHex}
          strokeWidth="1.2"
          initial={{ scale: 1, opacity: 0.75 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: '20px 48px' }}
        />
      )}

      {/* Static base lines */}
      {branches.map((branch) => (
        <path
          key={branch.id}
          d={branch.d}
          stroke="currentColor"
          strokeOpacity={isActive ? 0.55 : 0.6}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ))}

      {/* Outward travelling broadcast signals */}
      {isActive &&
        !reduced &&
        branches.map((branch) => (
          <motion.path
            key={`${branch.id}-pulse`}
            d={branch.d}
            stroke={pulseHex}
            strokeWidth="2.4"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="0.28 1"
            initial={{ strokeDashoffset: 1 }}
            animate={{ strokeDashoffset: -0.28 }}
            transition={{
              duration: 1.35,
              delay: branch.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
          />
        ))}

      {/* Emitter hub */}
      <motion.g
        animate={isActive && !reduced ? { scale: 1.15 } : { scale: 1 }}
        transition={FLUID_SPRING}
        style={{ transformOrigin: '20px 48px' }}
      >
        <motion.circle
          cx="20"
          cy="48"
          r="8.5"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.6"
          animate={{ fillOpacity: isActive && !reduced ? 0.4 : 0.16 }}
          transition={{ duration: 0.28 }}
        />
      </motion.g>

      {/* Receiver nodes */}
      {branches.map((branch) => (
        <motion.g
          key={`${branch.id}-node`}
          animate={
            isActive && !reduced
              ? { x: 3, scale: [1, 1.22, 1] }
              : { x: 0, scale: 1 }
          }
          transition={
            isActive && !reduced
              ? {
                  x: FLUID_SPRING,
                  scale: {
                    duration: 1.35,
                    delay: branch.delay + 0.5,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  },
                }
              : FLUID_SPRING
          }
          style={{ transformOrigin: `76px ${branch.cy}px` }}
        >
          <motion.circle
            cx="76"
            cy={branch.cy}
            r="7.2"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.5"
            animate={
              isActive && !reduced
                ? { fillOpacity: [0.16, 0.44, 0.16] }
                : { fillOpacity: 0.06 }
            }
            transition={
              isActive && !reduced
                ? { duration: 1.35, delay: branch.delay + 0.5, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.24 }
            }
          />
        </motion.g>
      ))}
    </svg>
  );
}

export function PatternFamilyCards({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [activeFamily, setActiveFamily] = useState<PatternCategory | null>(null);
  const reduced = Boolean(useReducedMotion());
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div
      onMouseLeave={() => setActiveFamily(null)}
      className="relative grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5"
    >
      {FAMILIES.map((family) => {
        const isActive = activeFamily === family.key;
        const isDimmed = activeFamily !== null && !isActive;

        return (
          <motion.div
            key={family.key}
            className="relative"
            animate={{
              opacity: isDimmed ? 0.72 : 1,
              y: isActive && !reduced ? -5 : 0,
              scale: isDimmed && !reduced ? 0.985 : 1,
            }}
            transition={{
              y: FLUID_SPRING,
              scale: { duration: 0.28, ease: PREMIUM_EASE },
              opacity: { duration: 0.24, ease: PREMIUM_EASE },
            }}
          >
            {/* Shared-element fluid outer aura gliding across the 3-card row */}
            {isActive && (
              <motion.div
                layoutId="family-active-aura"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
                className="pointer-events-none absolute -inset-1.5 -z-10 rounded-[26px] opacity-70 blur-xl"
                style={{ background: isDark ? family.outerHalo : family.outerHaloLight }}
              />
            )}

            <SpotlightCard
              tilt
              glowColor={isDark ? family.glowColor : family.glowColorLight}
              className={`ev-bento-card relative h-full overflow-hidden transition-[border-color,box-shadow] duration-300 ${
                isActive
                  ? isDark
                    ? family.activeBorder
                    : family.activeBorderLight
                  : 'hover:border-[#5b3df5]/25 dark:hover:border-white/20'
              }`}
            >
              {/* Dual-layer luminous internal aurora bloom */}
              <motion.div
                aria-hidden="true"
                animate={{ opacity: isActive ? 1 : 0 }}
                transition={{ duration: 0.36, ease: PREMIUM_EASE }}
                className="pointer-events-none absolute inset-0"
                style={{ background: isDark ? family.auraTop : family.auraTopLight }}
              />
              <motion.div
                aria-hidden="true"
                animate={{ opacity: isActive ? 1 : 0 }}
                transition={{ duration: 0.42, ease: PREMIUM_EASE }}
                className="pointer-events-none absolute inset-0"
                style={{ background: isDark ? family.auraBottom : family.auraBottomLight }}
              />

              {/* Center-out bottom hairline sweep */}
              <motion.div
                aria-hidden="true"
                animate={{ scaleX: isActive ? 1 : 0, opacity: isActive ? 1 : 0 }}
                transition={{ duration: 0.38, ease: PREMIUM_EASE }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] origin-center"
                style={{ background: family.hairlineHex }}
              />

              <button
                type="button"
                onPointerEnter={() => setActiveFamily(family.key)}
                onFocus={() => setActiveFamily(family.key)}
                onBlur={() => setActiveFamily(null)}
                onClick={() => onNavigate(`/patterns?category=${family.key}`)}
                className="relative z-10 flex h-full min-h-[256px] w-full flex-col justify-between p-7 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8b73ff] rounded-[inherit]"
              >
                <div className="flex w-full items-start justify-between gap-4">
                  <motion.span
                    animate={{
                      x: isActive && !reduced ? 2 : 0,
                      scale: isActive && !reduced ? 1.04 : 1,
                    }}
                    transition={FLUID_SPRING}
                    className={`font-mono text-2xl font-semibold tracking-tight tabular-nums origin-left ${family.numberClass}`}
                  >
                    {family.count}
                  </motion.span>
                  <div className={family.motifColor}>
                    <CategoryMotif
                      category={family.key}
                      isActive={isActive}
                      pulseHex={isDark ? family.pulseHex : family.pulseHexLight}
                      reduced={reduced}
                    />
                  </div>
                </div>

                <div className="mt-8 w-full">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.025em] text-[#0c0e1f] dark:text-white">
                      {family.key}
                    </h2>
                    <motion.span
                      animate={{
                        x: isActive && !reduced ? 2.5 : 0,
                        y: isActive && !reduced ? -2.5 : 0,
                        opacity: isActive ? 1 : 0.65,
                      }}
                      transition={FLUID_SPRING}
                      className={isActive ? family.accentText : 'text-[#7f829c]'}
                    >
                      <ArrowUpRight className="h-4.5 w-4.5 shrink-0" />
                    </motion.span>
                  </div>

                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#4f526d] dark:text-[#b2b5ce]">
                    {CATEGORY_META[family.key].description}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t hairline-rule pt-3.5 text-xs">
                    <span className="font-mono text-[11px] text-[#6d7190] dark:text-[#969ab8]">
                      {family.examples}
                    </span>
                    <motion.span
                      animate={{ x: isActive && !reduced ? -2 : 0 }}
                      transition={FLUID_SPRING}
                      className={`font-semibold ${family.accentText}`}
                    >
                      Explore {family.numericCount}
                    </motion.span>
                  </div>
                </div>
              </button>
            </SpotlightCard>
          </motion.div>
        );
      })}
    </div>
  );
}
