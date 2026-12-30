import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { PREMIUM_EASE } from './MotionPrimitives';
import { SpotlightCard } from './SpotlightCard';
import { useTheme } from '../context/ThemeContext';

type BlueprintId = 'factory' | 'facade' | 'strategy';

interface BlueprintExample {
  id: BlueprintId;
  name: string;
  family: 'Creational' | 'Structural' | 'Behavioral';
  useCase: string;
  callerLabel: string;
  callerSub: string;
  interfaceLabel: string;
  interfaceSub: string;
  variants: [string, string, string];
  takeaway: string;
  accentText: string;
  accentDot: string;
  accentBorder: string;
  accentSoftBg: string;
  haloBgDark: string;
  haloBgLight: string;
  lineColorDark: string;
  lineColorLight: string;
  glowColorDark: string;
  glowColorLight: string;
  cardShadowDark: string;
  cardShadowLight: string;
  progressGradientDark: string;
  progressGradientLight: string;
}

const BLUEPRINTS: BlueprintExample[] = [
  {
    id: 'factory',
    name: 'Factory',
    family: 'Creational',
    useCase: 'Report exports',
    callerLabel: 'ReportApp',
    callerSub: 'requests file',
    interfaceLabel: 'Exporter',
    interfaceSub: 'reusable blueprint',
    variants: ['PDF', 'CSV', 'HTML'],
    takeaway: 'Create new formats without changing app logic',
    accentText: 'text-[#5b3df5] dark:text-[#c4b5fd]',
    accentDot: 'bg-[#6d4aff] dark:bg-[#8b73ff]',
    accentBorder: 'border-[#6d4aff]/45 dark:border-[#8b73ff]/55',
    accentSoftBg: 'bg-[#f4f1ff] dark:bg-[#140f36]/90',
    haloBgDark:
      'radial-gradient(ellipse at 50% 50%, rgba(139,115,255,0.24) 0%, rgba(109,74,255,0.08) 48%, transparent 74%)',
    haloBgLight:
      'radial-gradient(ellipse at 50% 50%, rgba(109,74,255,0.13) 0%, rgba(139,115,255,0.04) 50%, transparent 76%)',
    lineColorDark: '#8b73ff',
    lineColorLight: '#6d4aff',
    glowColorDark: 'rgba(139, 115, 255, 0.24)',
    glowColorLight: 'rgba(91, 61, 245, 0.12)',
    cardShadowDark: '0 14px 36px -16px rgba(109, 74, 255, 0.34)',
    cardShadowLight: '0 12px 28px -18px rgba(91, 61, 245, 0.2)',
    progressGradientDark: 'linear-gradient(90deg, transparent 0%, rgba(139,115,255,0.9) 50%, transparent 100%)',
    progressGradientLight: 'linear-gradient(90deg, transparent 0%, rgba(109,74,255,0.75) 50%, transparent 100%)',
  },
  {
    id: 'facade',
    name: 'Facade',
    family: 'Structural',
    useCase: 'Order fulfillment',
    callerLabel: 'OrderAPI',
    callerSub: 'calls place()',
    interfaceLabel: 'OrderFacade',
    interfaceSub: 'reusable blueprint',
    variants: ['Billing', 'Inventory', 'Shipping'],
    takeaway: 'Hide complex subsystems behind one simple entry point',
    accentText: 'text-cyan-700 dark:text-cyan-300',
    accentDot: 'bg-cyan-600 dark:bg-cyan-400',
    accentBorder: 'border-cyan-500/45 dark:border-cyan-400/55',
    accentSoftBg: 'bg-cyan-50/90 dark:bg-[#072230]/90',
    haloBgDark:
      'radial-gradient(ellipse at 50% 50%, rgba(34,211,238,0.22) 0%, rgba(6,182,212,0.08) 48%, transparent 74%)',
    haloBgLight:
      'radial-gradient(ellipse at 50% 50%, rgba(8,145,178,0.12) 0%, rgba(34,211,238,0.04) 50%, transparent 76%)',
    lineColorDark: '#22d3ee',
    lineColorLight: '#0891b2',
    glowColorDark: 'rgba(34, 211, 238, 0.22)',
    glowColorLight: 'rgba(8, 145, 178, 0.12)',
    cardShadowDark: '0 14px 36px -16px rgba(6, 182, 212, 0.32)',
    cardShadowLight: '0 12px 28px -18px rgba(8, 145, 178, 0.2)',
    progressGradientDark: 'linear-gradient(90deg, transparent 0%, rgba(34,211,238,0.9) 50%, transparent 100%)',
    progressGradientLight: 'linear-gradient(90deg, transparent 0%, rgba(8,145,178,0.75) 50%, transparent 100%)',
  },
  {
    id: 'strategy',
    name: 'Strategy',
    family: 'Behavioral',
    useCase: 'Checkout payments',
    callerLabel: 'Checkout',
    callerSub: 'calls pay()',
    interfaceLabel: 'PaymentRule',
    interfaceSub: 'reusable blueprint',
    variants: ['Card', 'PayPal', 'Crypto'],
    takeaway: 'Swap payment methods without rewriting checkout',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentDot: 'bg-amber-500 dark:bg-amber-400',
    accentBorder: 'border-amber-500/45 dark:border-amber-400/55',
    accentSoftBg: 'bg-amber-50/90 dark:bg-[#241908]/90',
    haloBgDark:
      'radial-gradient(ellipse at 50% 50%, rgba(251,191,36,0.2) 0%, rgba(245,158,11,0.07) 48%, transparent 74%)',
    haloBgLight:
      'radial-gradient(ellipse at 50% 50%, rgba(217,119,6,0.12) 0%, rgba(251,191,36,0.04) 50%, transparent 76%)',
    lineColorDark: '#fbbf24',
    lineColorLight: '#d97706',
    glowColorDark: 'rgba(251, 191, 36, 0.22)',
    glowColorLight: 'rgba(217, 119, 6, 0.12)',
    cardShadowDark: '0 14px 36px -16px rgba(245, 158, 11, 0.3)',
    cardShadowLight: '0 12px 28px -18px rgba(217, 119, 6, 0.2)',
    progressGradientDark: 'linear-gradient(90deg, transparent 0%, rgba(251,191,36,0.9) 50%, transparent 100%)',
    progressGradientLight: 'linear-gradient(90deg, transparent 0%, rgba(217,119,6,0.75) 50%, transparent 100%)',
  },
];

