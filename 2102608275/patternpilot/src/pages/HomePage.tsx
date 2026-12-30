import { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { FluidIrisCanvas } from '../components/FluidIrisCanvas';
import { HalftoneCube } from '../components/HalftoneCube';
import { MaskedWord, PREMIUM_EASE, Reveal } from '../components/MotionPrimitives';
import { PatternBlueprintShowcase } from '../components/PatternBlueprintShowcase';
import { PatternFamilyCards } from '../components/PatternFamilyCards';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const HOW_IT_WORKS = [
  {
    num: '01',
    title: 'Paste code or describe a problem',
    body: 'Drop in a snippet or explain what you are building.',
  },
  {
    num: '02',
    title: 'Click Analyze',
    body: 'PatternPilot checks your code or matches your problem.',
  },
  {
    num: '03',
    title: 'Get a clear explanation',
    body: 'See the pattern, why it fits, and a simple diagram.',
  },
];

const INSIDE_LINKS = [
  {
    num: '01',
    title: 'Identify patterns',
    subtitle: 'Python, Java, JavaScript, or C++',
    path: '/app?tab=identify',
  },
  {
    num: '02',
    title: 'Get recommendations',
    subtitle: 'Plain-English problem to working code',
    path: '/app?tab=recommend',
  },
  {
    num: '03',
    title: 'Refactor messy code',
    subtitle: 'Anti-patterns and side-by-side rewrite',
    path: '/app?tab=antipatterns',
  },
  {
    num: '04',
    title: 'Developer API',
    subtitle: 'Key auth, rate limits, and OpenAPI 3.1',
    path: '/docs',
  },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const prefersReduced = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const smoothHeroProgress = useSpring(heroProgress, {
    stiffness: 140,
    damping: 26,
    mass: 0.3,
  });
  const heroCardScale = useTransform(smoothHeroProgress, [0, 1], prefersReduced ? [1, 1] : [1, 0.968]);
  const heroCardY = useTransform(smoothHeroProgress, [0, 1], prefersReduced ? [0, 0] : [0, 22]);
  const heroCopyY = useTransform(smoothHeroProgress, [0, 1], prefersReduced ? [0, 0] : [0, -26]);
  const heroCubeY = useTransform(smoothHeroProgress, [0, 1], prefersReduced ? [0, 0] : [0, -40]);

  return (
    <div className="bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* 1. Framed Luminous Iris Hero — concise original copy + new optical UI */}
      <section ref={heroRef} className="mx-auto max-w-[1280px] px-3 pt-2 sm:px-5 sm:pt-3">
        <motion.div
          style={{ scale: heroCardScale, y: heroCardY }}
          className="relative overflow-hidden rounded-[24px] bg-[#f8f6ff] text-[#0c0e1f] ring-1 ring-inset ring-black/[0.08] shadow-[0_24px_60px_-34px_rgba(12,14,31,0.16)] sm:rounded-[28px] dark:bg-[#020416] dark:text-white dark:ring-white/[0.11] dark:shadow-[0_28px_72px_-36px_rgba(0,0,0,0.68)] will-change-transform"
        >
          {/* Real-time pointer-reactive fluid iris aurora canvas */}
          <FluidIrisCanvas variant="hero" />
          {/* Ultra-fine filmic grain */}
          <div aria-hidden="true" className="ev-grain pointer-events-none absolute inset-0 z-[1]" />
          {/* Top 1px specular glass edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 top-0 z-[2] h-px bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/35"
          />

          <div className="relative z-10 mx-auto grid min-h-[500px] max-w-6xl items-center gap-8 px-6 py-16 sm:px-10 md:min-h-[580px] lg:grid-cols-12 lg:gap-6 lg:py-20">
            {/* Left: Crisp minimal headline + primary & quiet catalog actions */}
            <motion.div
              style={{ y: heroCopyY }}
              className="lg:col-span-6 will-change-transform"
            >
              <h1 className="font-display text-[clamp(2.85rem,5.4vw,4.6rem)] font-semibold leading-[1.03] tracking-[-0.042em] [text-wrap:balance]">
                <span className="block">
                  <MaskedWord delay={0.06} className="text-[#0c0e1f] dark:text-white">Find the right</MaskedWord>
                </span>
                <span className="block">
                  <MaskedWord
                    delay={0.14}
                    className="text-[#4f32e6] dark:text-[#b4a4ff]"
                  >
                    design pattern,
                  </MaskedWord>
                </span>
                <span className="block">
                  <MaskedWord delay={0.22} className="text-[#0c0e1f] dark:text-white">instantly</MaskedWord>
                </span>
              </h1>

              <Reveal immediate delay={0.3} y={12} className="mt-9 flex flex-wrap items-center gap-5">
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.015 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={() => onNavigate('/app')}
                  className="group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#0c0e1f] px-6 text-[14px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(12,14,31,0.38)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3df5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f8f6ff] dark:bg-white dark:text-[#06081a] dark:shadow-[0_8px_22px_-10px_rgba(0,0,0,0.55)] dark:focus-visible:ring-white dark:focus-visible:ring-offset-[#1a1448]"
                >
                  <span>Open Pattern Lab</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </motion.button>
                <button
                  type="button"
                  onClick={() => onNavigate('/patterns')}
                  className="text-[14px] font-medium text-[#373a58] transition-colors hover:text-[#0c0e1f] cursor-pointer rounded-full px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3df5] dark:text-white/82 dark:hover:text-white dark:focus-visible:ring-white"
                >
                  All 23 patterns
                </button>
              </Reveal>
            </motion.div>

            {/* Right: Interactive 3D Halftone Cube Sculpture */}
            <motion.div
              style={{ y: heroCubeY }}
              className="relative flex h-[280px] items-center justify-center sm:h-[340px] lg:col-span-6 lg:h-[420px] will-change-transform"
            >
              <HalftoneCube className="h-full w-full max-w-[460px]" />
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* 2. Three Pattern Family Cards (Creational · Structural · Behavioral) */}
      <section className="mx-auto max-w-6xl px-5 pt-16 pb-20 sm:px-6 sm:pt-20 sm:pb-24">
        <Reveal>
          <PatternFamilyCards onNavigate={onNavigate} />
        </Reveal>
      </section>

      {/* 3. What is a design pattern? + Interactive Live Blueprint */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6 sm:pb-28">
        <motion.div
          aria-hidden="true"
          initial={prefersReduced ? false : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.75, ease: PREMIUM_EASE }}
          style={{ originX: 0 }}
          className="mb-14 h-px w-full bg-[var(--rule-hairline)]"
        />

        <Reveal className="max-w-2xl">
          <h2 className="font-display text-[clamp(2rem,3.6vw,2.65rem)] font-semibold tracking-[-0.035em] text-[#0c0e1f] dark:text-white">
            What is a design pattern?
          </h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-[#565872] dark:text-[#9c9eb8]">
            Like a <strong className="font-semibold text-[#0c0e1f] dark:text-white">reusable recipe</strong>, a design pattern is a proven blueprint programmers adapt to solve common problems cleanly.
          </p>
        </Reveal>

        <Reveal delay={0.08} className="mt-10">
          <PatternBlueprintShowcase />
        </Reveal>
      </section>

      {/* 4. How it works (3 Clean Steps) */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-6 sm:pb-28">
        <Reveal>
          <h2 className="font-display text-[clamp(1.85rem,3.2vw,2.35rem)] font-semibold tracking-[-0.03em] text-[#0c0e1f] dark:text-white">
            How it works
          </h2>
        </Reveal>

        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
          {HOW_IT_WORKS.map((step, idx) => (
            <motion.div
              key={step.num}
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ delay: idx * 0.08, duration: 0.48, ease: PREMIUM_EASE }}
              className="group"
            >
              <motion.div
                aria-hidden="true"
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: idx * 0.08, duration: 0.7, ease: PREMIUM_EASE }}
                style={{ originX: 0 }}
                className="mb-5 h-px w-full bg-[var(--rule-hairline)]"
              />
              <span className="font-mono text-[12px] font-medium tabular-nums text-[#5b3df5] dark:text-[#a796ff]">
                {step.num}
              </span>
              <h3 className="mt-2 font-display text-[18px] font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
                {step.title}
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#565872] dark:text-[#9c9eb8]">
                {step.body}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 5. Inside PatternPilot (4 Crisp Interactive Rows) */}
      <section className="mx-auto max-w-6xl px-5 pb-24 sm:px-6 sm:pb-32">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
          <Reveal className="lg:col-span-4">
            <h2 className="font-display text-[clamp(1.85rem,3vw,2.25rem)] font-semibold tracking-[-0.03em] text-[#0c0e1f] lg:sticky lg:top-24 dark:text-white">
              Inside PatternPilot
            </h2>
          </Reveal>

          <div className="lg:col-span-8">
            <div className="divide-y divide-[var(--rule-hairline)] border-y hairline-rule">
              {INSIDE_LINKS.map((item, idx) => (
                <motion.button
                  key={item.num}
                  type="button"
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: idx * 0.05, duration: 0.42, ease: PREMIUM_EASE }}
                  onClick={() => onNavigate(item.path)}
                  className="group flex w-full items-center justify-between gap-4 px-3 py-6 text-left transition-colors duration-200 hover:bg-[#5b3df5]/[0.04] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8b73ff] sm:px-4 dark:hover:bg-white/[0.03]"
                >
                  <div className="flex items-start gap-5">
                    <span className="mt-1 font-mono text-[11.5px] tabular-nums text-[#7f829c] transition-colors group-hover:text-[#5b3df5] dark:group-hover:text-[#a796ff]">
                      {item.num}
                    </span>
                    <div>
                      <p className="font-display text-[17.5px] font-semibold tracking-[-0.02em] text-[#0c0e1f] dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[13.5px] text-[#565872] dark:text-[#9c9eb8]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4.5 w-4.5 shrink-0 text-[#7f829c] transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#6d4aff] dark:group-hover:text-[#c8bcff]" />
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