const VARIANT_Y = [46, 120, 194] as const;
const AUTO_MS = 4800;

export function PatternBlueprintShowcase() {
  const prefersReduced = useReducedMotion();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const active = BLUEPRINTS[activeIdx];
  const cardShadow = isDark ? active.cardShadowDark : active.cardShadowLight;
  const stageHalo = isDark ? active.haloBgDark : active.haloBgLight;
  const lineColor = isDark ? active.lineColorDark : active.lineColorLight;
  const glowColor = isDark ? active.glowColorDark : active.glowColorLight;
  const progressGradient = isDark ? active.progressGradientDark : active.progressGradientLight;

  useEffect(() => {
    if (paused || prefersReduced) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % BLUEPRINTS.length);
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [paused, prefersReduced, activeIdx]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <SpotlightCard
        glowColor={glowColor}
        className="ev-panel-card overflow-hidden"
      >
        {/* Top specular hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 top-0 z-[2] h-px opacity-75 transition-all duration-300"
          style={{ background: progressGradient }}
        />

        {/* Header: Blueprint switcher tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b hairline-rule px-5 py-3">
          <div role="tablist" aria-label="Design pattern examples" className="inline-flex items-center gap-1 rounded-full border hairline-rule bg-[var(--surface-subtle)] p-1 dark:bg-[#05081a]">
            {BLUEPRINTS.map((bp, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={bp.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveIdx(idx)}
                  className={`relative overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] ${
                    isSelected
                      ? 'text-[#0c0e1f] dark:text-white'
                      : 'text-[#565872] hover:text-[#0c0e1f] dark:text-[#8f92b2] dark:hover:text-white'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="blueprint-pill-bg"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-full border border-black/[0.06] bg-white shadow-xs dark:border-white/[0.14] dark:bg-white/[0.09]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full transition-opacity ${bp.accentDot} ${
                        isSelected ? 'opacity-100' : 'opacity-70'
                      }`}
                    />
                    <span>{bp.name}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <span className="hidden font-mono text-[11px] text-[#7f829c] sm:inline">
            {active.useCase}
          </span>
        </div>

        {/* Main Luminous Architectural Drafting Stage */}
        <div className="relative overflow-hidden bg-[#f4f2fc] px-5 py-10 sm:px-8 sm:py-12 lg:px-14 lg:py-14 dark:bg-[#020416]">
          <div aria-hidden="true" className="ev-dot-field pointer-events-none absolute inset-0 opacity-65 dark:opacity-45" />
          <motion.div
            key={`halo-${active.id}-${isDark ? 'd' : 'l'}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45 }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: stageHalo }}
          />

          {/* Subtle auto-advance hairline along bottom of header */}
          {!paused && !prefersReduced && (
            <motion.span
              key={`prog-${active.id}-${activeIdx}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_MS / 1000, ease: 'linear' }}
              style={{ originX: 0, background: progressGradient }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px]"
            />
          )}

          {/* Hairline registration marks */}
          <span aria-hidden="true" className="pointer-events-none absolute left-4 top-4 h-3 w-3 border-l border-t border-black/15 dark:border-white/15" />
          <span aria-hidden="true" className="pointer-events-none absolute right-4 top-4 h-3 w-3 border-r border-t border-black/15 dark:border-white/15" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-4 left-4 h-3 w-3 border-b border-l border-black/15 dark:border-white/15" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-4 h-3 w-3 border-b border-r border-black/15 dark:border-white/15" />

          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: PREMIUM_EASE }}
              className="relative z-10 mx-auto max-w-4xl"
            >
              {/* Desktop schematic */}
              <div className="hidden h-[248px] w-full items-center justify-between gap-0 sm:flex">
                <div className="relative z-10 w-[164px] shrink-0 rounded-2xl border hairline-rule bg-[var(--surface-elevated)] p-4 shadow-lg lg:w-[196px] lg:p-5 dark:bg-[#070a22]/90">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7f829c]">
                    Your code
                  </p>
                  <p className="mt-1.5 font-display text-base font-semibold text-[#0c0e1f] dark:text-white">
                    {active.callerLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#565872] dark:text-[#9c9eb8]">
                    {active.callerSub}
                  </p>
                </div>

                <svg
                  viewBox="0 0 96 248"
                  fill="none"
                  aria-hidden="true"
                  className="h-[248px] min-w-[36px] flex-1 overflow-visible"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M 0 124 L 96 124"
                    stroke={lineColor}
                    strokeOpacity="0.28"
                    strokeWidth="1.5"
                  />
                  {!prefersReduced && (
                    <motion.path
                      d="M 0 124 L 96 124"
                      stroke={lineColor}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray="18 78"
                      animate={{ strokeDashoffset: [96, 0] }}
                      transition={{ duration: 1.55, repeat: Infinity, ease: 'linear' }}
                    />
                  )}
                </svg>

                <div
                  style={{ boxShadow: cardShadow }}
                  className={`relative z-10 w-[196px] shrink-0 rounded-2xl border p-5 backdrop-blur-md lg:w-[236px] lg:p-6 ${active.accentBorder} ${active.accentSoftBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[10.5px] font-semibold uppercase tracking-wider ${active.accentText}`}>
                      Pattern
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full ${active.accentDot}`} />
                  </div>
                  <p className="mt-2 font-display text-xl font-semibold tracking-tight text-[#0c0e1f] dark:text-white">
                    {active.interfaceLabel}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#565872] dark:text-white/72">
                    {active.interfaceSub}
                  </p>
                </div>

                <svg
                  viewBox="0 0 128 248"
                  fill="none"
                  aria-hidden="true"
                  className="h-[248px] min-w-[48px] flex-[1.3] overflow-visible"
                  preserveAspectRatio="none"
                >
                  {VARIANT_Y.map((ty, idx) => {
                    const targetY = ty + 4;
                    const d = `M 0 124 C 64 124, 64 ${targetY}, 128 ${targetY}`;
                    return (
                      <g key={ty}>
                        <path
                          d={d}
                          stroke={lineColor}
                          strokeOpacity="0.26"
                          strokeWidth="1.5"
                        />
                        {!prefersReduced && (
                          <motion.path
                            d={d}
                            stroke={lineColor}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeDasharray="24 124"
                            animate={{ strokeDashoffset: [148, 0] }}
                            transition={{
                              duration: 1.85,
                              delay: idx * 0.28,
                              repeat: Infinity,
                              ease: 'linear',
                            }}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>

                <div className="relative z-10 flex h-[248px] w-[148px] shrink-0 flex-col justify-between py-[23px] lg:w-[176px]">
                  {active.variants.map((label, idx) => (
                    <motion.div
                      key={label}
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.24, delay: 0.06 + idx * 0.06, ease: PREMIUM_EASE }}
                      className="flex h-[54px] items-center justify-between rounded-xl border hairline-rule bg-[var(--surface-elevated)] px-4 shadow-md dark:bg-[#070a22]/90"
                    >
                      <span className="font-mono text-sm font-medium text-[#0c0e1f] dark:text-[#eef0ff]">
                        {label}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full opacity-85 ${active.accentDot}`}
                      />
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Compact mobile stacked layout */}
              <div className="flex flex-col items-center gap-3 sm:hidden">
                <div className="w-full rounded-xl border hairline-rule bg-[var(--surface-elevated)] px-4 py-3 text-center dark:bg-[#070a22]">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7f829c]">
                    Your code
                  </p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-[#0c0e1f] dark:text-white">
                    {active.callerLabel}{' '}
                    <span className="font-mono text-xs font-normal text-[#7f829c]">
                      · {active.callerSub}
                    </span>
                  </p>
                </div>

                <ArrowRight className="h-4 w-4 rotate-90 text-[#7f829c]" aria-hidden="true" />

                <div className={`w-full rounded-xl border px-4 py-3.5 text-center ${active.accentBorder} ${active.accentSoftBg}`}>
                  <p className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${active.accentText}`}>
                    Reusable Blueprint · {active.name}
                  </p>
                  <p className="mt-0.5 font-display text-base font-semibold text-[#0c0e1f] dark:text-white">
                    {active.interfaceLabel}
                  </p>
                </div>

                <ArrowRight className="h-4 w-4 rotate-90 text-[#7f829c]" aria-hidden="true" />

                <div className="grid w-full grid-cols-3 gap-2">
                  {active.variants.map((label) => (
                    <div
                      key={label}
                      className="rounded-xl border hairline-rule bg-[var(--surface-elevated)] px-2.5 py-2.5 text-center font-mono text-xs font-medium text-[#0c0e1f] dark:bg-[#070a22] dark:text-[#eef0ff]"
                    >
                      {label}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Bottom hairline metadata bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t hairline-rule px-5 py-3.5 text-xs text-[#565872] dark:text-[#9c9eb8]">
          <span>{active.takeaway}</span>
          <span className={`font-mono text-[11px] font-medium ${active.accentText}`}>
            {active.family}
          </span>
        </div>
      </SpotlightCard>
    </div>
  );
}
