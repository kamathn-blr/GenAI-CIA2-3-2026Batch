"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import { ArrowRight, ArrowUpRight, Check, Copy, Loader2 } from "lucide-react";
import { useClerkAvailable } from "@/components/theme/clerk-themed-provider";
import { useGlassShatter } from "@/components/shared/glass-shatter";
import { LazyImage } from "@/components/shared/lazy-image";
import { HolographicTelemetryCard } from "@/components/landing/holographic-telemetry-card";
import PillNav from "@/components/ui/pill-nav";
import { ThemeToggle, useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";

export interface NoirAgenticLandingProps {
  isAuthenticated: boolean;
  userEmail?: string | null;
}

const ENGINE_LAYERS = [
  {
    id: "L1",
    tab: "L1: OCR & PDF",
    code: "LAYER 01 // DOCUMENT INGESTION",
    title: "Deterministic PDF Text & Vision Fallback Extraction",
    description:
      "Extracts billing period dates, kWh units, currency, and totals locally via unpdf before falling back to vision parsing—keeping uploaded statements private inside your account bucket.",
    tag: "unpdf + Groq Vision",
  },
  {
    id: "L2",
    tab: "L2: Verification Gate",
    code: "LAYER 02 // MANDATORY REVIEW GATE",
    title: "Zero Unverified Numbers Enter Primary Analytics",
    description:
      "Uploaded or uncertain fields enter a needs_review queue with explicit missing-field highlights. Only human-confirmed verified bills feed kWh trends and forecasts.",
    tag: "Schema Guarded",
  },
  {
    id: "L3",
    tab: "L3: Normalization",
    code: "LAYER 03 // DAILY PERIOD NORMALIZATION",
    title: "Exact Period-Day Division Across Irregular Cycles",
    description:
      "Billing cycles vary from 27 to 34 days. WattWise computes kWh/day and billed-cost/day per explicit currency without guessing or blending currencies.",
    tag: "Exact kWh/day",
  },
  {
    id: "L4",
    tab: "L4: Anomaly Rules",
    code: "LAYER 04 // DETERMINISTIC ANOMALY ENGINE",
    title: "Explainable Spike, Baseline & Missing-Cycle Alerts",
    description:
      "Every flagged anomaly stores the exact baseline window, percentage deviation, severity tier, and user acknowledge/dismiss workflow—auditable to the source bill.",
    tag: "Rule Engine v1.0",
  },
  {
    id: "L5",
    tab: "L5: Tariff Engine",
    code: "LAYER 05 // CONFIGURABLE TARIFF SLABS",
    title: "Progressive & Flat Tier Simulation with Live Preview",
    description:
      "Configure custom tiered kWh brackets, fixed standing charges, and duties to project forward electricity costs across confidence bounds.",
    tag: "Tiered Calculator",
  },
  {
    id: "L6",
    tab: "L6: Grounded AI",
    code: "LAYER 06 // AUTHORIZED CONTEXT ASSISTANT",
    title: "Voice-Capable Assistant Bound Strictly to Your Ledger",
    description:
      "Answers natural-language questions using your verified analytics JSON context—citing exact billing periods and explicitly noting when data is insufficient.",
    tag: "Voice + Groq AI",
  },
] as const;

const MATRIX_MODULES = [
  {
    id: "#WW-01",
    category: "Core Analytics",
    badge: "Ingestion",
    title: "Verified Bill Tracking & Review Queue",
    description:
      "Manual entry, duplicate cycle warnings, and PDF/image extraction review so every meter reading and billing total is accurate before entering KPIs.",
    tags: ["Next.js", "Zod", "unpdf"],
    hrefAuth: "/bills",
    hrefGuest: "/login?redirectTo=%2Fbills",
    cursorColor: "#CDF22B",
    cursorLabel: "Bills Agent",
  },
  {
    id: "#WW-02",
    category: "Core Analytics",
    badge: "Analytics",
    title: "Daily Normalized Consumption & Expense Trends",
    description:
      "Compare 3-month, 6-month, 12-month, and custom intervals with kWh/day vs Total kWh switching and currency-safe expense bar visualizations.",
    tags: ["Recharts", "RLS", "PostgreSQL"],
    hrefAuth: "/analytics",
    hrefGuest: "/login?redirectTo=%2Fanalytics",
    cursorColor: "#38BDF8",
    cursorLabel: "Charts Agent",
  },
  {
    id: "#WW-03",
    category: "Core Analytics",
    badge: "Detection",
    title: "Deterministic Anomaly & Spike Diagnostics",
    description:
      "Detects sharp usage surges, rolling baseline shifts, and billing gaps with inspectable numerical evidence—never opaque black-box alerts.",
    tags: ["Deterministic Rules", "Audit Trail"],
    hrefAuth: "/anomalies",
    hrefGuest: "/login?redirectTo=%2Fanomalies",
    cursorColor: "#F59E0B",
    cursorLabel: "Anomaly Agent",
    desktopOnlyCursor: true,
  },
  {
    id: "#WW-04",
    category: "Core Analytics",
    badge: "Forecasting",
    title: "Weighted Demand Projection & Tariff Sim",
    description:
      "Projects next 30/60/90-day consumption bands paired against user-defined progressive or flat utility slab structures.",
    tags: ["Weighted Average", "Tariff Slabs"],
    hrefAuth: "/forecast",
    hrefGuest: "/login?redirectTo=%2Fforecast",
    cursorColor: "#A855F7",
    cursorLabel: "Forecast Agent",
  },
  {
    id: "#WW-05",
    category: "AI & Automation",
    badge: "AI Assistant",
    title: "Grounded Conversational & Voice Analyst",
    description:
      "Ask voice or typed questions about consumption swings and cost drivers with spoken Web Speech playback and strict data grounding.",
    tags: ["Groq API", "Web Speech", "Voice UI"],
    hrefAuth: "/assistant",
    hrefGuest: "/login?redirectTo=%2Fassistant",
    cursorColor: "#EC4899",
    cursorLabel: "Voice Agent",
    desktopOnlyCursor: true,
  },
  {
    id: "#WW-06",
    category: "AI & Automation",
    badge: "Reporting & API",
    title: "Exportable PDF Statements & Scoped API Keys",
    description:
      "Generate crisp downloadable monthly/annual PDF consumption reports and issue hashed Bearer tokens with granular scope permissions.",
    tags: ["OpenAPI", "SHA-256 Pepper", "PDF"],
    hrefAuth: "/reports",
    hrefGuest: "/login?redirectTo=%2Freports",
    cursorColor: "#22C55E",
    cursorLabel: "PDF & API Agent",
    desktopOnlyCursor: true,
  },
] as const;

export const HERO_ELEMENT_IDS = [
  "nav-brand",
  "nav-links",
  "nav-actions",
  "hero-script",
  "hero-wordmark",
  "hero-pill",
  "hero-pitch",
  "hero-cta-primary",
  "hero-cta-secondary",
  "hero-kpi-1",
  "hero-kpi-2",
  "hero-kpi-3",
  "hero-artwork-frame",
  "hero-artwork-footer",
  "hero-card-1",
  "hero-card-2",
  "hero-card-3",
  "hero-stack",
  "hero-index-bar",
] as const;

export const SCROLL_ELEMENT_IDS = [
  "phil-eyebrow",
  "phil-title",
  "phil-para-1",
  "phil-para-2",
  "phil-quote",
  "phil-ax-1",
  "phil-ax-2",
  "phil-ax-3",
  "eng-pill",
  "eng-title",
  "eng-stat-1",
  "eng-stat-2",
  "eng-stat-3",
  "eng-stat-4",
  "eng-stack-bar",
  "eng-panel",
  "mat-eyebrow",
  "mat-title",
  "mat-filters",
  "mat-#WW-01",
  "mat-#WW-02",
  "mat-#WW-03",
  "mat-#WW-04",
  "mat-#WW-05",
  "mat-#WW-06",
  "acc-eyebrow",
  "acc-headline",
  "acc-cta",
  "acc-links",
  "acc-footer",
] as const;

export type SpreadOrigin = "tl" | "tr" | "bl" | "br";

export interface AgentIdentity {
  slot: 0 | 1 | 2 | 3;
  name: string;
  color: string;
  desktopOnly: boolean;
}

export interface ElementBuildPlan {
  agentSlot: 0 | 1 | 2 | 3;
  heroDelay: number;
  scrollStagger: number;
  spreadFrom: SpreadOrigin;
  bendX: number;
  bendY: number;
  sweepEndX: number;
  sweepEndY: number;
}

const AGENT_DEFINITIONS = [
  { name: "Architect", color: "#CDF22B" },
  { name: "Vector", color: "#38BDF8" },
  { name: "Typesetter", color: "#F59E0B" },
  { name: "Assembler", color: "#A855F7" },
] as const;

const SPREAD_ORIGINS: readonly SpreadOrigin[] = ["tl", "tr", "bl", "br"];

function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a unique, non-monotonous build schedule for each page load:
 * - Shuffles which of the 4 cursor agents owns which UI sub-element.
 * - Randomizes Hero build order & scroll stagger within the 60% completion window.
 * - Varies box spread origins (tl/tr/bl/br) and cursor curve waypoints per element.
 */
export function createRandomizedBuildMap(seed: number): {
  agents: readonly AgentIdentity[];
  plans: Record<string, ElementBuildPlan>;
} {
  const rng = mulberry32(seed + 137);
  const shuffledDefs = seededShuffle(AGENT_DEFINITIONS, rng);
  const agents: AgentIdentity[] = shuffledDefs.map((def, idx) => ({
    slot: idx as 0 | 1 | 2 | 3,
    name: def.name,
    color: def.color,
    desktopOnly: idx >= 2,
  }));

  const plans: Record<string, ElementBuildPlan> = {};

  // Navbar builds fast on load across randomized slots; rest of Hero shuffles completely
  const navIds = HERO_ELEMENT_IDS.slice(0, 3);
  const heroBodyIds = seededShuffle(HERO_ELEMENT_IDS.slice(3), rng);
  const navSlots = seededShuffle([0, 1, 2, 3] as const, rng);
  const perAgentCount = [0, 0, 0, 0];

  navIds.forEach((id, i) => {
    const slot = navSlots[i % 4];
    perAgentCount[slot] += 1;
    plans[id] = {
      agentSlot: slot,
      heroDelay: i * 0.025,
      scrollStagger: 0,
      spreadFrom: SPREAD_ORIGINS[Math.floor(rng() * SPREAD_ORIGINS.length)],
      bendX: (rng() - 0.5) * 26,
      bendY: (rng() - 0.5) * 18,
      sweepEndX: 20 + rng() * 64,
      sweepEndY: 22 + rng() * 54,
    };
  });

  heroBodyIds.forEach((id, i) => {
    const slot = ((i + Math.floor(rng() * 4)) % 4) as 0 | 1 | 2 | 3;
    const queuePos = perAgentCount[slot];
    perAgentCount[slot] += 1;
    const spreadFrom =
      SPREAD_ORIGINS[Math.floor(rng() * SPREAD_ORIGINS.length)];
    plans[id] = {
      agentSlot: slot,
      heroDelay: Math.min(0.58, 0.05 + queuePos * 0.125 + rng() * 0.025),
      scrollStagger: 0,
      spreadFrom,
      bendX: (rng() - 0.5) * 32,
      bendY: (rng() - 0.5) * 26,
      sweepEndX: 16 + rng() * 70,
      sweepEndY: 18 + rng() * 62,
    };
  });

  // Below-the-fold sections get randomized agent owners, origins, and curve paths
  const shuffledScroll = seededShuffle(SCROLL_ELEMENT_IDS, rng);
  shuffledScroll.forEach((id, i) => {
    const slot = ((i + Math.floor(rng() * 4)) % 4) as 0 | 1 | 2 | 3;
    plans[id] = {
      agentSlot: slot,
      heroDelay: 0,
      scrollStagger: rng() * 0.16,
      spreadFrom: SPREAD_ORIGINS[Math.floor(rng() * SPREAD_ORIGINS.length)],
      bendX: (rng() - 0.5) * 34,
      bendY: (rng() - 0.5) * 28,
      sweepEndX: 15 + rng() * 72,
      sweepEndY: 18 + rng() * 64,
    };
  });

  return { agents, plans };
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeOutCubic(value: number): number {
  const x = clamp01(value);
  return 1 - Math.pow(1 - x, 3);
}

function cubicBezierAt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  value: number,
): number {
  const t = clamp01(value);
  if (t === 0 || t === 1) return t;
  let lo = 0;
  let hi = 1;
  let u = t;
  for (let i = 0; i < 12; i += 1) {
    u = (lo + hi) * 0.5;
    const inv = 1 - u;
    const xu =
      3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
    if (xu < t) lo = u;
    else hi = u;
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function subscribeReducedMotion(listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

interface BuildController {
  registerElement: (
    id: string,
    el: HTMLElement | null,
    isHero: boolean,
  ) => () => void;
  subscribeListener: (id: string, listener: () => void) => () => void;
  subscribeOverall: (listener: () => void) => () => void;
  getSnapshot: (id: string) => string;
  getServerSnapshot: () => string;
  getOverallPercent: () => number;
  getOverallServerPercent: () => number;
  getPlan: (id: string) => ElementBuildPlan;
  getAgent: (slot: 0 | 1 | 2 | 3) => AgentIdentity;
  setReducedMotion: (reduced: boolean) => void;
  setSeed: (seed: number) => void;
  setHeroClock: (clock: number) => void;
  recompute: (forceScrollCheck?: boolean, nowMs?: number) => boolean;
  isAllBuilt: () => boolean;
}

const FALLBACK_PLAN: ElementBuildPlan = {
  agentSlot: 0,
  heroDelay: 0.1,
  scrollStagger: 0.04,
  spreadFrom: "tl",
  bendX: 12,
  bendY: -10,
  sweepEndX: 74,
  sweepEndY: 32,
};

const DONE_SNAPSHOT = "1|0|0";

function createBuildStore(initialReducedMotion: boolean): BuildController {
  let isReduced = initialReducedMotion;
  let allCompleted = initialReducedMotion;
  let heroClock = initialReducedMotion ? 1 : 0;
  let buildSeed = 0;
  let buildMap = createRandomizedBuildMap(0);
  let lastViewportKey = "";
  let lastScrollTickMs = 0;
  let overallPct = initialReducedMotion ? 100 : 0;

  const overallListeners = new Set<() => void>();
  const parts = new Map<
    string,
    {
      el: HTMLElement | null;
      isHero: boolean;
      maxP: number;
      targetP: number;
      listeners: Set<() => void>;
    }
  >();
  const snapshots = new Map<string, string>();

  const emitChanged = () => {
    // Pick at most ONE active cursor per agent slot so cursors never crowd the screen
    const activeBySlot: Record<number, { id: string; p: number } | null> = {
      0: null,
      1: null,
      2: null,
      3: null,
    };

    if (!isReduced && !allCompleted) {
      parts.forEach((entry, id) => {
        if (entry.maxP <= 0.01 || entry.maxP >= 1) return;
        const plan = buildMap.plans[id] ?? FALLBACK_PLAN;
        const cur = activeBySlot[plan.agentSlot];
        if (!cur || entry.maxP > cur.p) {
          activeBySlot[plan.agentSlot] = { id, p: entry.maxP };
        }
      });
    }

    parts.forEach((entry, id) => {
      const done = isReduced || allCompleted || entry.maxP >= 1;
      let nextSnap = DONE_SNAPSHOT;
      if (!done) {
        const plan = buildMap.plans[id] ?? FALLBACK_PLAN;
        const isCursorOwner = activeBySlot[plan.agentSlot]?.id === id ? 1 : 0;
        nextSnap = `${entry.maxP.toFixed(3)}|${isCursorOwner}|${buildSeed}`;
      }
      if (snapshots.get(id) !== nextSnap) {
        snapshots.set(id, nextSnap);
        entry.listeners.forEach((listener) => listener());
      }
    });

    let nextPct = overallPct;
    if (isReduced || allCompleted) {
      nextPct = 100;
    } else if (parts.size > 0) {
      let sum = 0;
      parts.forEach((entry) => {
        sum += entry.maxP;
      });
      nextPct = Math.min(
        100,
        Math.max(overallPct, Math.round((sum / parts.size) * 100)),
      );
    }

    if (nextPct !== overallPct) {
      overallPct = nextPct;
      overallListeners.forEach((listener) => listener());
    }
  };

  const recompute = (forceScrollCheck = false, nowMs?: number): boolean => {
    if (isReduced || allCompleted || typeof window === "undefined") return false;

    const now = nowMs ?? (typeof performance !== "undefined" ? performance.now() : Date.now());
    const dtSec =
      lastScrollTickMs > 0
        ? Math.min(0.05, Math.max(0.008, (now - lastScrollTickMs) / 1000))
        : 0.016;
    lastScrollTickMs = now;
    const maxScrollStep = 0.55 * dtSec;

    const vh = window.innerHeight || 800;
    const docHeight = document.documentElement?.scrollHeight || vh;
    const scrollY = window.scrollY || 0;
    const viewportKey = `${Math.round(scrollY)}|${vh}|${docHeight}`;
    const scrollChanged = forceScrollCheck || viewportKey !== lastViewportKey;
    lastViewportKey = viewportKey;

    const remainingScroll = Math.max(0, docHeight - (scrollY + vh));
    let anyProgressChanged = false;
    let hasScrollCatchup = false;

    parts.forEach((entry, id) => {
      if (entry.maxP >= 1) return;
      const plan = buildMap.plans[id] ?? FALLBACK_PLAN;
      let nextMaxP = entry.maxP;

      if (entry.isHero) {
        const raw = clamp01((heroClock - plan.heroDelay) / 0.4);
        const quantized = raw >= 0.985 ? 1 : Math.round(raw * 500) / 500;
        nextMaxP = Math.max(entry.maxP, quantized);
      } else {
        if (scrollChanged) {
          const el = entry.el;
          if (el) {
            const rect = el.getBoundingClientRect();
            const triggerY = rect.top + Math.min(rect.height * 0.25, 42);
            const enterY = vh * (0.98 - plan.scrollStagger);
            const finishY = vh * (0.4 + plan.scrollStagger * 0.35);
            const scrollP = clamp01(
              (enterY - triggerY) / Math.max(120, enterY - finishY),
            );

            const bottomBoost =
              remainingScroll <= 120 && rect.top < vh * 0.98
                ? clamp01(1 - remainingScroll / 120)
                : 0;

            let raw = Math.max(scrollP, bottomBoost);
            if (remainingScroll <= 4 && rect.top < vh) {
              raw = 1;
            }
            entry.targetP = Math.max(entry.targetP, raw);
          }
        }

        if (entry.targetP >= 1 && remainingScroll <= 4) {
          nextMaxP = 1;
        } else if (entry.targetP > entry.maxP) {
          // Smoothly glide cursor progress toward scroll target (~0.9s full sweep per element)
          const stepped = Math.min(entry.targetP, entry.maxP + maxScrollStep);
          const quantized =
            stepped >= 0.985 ? 1 : Math.round(stepped * 500) / 500;
          nextMaxP = Math.max(entry.maxP, quantized);
          if (nextMaxP < entry.targetP) {
            hasScrollCatchup = true;
          }
        }
      }

      if (nextMaxP !== entry.maxP) {
        entry.maxP = nextMaxP;
        anyProgressChanged = true;
      }
    });

    if (anyProgressChanged) {
      if (parts.size > 0) {
        let everyBuilt = true;
        parts.forEach((entry) => {
          if (entry.maxP < 1) everyBuilt = false;
        });
        if (everyBuilt) {
          allCompleted = true;
        }
      }
      emitChanged();
    }

    return hasScrollCatchup;
  };

  return {
    registerElement(id, el, isHero) {
      const existing = parts.get(id);
      const listeners = existing?.listeners ?? new Set<() => void>();
      const maxP =
        isReduced || allCompleted ? 1 : (existing?.maxP ?? 0);
      const targetP =
        isReduced || allCompleted ? 1 : (existing?.targetP ?? 0);
      parts.set(id, { el, isHero, maxP, targetP, listeners });
      if (maxP >= 1) {
        snapshots.set(id, DONE_SNAPSHOT);
      } else if (!snapshots.has(id)) {
        snapshots.set(id, `0.000|0|${buildSeed}`);
      }
      return () => {
        const cur = parts.get(id);
        if (cur && cur.listeners.size === 0) {
          parts.delete(id);
          snapshots.delete(id);
        } else if (cur) {
          cur.el = null;
        }
      };
    },
    subscribeListener(id, listener) {
      let entry = parts.get(id);
      if (!entry) {
        entry = {
          el: null,
          isHero: false,
          maxP: isReduced || allCompleted ? 1 : 0,
          targetP: isReduced || allCompleted ? 1 : 0,
          listeners: new Set(),
        };
        parts.set(id, entry);
      }
      entry.listeners.add(listener);
      return () => {
        entry?.listeners.delete(listener);
      };
    },
    subscribeOverall(listener) {
      overallListeners.add(listener);
      return () => {
        overallListeners.delete(listener);
      };
    },
    getSnapshot(id) {
      if (isReduced || allCompleted) return DONE_SNAPSHOT;
      return snapshots.get(id) ?? `0.000|0|${buildSeed}`;
    },
    getServerSnapshot() {
      return isReduced ? DONE_SNAPSHOT : "0.000|0|0";
    },
    getOverallPercent() {
      return isReduced || allCompleted ? 100 : overallPct;
    },
    getOverallServerPercent() {
      return isReduced ? 100 : 0;
    },
    getPlan(id) {
      return buildMap.plans[id] ?? FALLBACK_PLAN;
    },
    getAgent(slot) {
      return buildMap.agents[slot] ?? buildMap.agents[0];
    },
    setReducedMotion(reduced) {
      if (isReduced === reduced) return;
      isReduced = reduced;
      if (reduced) {
        allCompleted = true;
        parts.forEach((entry) => {
          entry.maxP = 1;
        });
      }
      emitChanged();
    },
    setSeed(seed) {
      if (buildSeed === seed) return;
      buildSeed = seed;
      buildMap = createRandomizedBuildMap(seed);
      emitChanged();
    },
    setHeroClock(clock) {
      heroClock = clock;
    },
    recompute,
    isAllBuilt() {
      return isReduced || allCompleted;
    },
  };
}

/**
 * Isolated per-element build store:
 * - Zero root component re-renders while animating: ONLY the 3–5 currently active
 *   sub-elements update per frame via useSyncExternalStore.
 * - Single-RAF hero choreography (no double-RAF 30fps lag) and automatic listener
 *   detachment once the website finishes building.
 */
function useAgentBuildController(reducedMotion: boolean): BuildController {
  const [store] = React.useState(() => createBuildStore(reducedMotion));

  React.useEffect(() => {
    store.setReducedMotion(reducedMotion);
  }, [reducedMotion, store]);

  // Client-only randomized seed inside RAF (hydration-safe, non-monotonous every visit)
  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    const raf = window.requestAnimationFrame(() => {
      const randVal =
        typeof window.crypto?.getRandomValues === "function"
          ? window.crypto.getRandomValues(new Uint32Array(1))[0]
          : Math.floor(Math.random() * 0xffffffff);
      store.setSeed((randVal % 999983) + 1);
      store.recompute(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [reducedMotion, store]);

  // Unhurried 60-120fps Hero assembly (~4.2s so every box spread & typed phrase is clearly visible)
  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;
    let raf = 0;
    let start: number | null = null;
    const duration = 4200;

    const tick = (now: number) => {
      if (start === null) start = now;
      const t = clamp01((now - start) / duration);
      store.setHeroClock(t);
      store.recompute(false, now);
      if (t < 1 && !store.isAllBuilt()) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [reducedMotion, store]);

  // Scroll & resize watcher with smooth catch-up RAF; self-removes when all built
  React.useEffect(() => {
    if (reducedMotion || typeof window === "undefined") return;

    let rafId = 0;
    const stepScroll = (now: number) => {
      rafId = 0;
      const needsMore = store.recompute(true, now);
      if (store.isAllBuilt()) {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        return;
      }
      if (needsMore) {
        rafId = window.requestAnimationFrame(stepScroll);
      }
    };

    const schedule = () => {
      if (store.isAllBuilt()) {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        return;
      }
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(stepScroll);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [reducedMotion, store]);

  return store;
}

/**
 * Progressively writes characters into a block while maintaining exact SSR/accessibility parity.
 */
function TypedBuildText({
  text,
  progress,
  start = 0.22,
  end = 0.9,
  showCaret = true,
  className,
}: {
  text: string;
  progress: number;
  start?: number;
  end?: number;
  showCaret?: boolean;
  className?: string;
}) {
  if (progress >= 1) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const localP = easeOutCubic(
    clamp01((progress - start) / Math.max(0.05, end - start)),
  );
  const count = Math.floor(localP * text.length);

  if (count >= text.length) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const visibleSlice = text.slice(0, count);
  const typingActive = showCaret && progress > start && count > 0;

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {visibleSlice}
        {typingActive ? (
          <span className="ml-0.5 inline-block h-[0.88em] w-[2px] animate-pulse bg-[#2563EB] align-middle" />
        ) : null}
      </span>
    </span>
  );
}

function getSpreadGeometry(origin: SpreadOrigin, spreadT: number) {
  const shrink = 76 * (1 - spreadT);

  if (origin === "tl") {
    return {
      top: 0,
      left: 0,
      right: shrink,
      bottom: shrink,
      transformOrigin: "top left",
      dragX: 100 - shrink,
      dragY: 100 - shrink,
    };
  }
  if (origin === "tr") {
    return {
      top: 0,
      right: 0,
      left: shrink,
      bottom: shrink,
      transformOrigin: "top right",
      dragX: shrink,
      dragY: 100 - shrink,
    };
  }
  if (origin === "bl") {
    return {
      bottom: 0,
      left: 0,
      top: shrink,
      right: shrink,
      transformOrigin: "bottom left",
      dragX: 100 - shrink,
      dragY: shrink,
    };
  }
  return {
    bottom: 0,
    right: 0,
    top: shrink,
    left: shrink,
    transformOrigin: "bottom right",
    dragX: shrink,
    dragY: shrink,
  };
}

function AgentBuildable({
  id,
  controller,
  dimW,
  dimH,
  isHero = false,
  className,
  style,
  children,
}: {
  id: string;
  controller: BuildController;
  dimW: number;
  dimH: number;
  isHero?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children:
    | React.ReactNode
    | ((ctx: { p: number; isComplete: boolean }) => React.ReactNode);
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const cleanup = controller.registerElement(id, ref.current, isHero);
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      controller.recompute(true);
      return cleanup;
    }
    const raf = window.requestAnimationFrame(() => {
      controller.recompute(true);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      cleanup();
    };
  }, [controller, id, isHero]);

  const subscribePart = React.useCallback(
    (listener: () => void) => controller.subscribeListener(id, listener),
    [controller, id],
  );
  const getPartSnapshot = React.useCallback(
    () => controller.getSnapshot(id),
    [controller, id],
  );
  const snapshot = React.useSyncExternalStore(
    subscribePart,
    getPartSnapshot,
    controller.getServerSnapshot,
  );

  const [pStr, cursorFlag] = snapshot.split("|");
  const p = Number(pStr) || 0;
  const isComplete = p >= 1;
  const plan = controller.getPlan(id);
  const agent = controller.getAgent(plan.agentSlot);
  const isAgentCursorOwner = !isComplete && cursorFlag === "1";

  const spreadT = cubicBezierAt(0.22, 1, 0.36, 1, clamp01(p / 0.58));
  const geom = getSpreadGeometry(plan.spreadFrom, spreadT);
  const frameOpacity = isComplete ? 0 : clamp01(1 - (p - 0.68) / 0.32);

  const liveW = Math.max(24, Math.round(lerp(dimW * 0.24, dimW, spreadT)));
  const liveH = Math.max(16, Math.round(lerp(dimH * 0.24, dimH, spreadT)));

  // Cursor drags spread handle first (0 -> 0.58), then glides smoothly along authoring curve
  let curX = geom.dragX;
  let curY = geom.dragY;

  if (p > 0.58) {
    const glideT = cubicBezierAt(
      0.25,
      0.9,
      0.35,
      1,
      clamp01((p - 0.58) / 0.42),
    );
    const endDrag = getSpreadGeometry(plan.spreadFrom, 1);
    const arc = Math.sin(glideT * Math.PI);
    curX =
      lerp(endDrag.dragX, plan.sweepEndX, glideT) + plan.bendX * arc * 0.45;
    curY =
      lerp(endDrag.dragY, plan.sweepEndY, glideT) + plan.bendY * arc * 0.45;
  } else {
    const arc = Math.sin(spreadT * Math.PI);
    curX = clamp01((geom.dragX + plan.bendX * arc * 0.2) / 100) * 100;
    curY = clamp01((geom.dragY + plan.bendY * arc * 0.2) / 100) * 100;
  }

  const cursorOpacity =
    p < 0.12 ? clamp01(p / 0.12) : p > 0.84 ? clamp01((1 - p) / 0.16) : 1;

  const content =
    typeof children === "function" ? children({ p, isComplete }) : children;

  return (
    <div
      ref={ref}
      data-agent-buildable={id}
      style={style}
      className={cn("relative", className)}
    >
      {/* Spreading container masks & grows block cleanly from randomized origin corner */}
      <div
        className="h-full w-full"
        style={
          isComplete
            ? undefined
            : {
                opacity: easeOutCubic(clamp01(p / 0.22)),
                clipPath: `inset(${geom.top.toFixed(1)}% ${geom.right.toFixed(1)}% ${geom.bottom.toFixed(1)}% ${geom.left.toFixed(1)}% round 6px)`,
                transform: `scale(${lerp(0.95, 1, spreadT).toFixed(3)})`,
                transformOrigin: geom.transformOrigin,
                willChange: "clip-path, transform, opacity",
              }
        }
      >
        {content}
      </div>

      {/* Expanding Figma Wireframe + Corner Handles + Dynamic Dimensions */}
      {!isComplete && p > 0.01 && frameOpacity > 0.02 ? (
        <div
          aria-hidden="true"
          data-agent-wireframe={id}
          style={{
            top: `calc(${geom.top.toFixed(1)}% - 2px)`,
            right: `calc(${geom.right.toFixed(1)}% - 2px)`,
            bottom: `calc(${geom.bottom.toFixed(1)}% - 2px)`,
            left: `calc(${geom.left.toFixed(1)}% - 2px)`,
            opacity: frameOpacity,
            willChange: "opacity",
          }}
          className="pointer-events-none absolute z-10 border border-[#2563EB]"
        >
          <span className="absolute -left-1 -top-1 h-2 w-2 border border-[#2563EB] bg-white" />
          <span className="absolute -right-1 -top-1 h-2 w-2 border border-[#2563EB] bg-white" />
          <span className="absolute -bottom-1 -left-1 h-2 w-2 border border-[#2563EB] bg-white" />
          <span className="absolute -bottom-1 -right-1 h-2 w-2 border border-[#2563EB] bg-white" />
          <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 rounded bg-[#2563EB] px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none text-white whitespace-nowrap">
            {liveW} × {liveH}
          </span>
        </div>
      ) : null}

      {/* Shared Pool Cursor: rendered ONLY while building its current element, disappears permanently on complete */}
      {isAgentCursorOwner && p > 0.01 ? (
        <div
          aria-hidden="true"
          data-agent-cursor={agent.name}
          style={{
            left: `${curX.toFixed(1)}%`,
            top: `${curY.toFixed(1)}%`,
            opacity: cursorOpacity,
            transform: "translate3d(-3px, -3px, 0)",
          }}
          className={cn(
            "pointer-events-none absolute z-20 will-change-transform",
            agent.desktopOnly ? "hidden md:block" : "block",
          )}
        >
          <div className="flex items-start gap-1">
            <svg
              width="17"
              height="17"
              viewBox="0 0 18 18"
              fill="none"
              className="shrink-0 drop-shadow-sm"
            >
              <path
                d="M2.5 2L14.5 7.4L9.2 9.5L7.1 14.8L2.5 2Z"
                fill={agent.color}
                stroke="#08090B"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
            </svg>
            <span
              style={{ backgroundColor: agent.color }}
              className="mt-2 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold leading-none text-[#08090B] shadow-sm whitespace-nowrap"
            >
              {agent.name}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BuildProgressBadge({ controller }: { controller: BuildController }) {
  const subscribe = React.useCallback(
    (listener: () => void) => controller.subscribeOverall(listener),
    [controller],
  );
  const getSnapshot = React.useCallback(
    () => controller.getOverallPercent(),
    [controller],
  );
  const getServerSnapshot = React.useCallback(
    () => controller.getOverallServerPercent(),
    [controller],
  );
  const pct = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return (
    <div
      data-testid="build-progress-pill"
      aria-label={`Page build progress ${pct}%`}
      className="inline-flex h-7 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--ww-text)]"
    >
      <span className="hidden sm:inline text-[var(--ww-text-muted)]">
        BUILD
      </span>
      <span className="tabular-nums text-[var(--ww-accent)]">{pct}%</span>
      <span
        aria-hidden="true"
        className="h-1.5 w-8 overflow-hidden rounded-full bg-[var(--border)] sm:w-11"
      >
        <span
          style={{ width: `${pct}%` }}
          className="block h-full rounded-full bg-[#CDF22B] transition-[width] duration-150 ease-out"
        />
      </span>
    </div>
  );
}

function ClerkSessionSync({
  onResolve,
}: {
  onResolve: (state: { isAuth: boolean; email: string | null }) => void;
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  React.useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      onResolve({ isAuth: false, email: null });
      return;
    }

    let cancelled = false;
    const email =
      user?.primaryEmailAddress?.emailAddress ??
      user?.emailAddresses?.[0]?.emailAddress ??
      null;

    // Confirm server session cookie is valid before rewriting DISPATCH -> DASHBOARD
    // so stale or unverified browser sessions navigate directly to /login instead of
    // wasting a round-trip through /dashboard -> 307 -> /login.
    void fetch("/api/v1/auth/session", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return false;
        const data = (await res.json()) as { authenticated?: boolean };
        return Boolean(data.authenticated);
      })
      .catch(() => false)
      .then((serverAuthenticated) => {
        if (cancelled) return;
        onResolve({
          isAuth: serverAuthenticated,
          email: serverAuthenticated ? email : null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, user, onResolve]);

  return null;
}

export function NoirAgenticLanding({
  isAuthenticated: initialAuth,
  userEmail: initialEmail = null,
}: NoirAgenticLandingProps) {
  const { theme } = useTheme();
  const { triggerShatter } = useGlassShatter();
  const clerkAvailable = useClerkAvailable();
  const [clientAuth, setClientAuth] = React.useState<{
    isAuth: boolean;
    email: string | null;
  } | null>(null);
  const [pendingNavKey, setPendingNavKey] = React.useState<string | null>(null);

  const isAuthenticated = clientAuth ? clientAuth.isAuth : initialAuth;
  const userEmail = clientAuth ? clientAuth.email : initialEmail;
  const primaryActionHref = isAuthenticated ? "/dashboard" : "/login";

  const handlePrimaryCtaClick = React.useCallback(
    (
      key: string,
      href: string,
      event: React.MouseEvent<HTMLAnchorElement>,
    ) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }

      const started = triggerShatter({
        href,
        originX: event.clientX,
        originY: event.clientY,
        sourceEl: event.currentTarget,
        onStart: () => setPendingNavKey(key),
      });
      if (started) {
        event.preventDefault();
      } else {
        setPendingNavKey(key);
      }
    },
    [triggerShatter],
  );

  React.useEffect(() => {
    if (!pendingNavKey) return;
    const timer = window.setTimeout(() => setPendingNavKey(null), 10000);
    const clear = () => setPendingNavKey(null);
    window.addEventListener("pageshow", clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", clear);
    };
  }, [pendingNavKey]);

  const reducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const controller = useAgentBuildController(reducedMotion);

  const [activeLayerId, setActiveLayerId] = React.useState<string>("L1");
  const [matrixFilter, setMatrixFilter] = React.useState<
    "All" | "Core Analytics" | "AI & Automation"
  >("All");
  const [copiedUrl, setCopiedUrl] = React.useState(false);

  // Always restart landing animation cleanly from the top About/Hero section on reload
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const prevRestoration =
      "scrollRestoration" in window.history
        ? window.history.scrollRestoration
        : null;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
    window.scrollTo({ top: 0, behavior: "instant" });

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    };
    window.addEventListener("pageshow", onPageShow);

    return () => {
      window.removeEventListener("pageshow", onPageShow);
      if (prevRestoration && "scrollRestoration" in window.history) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  const smoothScrollRafRef = React.useRef<number>(0);

  // Cancel in-flight smooth scroll if user interrupts manually
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const cancelNavScroll = () => {
      if (smoothScrollRafRef.current) {
        window.cancelAnimationFrame(smoothScrollRafRef.current);
        smoothScrollRafRef.current = 0;
      }
    };
    const cancelOnKey = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "PageUp" ||
        event.key === "PageDown" ||
        event.key === "Home" ||
        event.key === "End" ||
        event.key === " "
      ) {
        cancelNavScroll();
      }
    };
    window.addEventListener("wheel", cancelNavScroll, { passive: true });
    window.addEventListener("touchstart", cancelNavScroll, { passive: true });
    window.addEventListener("keydown", cancelOnKey, { passive: true });
    return () => {
      cancelNavScroll();
      window.removeEventListener("wheel", cancelNavScroll);
      window.removeEventListener("touchstart", cancelNavScroll);
      window.removeEventListener("keydown", cancelOnKey);
    };
  }, []);

  const handleSmoothNav = (sectionId: string) => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const target = document.getElementById(sectionId);
    if (!target) return;

    const maxScroll = Math.max(
      0,
      (document.documentElement?.scrollHeight ?? 0) - window.innerHeight,
    );
    const rawTarget = Math.max(
      0,
      target.getBoundingClientRect().top + window.scrollY - 96,
    );
    const targetTop = maxScroll > 0 ? Math.min(maxScroll, rawTarget) : rawTarget;

    if (reducedMotion || typeof window.requestAnimationFrame !== "function") {
      window.scrollTo({ top: targetTop, behavior: "instant" });
      return;
    }

    if (smoothScrollRafRef.current) {
      window.cancelAnimationFrame(smoothScrollRafRef.current);
      smoothScrollRafRef.current = 0;
    }

    const startY = window.scrollY || 0;
    const distance = targetTop - startY;
    if (Math.abs(distance) < 4) return;

    const duration = Math.min(
      920,
      Math.max(460, 340 + Math.abs(distance) * 0.22),
    );
    let startTime: number | null = null;

    const step = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const t = clamp01(elapsed / duration);
      // Responsive cubic-bezier(0.22, 1, 0.36, 1) ease-out for instant start & silky deceleration
      const eased = cubicBezierAt(0.22, 1, 0.36, 1, t);
      window.scrollTo({ top: startY + distance * eased, behavior: "instant" });
      if (t < 1) {
        smoothScrollRafRef.current = window.requestAnimationFrame(step);
      } else {
        smoothScrollRafRef.current = 0;
      }
    };

    smoothScrollRafRef.current = window.requestAnimationFrame(step);
  };

  const handleBlockPointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
    },
    [],
  );

  const handleCopyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText("https://wattwise-amber.vercel.app");
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  };

  const selectedLayer =
    ENGINE_LAYERS.find((layer) => layer.id === activeLayerId) ?? ENGINE_LAYERS[0];

  const filteredMatrix =
    matrixFilter === "All"
      ? MATRIX_MODULES
      : MATRIX_MODULES.filter((item) => item.category === matrixFilter);

  const heroPitchText =
    "Tracking 24/7 verified electricity bills, deterministic anomaly baselines, and tariff cost simulations from first principles — zero guesswork, total clarity.";

  return (
    <div className="relative min-h-screen overflow-x-clip text-[var(--foreground)] selection:bg-[#CDF22B] selection:text-[#08090B]">
      {clerkAvailable ? <ClerkSessionSync onResolve={setClientAuth} /> : null}
      {/* Background Outlined Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-10 flex justify-center overflow-hidden select-none"
      >
        <span
          className="text-[clamp(4.5rem,17vw,14rem)] font-black uppercase leading-none tracking-tighter opacity-35"
          style={{
            color: "transparent",
            WebkitTextStroke: "1.25px var(--ww-border)",
          }}
        >
          WATTWISE
        </span>
      </div>

      {/* Floating Capsule Top Navigation (sub-elements built individually) */}
      <header className="sticky top-4 z-40 mx-auto max-w-4xl px-4">
        <nav
          aria-label="Primary landing navigation"
          className="flex items-center justify-between gap-3 rounded-full border border-[var(--border)] bg-[var(--ww-surface)]/92 px-3 py-1.5 shadow-lg backdrop-blur-md"
        >
          <AgentBuildable
            id="nav-brand"
            controller={controller}
            isHero
            dimW={142}
            dimH={32}
          >
            {({ p }) => (
              <Link
                href={isAuthenticated ? "/dashboard" : "/"}
                className="flex items-center gap-2.5 rounded-full pl-0.5 pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#08090B] text-xs font-black text-[#CDF22B] shadow-sm">
                  <TypedBuildText
                    text="WW"
                    progress={p}
                    start={0.18}
                    end={0.55}
                    showCaret={false}
                  />
                </span>
                <span className="font-mono text-xs font-bold tracking-wider text-[var(--ww-text)]">
                  <TypedBuildText
                    text="WATTWISE."
                    progress={p}
                    start={0.3}
                    end={0.9}
                  />
                </span>
              </Link>
            )}
          </AgentBuildable>

          <AgentBuildable
            id="nav-links"
            controller={controller}
            isHero
            dimW={280}
            dimH={36}
            className="hidden md:block"
          >
            {() => (
              <PillNav
                ariaLabel="Section navigation"
                items={[
                  { id: "about", label: "About" },
                  { id: "engine", label: "Engine" },
                  { id: "matrix", label: "Matrix" },
                  { id: "access", label: "Access" },
                ]}
                onItemClick={(item) => {
                  if (item.id) {
                    handleSmoothNav(item.id);
                  }
                }}
                theme={theme}
                size="sm"
                surface="none"
                itemStyle="pill"
                hoverEffect="fill"
                indicator="dot"
                highlightColor="#CDF22B"
                highlightTextColor="#08090B"
                collapse="never"
                intro={false}
              />
            )}
          </AgentBuildable>

          <div className="flex items-center gap-2">
            <BuildProgressBadge controller={controller} />
            <AgentBuildable
              id="nav-actions"
              controller={controller}
              isHero
              dimW={168}
              dimH={32}
            >
              {({ p }) => (
                <div className="flex items-center gap-2">
                  <Link
                    href={primaryActionHref}
                    prefetch={true}
                    onClick={(e) =>
                      handlePrimaryCtaClick("nav-cta", primaryActionHref, e)
                    }
                    aria-busy={pendingNavKey === "nav-cta"}
                    className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3 font-mono text-[11px] font-semibold tracking-wide text-[var(--ww-text)] underline decoration-[#CDF22B] decoration-2 underline-offset-4 transition-colors hover:bg-[var(--ww-surface-hover)]"
                  >
                    <span>
                      {pendingNavKey === "nav-cta" ? (
                        "OPENING..."
                      ) : (
                        <TypedBuildText
                          text={isAuthenticated ? "DASHBOARD" : "DISPATCH"}
                          progress={p}
                          start={0.28}
                          end={0.85}
                          showCaret={false}
                        />
                      )}
                    </span>
                    {pendingNavKey === "nav-cta" ? (
                      <Loader2
                        className="h-3 w-3 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    )}
                  </Link>
                  <ThemeToggle />
                </div>
              )}
            </AgentBuildable>
          </div>
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-24 px-4 pb-20 pt-10 sm:px-6 lg:px-8">
        {/* SECTION 1: HERO 3-COLUMN GRID (Shuffled initial choreography across 4 agents) */}
        <section id="about" className="scroll-mt-24 space-y-8">
          <div className="grid items-start gap-8 lg:grid-cols-12">
            {/* Left Column: Fine-grained script, wordmark, badge, pitch, individual CTAs, individual KPIs */}
            <div className="space-y-5 lg:col-span-5">
              <div className="space-y-1.5">
                <AgentBuildable
                  id="hero-script"
                  controller={controller}
                  isHero
                  dimW={214}
                  dimH={42}
                  className="inline-block"
                >
                  {({ p }) => (
                    <p className="font-script text-3xl text-[var(--ww-text)] sm:text-4xl">
                      <TypedBuildText
                        text="Power, decoded."
                        progress={p}
                        start={0.2}
                        end={0.92}
                      />
                    </p>
                  )}
                </AgentBuildable>

                <AgentBuildable
                  id="hero-wordmark"
                  controller={controller}
                  isHero
                  dimW={274}
                  dimH={64}
                  className="block w-fit"
                >
                  {({ p }) => (
                    <div className="inline-block rounded-sm bg-[#08090B] px-4 py-1.5 shadow-md">
                      <h1 className="text-4xl font-black uppercase tracking-tight text-[#CDF22B] sm:text-5xl">
                        <TypedBuildText
                          text="WATTWISE."
                          progress={p}
                          start={0.25}
                          end={0.9}
                        />
                      </h1>
                    </div>
                  )}
                </AgentBuildable>
              </div>

              <AgentBuildable
                id="hero-pill"
                controller={controller}
                isHero
                dimW={364}
                dimH={35}
                className="inline-block"
              >
                {({ p }) => (
                  <div className="inline-flex items-center gap-2 rounded border border-[var(--border)] bg-[var(--ww-surface)] px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest text-[var(--ww-text-muted)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#CDF22B] ring-1 ring-[#08090B]/30" />
                    <span>
                      <TypedBuildText
                        text="ENERGY ARCHITECT & ANOMALY ENGINE"
                        progress={p}
                        start={0.25}
                        end={0.92}
                      />
                    </span>
                  </div>
                )}
              </AgentBuildable>

              <AgentBuildable
                id="hero-pitch"
                controller={controller}
                isHero
                dimW={410}
                dimH={68}
              >
                {({ p }) => (
                  <p className="min-h-[4.25rem] max-w-md text-sm leading-relaxed text-[var(--ww-text-muted)]">
                    <TypedBuildText
                      text={heroPitchText}
                      progress={p}
                      start={0.18}
                      end={0.95}
                    />
                  </p>
                )}
              </AgentBuildable>

              <div className="flex flex-wrap items-center gap-3">
                <AgentBuildable
                  id="hero-cta-primary"
                  controller={controller}
                  isHero
                  dimW={184}
                  dimH={42}
                >
                  {({ p }) => (
                    <Link
                      href={primaryActionHref}
                      prefetch={true}
                      onClick={(e) =>
                        handlePrimaryCtaClick("hero-cta", primaryActionHref, e)
                      }
                      aria-busy={pendingNavKey === "hero-cta"}
                      className="inline-flex h-10 items-center gap-2 rounded border border-[#08090B]/15 bg-[var(--primary)] px-5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--primary-foreground)] shadow-sm transition-colors hover:bg-[var(--ww-lime-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      <span>
                        {pendingNavKey === "hero-cta" ? (
                          "OPENING..."
                        ) : (
                          <TypedBuildText
                            text={
                              isAuthenticated
                                ? "OPEN WORKSPACE"
                                : "INITIATE ACCESS"
                            }
                            progress={p}
                            start={0.25}
                            end={0.9}
                            showCaret={false}
                          />
                        )}
                      </span>
                      {pendingNavKey === "hero-cta" ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </Link>
                  )}
                </AgentBuildable>

                <AgentBuildable
                  id="hero-cta-secondary"
                  controller={controller}
                  isHero
                  dimW={198}
                  dimH={42}
                >
                  {({ p }) => (
                    <button
                      type="button"
                      onClick={() => handleSmoothNav("engine")}
                      className="inline-flex h-10 items-center rounded border border-[var(--border)] bg-[var(--ww-surface)] px-5 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--ww-text)] transition-colors hover:bg-[var(--ww-surface-hover)]"
                    >
                      <TypedBuildText
                        text="EXPLORE ARCHITECTURE"
                        progress={p}
                        start={0.25}
                        end={0.9}
                        showCaret={false}
                      />
                    </button>
                  )}
                </AgentBuildable>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-[var(--border)] pt-5">
                {[
                  {
                    id: "hero-kpi-1",
                    val: "133+",
                    label: "Verified Checks",
                    accent: true,
                  },
                  {
                    id: "hero-kpi-2",
                    val: "6-Layer",
                    label: "Energy Stack",
                    accent: false,
                  },
                  {
                    id: "hero-kpi-3",
                    val: "100%",
                    label: "RLS Isolated",
                    accent: false,
                  },
                ].map((kpi) => (
                  <AgentBuildable
                    key={kpi.id}
                    id={kpi.id}
                    controller={controller}
                    isHero
                    dimW={118}
                    dimH={54}
                  >
                    {({ p }) => (
                      <div>
                        <p
                          className={cn(
                            "text-xl font-bold tabular-nums",
                            kpi.accent
                              ? "text-[var(--ww-accent)]"
                              : "text-[var(--ww-text)]",
                          )}
                        >
                          <TypedBuildText
                            text={kpi.val}
                            progress={p}
                            start={0.25}
                            end={0.72}
                            showCaret={false}
                          />
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--ww-text-muted)]">
                          <TypedBuildText
                            text={kpi.label}
                            progress={p}
                            start={0.4}
                            end={0.92}
                            showCaret={false}
                          />
                        </p>
                      </div>
                    )}
                  </AgentBuildable>
                ))}
              </div>
            </div>

            {/* Center Column: Collectible 3D Holographic Telemetry Card with Computed Diffraction Foil */}
            <div className="lg:col-span-3">
              <div className="mx-auto max-w-[320px] pb-4 pr-3">
                <AgentBuildable
                  id="hero-artwork-frame"
                  controller={controller}
                  isHero
                  dimW={300}
                  dimH={420}
                >
                  {({ p, isComplete }) => {
                    const ringOuter = easeOutCubic(
                      clamp01((p - 0.18) / 0.42),
                    );
                    const ringMid = easeOutCubic(clamp01((p - 0.3) / 0.42));
                    const ringInner = easeOutCubic(
                      clamp01((p - 0.42) / 0.38),
                    );
                    const boltStroke = easeOutCubic(
                      clamp01((p - 0.5) / 0.34),
                    );
                    const boltFill = easeOutCubic(clamp01((p - 0.72) / 0.22));

                    return (
                      <HolographicTelemetryCard
                        ringOuter={ringOuter}
                        ringMid={ringMid}
                        ringInner={ringInner}
                        boltStroke={boltStroke}
                        boltFill={boltFill}
                        isComplete={isComplete}
                        reducedMotion={reducedMotion}
                        headerLeft={
                          <TypedBuildText
                            text="GRID TELEMETRY"
                            progress={p}
                            start={0.22}
                            end={0.62}
                            showCaret={false}
                          />
                        }
                        headerRight={
                          <TypedBuildText
                            text="24/7"
                            progress={p}
                            start={0.38}
                            end={0.7}
                            showCaret={false}
                          />
                        }
                        dailyLabel={
                          <TypedBuildText
                            text="DAILY AVG"
                            progress={p}
                            start={0.5}
                            end={0.78}
                            showCaret={false}
                          />
                        }
                        dailyValue={
                          <TypedBuildText
                            text="13.7 kWh"
                            progress={p}
                            start={0.6}
                            end={0.94}
                            showCaret={false}
                          />
                        }
                        anomalyLabel={
                          <TypedBuildText
                            text="ANOMALIES"
                            progress={p}
                            start={0.52}
                            end={0.8}
                            showCaret={false}
                          />
                        }
                        anomalyValue={
                          <TypedBuildText
                            text="0 OPEN"
                            progress={p}
                            start={0.64}
                            end={0.95}
                            showCaret={false}
                          />
                        }
                      />
                    );
                  }}
                </AgentBuildable>

                <AgentBuildable
                  id="hero-artwork-footer"
                  controller={controller}
                  isHero
                  dimW={214}
                  dimH={28}
                  className="relative z-10 -mt-3 ml-2 inline-block"
                >
                  {({ p }) => (
                    <div className="inline-flex items-center gap-1.5 border border-[#CDF22B]/50 bg-[#08090B] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#FAF8F3]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#CDF22B]" />
                      <span>
                        <TypedBuildText
                          text="VERIFIED TELEMETRY ACTIVE"
                          progress={p}
                          start={0.25}
                          end={0.9}
                        />
                      </span>
                    </div>
                  )}
                </AgentBuildable>
              </div>
            </div>

            {/* Right Column: 3 Individual Blueprint Cards + Tech Stack Chips */}
            <div className="space-y-3 lg:col-span-4">
              {[
                {
                  id: "hero-card-1",
                  num: "01.",
                  badge: "INGESTION",
                  title: "Verified Bill Ledger",
                  desc: "Hybrid PDF/image extraction and manual billing entry gated by human review.",
                  layerId: "L1",
                },
                {
                  id: "hero-card-2",
                  num: "02.",
                  badge: "ANALYTICS",
                  title: "Normalized Baseline",
                  desc: "Deterministic daily kWh trends and explicit multi-currency cost summaries.",
                  layerId: "L3",
                },
                {
                  id: "hero-card-3",
                  num: "03.",
                  badge: "FORECAST",
                  title: "Sub-Second Tariff Sim",
                  desc: "Progressive slab estimation and multi-day projection confidence bands.",
                  layerId: "L5",
                },
              ].map((item) => (
                <AgentBuildable
                  key={item.id}
                  id={item.id}
                  controller={controller}
                  isHero
                  dimW={380}
                  dimH={106}
                >
                  {({ p }) => (
                    <button
                      type="button"
                      onPointerMove={handleBlockPointerMove}
                      onClick={() => {
                        setActiveLayerId(item.layerId);
                        handleSmoothNav("engine");
                      }}
                      className="ww-interactive-block group w-full rounded-lg border border-[var(--border)] bg-[var(--ww-surface)] p-4 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[var(--ww-text-muted)] transition-colors group-hover:text-[var(--ww-accent)]">
                          <TypedBuildText
                            text={item.num}
                            progress={p}
                            start={0.2}
                            end={0.45}
                            showCaret={false}
                          />
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[var(--ww-accent)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
                            Inspect →
                          </span>
                          <span className="rounded border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--ww-text-muted)] transition-colors group-hover:border-[#CDF22B]/60 group-hover:text-[var(--ww-text)]">
                            <TypedBuildText
                              text={item.badge}
                              progress={p}
                              start={0.26}
                              end={0.62}
                              showCaret={false}
                            />
                          </span>
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-sm font-semibold text-[var(--ww-text)]">
                        <TypedBuildText
                          text={item.title}
                          progress={p}
                          start={0.34}
                          end={0.72}
                        />
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--ww-text-muted)]">
                        <TypedBuildText
                          text={item.desc}
                          progress={p}
                          start={0.48}
                          end={0.96}
                        />
                      </p>
                    </button>
                  )}
                </AgentBuildable>
              ))}

              <AgentBuildable
                id="hero-stack"
                controller={controller}
                isHero
                dimW={380}
                dimH={62}
              >
                {({ p }) => {
                  const techs = [
                    "Next.js",
                    "TypeScript",
                    "Clerk Auth",
                    "Supabase RLS",
                    "Groq Vision",
                    "Recharts",
                    "unpdf",
                  ];
                  return (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {techs.map((tech, idx) => {
                        const chipStart = 0.18 + idx * 0.09;
                        const chipP = easeOutCubic(
                          clamp01((p - chipStart) / 0.25),
                        );
                        return (
                          <span
                            key={tech}
                            style={
                              p >= 1
                                ? undefined
                                : {
                                    opacity: chipP,
                                    transform: `scale(${lerp(0.84, 1, chipP).toFixed(3)})`,
                                  }
                            }
                            className="ww-interactive-block rounded border border-[var(--border)] bg-[var(--ww-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]"
                          >
                            {tech}
                          </span>
                        );
                      })}
                    </div>
                  );
                }}
              </AgentBuildable>
            </div>
          </div>

          <AgentBuildable
            id="hero-index-bar"
            controller={controller}
            isHero
            dimW={1024}
            dimH={30}
          >
            {({ p }) => (
              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 font-mono text-[11px] uppercase tracking-widest text-[var(--ww-text-muted)]">
                <span>
                  <TypedBuildText
                    text="// 01.00 SEC_OVERVIEW"
                    progress={p}
                    start={0.22}
                    end={0.78}
                    showCaret={false}
                  />
                </span>
                <span>
                  <TypedBuildText
                    text="INDEX [01 / 05]"
                    progress={p}
                    start={0.4}
                    end={0.92}
                    showCaret={false}
                  />
                </span>
              </div>
            )}
          </AgentBuildable>
        </section>

        {/* SECTION 2: PHILOSOPHY (8 individually spread & typed sub-elements) */}
        <section className="space-y-4">
          <div className="space-y-1">
            <AgentBuildable
              id="phil-eyebrow"
              controller={controller}
              dimW={164}
              dimH={22}
              className="inline-block"
            >
              {({ p }) => (
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--ww-accent)]">
                  <TypedBuildText
                    text="SYSTEM PHILOSOPHY"
                    progress={p}
                    start={0.22}
                    end={0.86}
                  />
                </p>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="phil-title"
              controller={controller}
              dimW={340}
              dimH={40}
            >
              {({ p }) => (
                <h2 className="text-3xl font-bold tracking-tight text-[var(--ww-text)]">
                  <TypedBuildText
                    text="Built for Clarity & Truth"
                    progress={p}
                    start={0.22}
                    end={0.92}
                  />
                </h2>
              )}
            </AgentBuildable>
          </div>

          <div className="grid gap-8 rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 shadow-sm sm:p-8 lg:grid-cols-12">
            <div className="space-y-4 text-sm leading-relaxed text-[var(--ww-text-muted)] lg:col-span-7">
              <AgentBuildable
                id="phil-para-1"
                controller={controller}
                dimW={560}
                dimH={74}
              >
                {({ p }) => (
                  <p>
                    <TypedBuildText
                      text="WattWise approaches electricity billing like mission-critical telemetry. Utility tariffs, meter periods, and anomaly thresholds are computed strictly by deterministic TypeScript engines over verified human-confirmed bills."
                      progress={p}
                      start={0.18}
                      end={0.94}
                    />
                  </p>
                )}
              </AgentBuildable>

              <AgentBuildable
                id="phil-para-2"
                controller={controller}
                dimW={560}
                dimH={56}
              >
                {({ p }) => (
                  <p>
                    <TypedBuildText
                      text="Every chart, forecast bound, and anomaly alert preserves explicit currencies (no mixed-currency conversion guesses) and traceable row-level ownership in Supabase PostgreSQL."
                      progress={p}
                      start={0.2}
                      end={0.94}
                    />
                  </p>
                )}
              </AgentBuildable>

              <AgentBuildable
                id="phil-quote"
                controller={controller}
                dimW={540}
                dimH={58}
              >
                {({ p }) => (
                  <blockquote className="border-l-2 border-[#08090B] bg-[var(--ww-lime)]/20 py-2 pl-4 pr-3 text-sm italic text-[var(--ww-text)]">
                    <TypedBuildText
                      text="“AI assists extraction and conversation — never guesses a single kilowatt-hour or tampers with financial totals.”"
                      progress={p}
                      start={0.22}
                      end={0.95}
                    />
                  </blockquote>
                )}
              </AgentBuildable>
            </div>

            <div className="space-y-4 lg:col-span-5">
              {[
                {
                  id: "phil-ax-1",
                  idx: "01",
                  title: "Verified-Only Analytics",
                  desc: "Needs-review bills remain isolated until you confirm provider dates, units, and totals.",
                },
                {
                  id: "phil-ax-2",
                  idx: "02",
                  title: "Deterministic Explanations",
                  desc: "Anomalies surface exact baseline windows, percentage deltas, and source period evidence.",
                },
                {
                  id: "phil-ax-3",
                  idx: "03",
                  title: "Zero Server Key Exposure",
                  desc: "Groq credentials and service keys remain strictly server-side behind per-user RLS.",
                },
              ].map((axiom) => (
                <AgentBuildable
                  key={axiom.id}
                  id={axiom.id}
                  controller={controller}
                  dimW={380}
                  dimH={54}
                >
                  {({ p }) => (
                    <div
                      onPointerMove={handleBlockPointerMove}
                      className="ww-interactive-block group flex items-start gap-3 rounded-lg border border-transparent p-2.5 hover:bg-[var(--ww-surface-elevated)]/60"
                    >
                      <span className="mt-0.5 font-mono text-xs font-bold text-[var(--ww-accent)]">
                        {axiom.idx}
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--ww-text)]">
                          <TypedBuildText
                            text={axiom.title}
                            progress={p}
                            start={0.24}
                            end={0.72}
                          />
                        </h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--ww-text-muted)]">
                          <TypedBuildText
                            text={axiom.desc}
                            progress={p}
                            start={0.38}
                            end={0.95}
                            showCaret={false}
                          />
                        </p>
                      </div>
                    </div>
                  )}
                </AgentBuildable>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: INTERACTIVE 6-LAYER ENGINE INSPECTOR (8 granular parts) */}
        <section id="engine" className="scroll-mt-24 space-y-5">
          <div className="space-y-4">
            <AgentBuildable
              id="eng-pill"
              controller={controller}
              dimW={154}
              dimH={28}
              className="inline-block"
            >
              {({ p }) => (
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--primary)] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--primary-foreground)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#08090B]" />
                  <span>
                    <TypedBuildText
                      text="CORE ECOSYSTEM"
                      progress={p}
                      start={0.25}
                      end={0.88}
                      showCaret={false}
                    />
                  </span>
                </div>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="eng-title"
              controller={controller}
              dimW={620}
              dimH={76}
            >
              {({ p }) => (
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold tracking-tight text-[var(--ww-text)]">
                    <TypedBuildText
                      text="WattWise — 6-Layer Energy Intelligence Stack"
                      progress={p}
                      start={0.2}
                      end={0.78}
                    />
                  </h2>
                  <p className="max-w-3xl text-sm text-[var(--ww-text-muted)]">
                    <TypedBuildText
                      text="From local PDF text parsing to grounded voice conversation, every layer is independently tested, typed, and inspectable."
                      progress={p}
                      start={0.38}
                      end={0.96}
                      showCaret={false}
                    />
                  </p>
                </div>
              )}
            </AgentBuildable>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { id: "eng-stat-1", metric: "6", label: "Engine Layers" },
              { id: "eng-stat-2", metric: "48", label: "Verified Test Suites" },
              { id: "eng-stat-3", metric: "30d / 90d", label: "Forecast Horizons" },
              { id: "eng-stat-4", metric: "Multi-LLM", label: "Text + Vision Routing" },
            ].map((stat, idx) => (
              <AgentBuildable
                key={stat.id}
                id={stat.id}
                controller={controller}
                dimW={236}
                dimH={94}
              >
                {({ p }) => (
                  <div
                    onPointerMove={handleBlockPointerMove}
                    className="ww-interactive-block rounded-lg border border-[var(--border)] bg-[var(--ww-surface)] p-5 text-center shadow-sm"
                  >
                    <p
                      className={cn(
                        "text-2xl font-bold tabular-nums",
                        idx < 3
                          ? "text-[var(--ww-accent)]"
                          : "text-[var(--ww-text)]",
                      )}
                    >
                      <TypedBuildText
                        text={stat.metric}
                        progress={p}
                        start={0.26}
                        end={0.72}
                        showCaret={false}
                      />
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--ww-text-muted)]">
                      <TypedBuildText
                        text={stat.label}
                        progress={p}
                        start={0.4}
                        end={0.94}
                        showCaret={false}
                      />
                    </p>
                  </div>
                )}
              </AgentBuildable>
            ))}
          </div>

          <div className="space-y-3 pt-2">
            <AgentBuildable
              id="eng-stack-bar"
              controller={controller}
              dimW={1024}
              dimH={74}
            >
              {({ p }) => (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--ww-text-muted)]">
                      <TypedBuildText
                        text="6-LAYER ARCHITECTURAL STACK"
                        progress={p}
                        start={0.22}
                        end={0.75}
                        showCaret={false}
                      />
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ww-text-muted)]">
                      Click a layer to inspect implementation
                    </span>
                  </div>

                  <div
                    className="flex flex-wrap gap-2"
                    role="tablist"
                    aria-label="Architecture layers"
                  >
                    {ENGINE_LAYERS.map((layer, idx) => {
                      const active = layer.id === selectedLayer.id;
                      return (
                        <button
                          key={layer.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveLayerId(layer.id)}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowRight") {
                              e.preventDefault();
                              const next =
                                ENGINE_LAYERS[(idx + 1) % ENGINE_LAYERS.length];
                              setActiveLayerId(next.id);
                            } else if (e.key === "ArrowLeft") {
                              e.preventDefault();
                              const prev =
                                ENGINE_LAYERS[
                                  (idx - 1 + ENGINE_LAYERS.length) %
                                    ENGINE_LAYERS.length
                                ];
                              setActiveLayerId(prev.id);
                            }
                          }}
                          className={cn(
                            "rounded-md border px-3 py-1.5 font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                            active
                              ? "border-[#08090B]/20 bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                              : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                          )}
                        >
                          {layer.tab}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="eng-panel"
              controller={controller}
              dimW={1024}
              dimH={154}
            >
              {({ p }) => (
                <div
                  role="tabpanel"
                  onPointerMove={handleBlockPointerMove}
                  className="ww-interactive-block rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-6 shadow-sm"
                >
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--ww-accent)]">
                    <TypedBuildText
                      text={selectedLayer.code}
                      progress={p}
                      start={0.18}
                      end={0.62}
                      showCaret={false}
                    />
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-[var(--ww-text)]">
                    <TypedBuildText
                      text={selectedLayer.title}
                      progress={p}
                      start={0.28}
                      end={0.78}
                    />
                  </h3>
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ww-text-muted)]">
                    <TypedBuildText
                      text={selectedLayer.description}
                      progress={p}
                      start={0.4}
                      end={0.95}
                      showCaret={false}
                    />
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-block rounded border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2.5 py-1 font-mono text-[11px] text-[var(--ww-text-muted)]">
                      {selectedLayer.tag}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const curIdx = ENGINE_LAYERS.findIndex(
                          (l) => l.id === selectedLayer.id,
                        );
                        const next =
                          ENGINE_LAYERS[(curIdx + 1) % ENGINE_LAYERS.length];
                        setActiveLayerId(next.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2.5 py-1 font-mono text-[11px] text-[var(--ww-text-muted)] transition-colors hover:border-[#CDF22B]/60 hover:text-[var(--ww-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      <span>Next layer</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-5 overflow-hidden rounded-lg border border-[var(--border)] bg-[#08090B]">
                    <LazyImage
                      src="/telemetry-pipeline.svg"
                      alt="WattWise 6-layer deterministic telemetry pipeline diagram"
                      width={920}
                      height={140}
                      className="h-auto w-full object-cover"
                    />
                  </div>
                </div>
              )}
            </AgentBuildable>
          </div>
        </section>

        {/* SECTION 4: CAPABILITY MATRIX GRID (Header, filters & all 6 cards built individually) */}
        <section id="matrix" className="scroll-mt-24 space-y-5">
          <div className="space-y-2">
            <AgentBuildable
              id="mat-eyebrow"
              controller={controller}
              dimW={168}
              dimH={22}
              className="inline-block"
            >
              {({ p }) => (
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--ww-accent)]">
                  <TypedBuildText
                    text="TECHNICAL MATRIX"
                    progress={p}
                    start={0.22}
                    end={0.86}
                  />
                </p>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="mat-title"
              controller={controller}
              dimW={540}
              dimH={68}
            >
              {({ p }) => (
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold tracking-tight text-[var(--ww-text)]">
                    <TypedBuildText
                      text="Specialized Capabilities & Modules"
                      progress={p}
                      start={0.2}
                      end={0.78}
                    />
                  </h2>
                  <p className="max-w-2xl text-sm text-[var(--ww-text-muted)]">
                    <TypedBuildText
                      text="Every module maps directly to live routes inside your WattWise workspace."
                      progress={p}
                      start={0.38}
                      end={0.95}
                      showCaret={false}
                    />
                  </p>
                </div>
              )}
            </AgentBuildable>
          </div>

          <AgentBuildable
            id="mat-filters"
            controller={controller}
            dimW={420}
            dimH={38}
            className="inline-block"
          >
            <div className="flex flex-wrap gap-2">
              {(["All", "Core Analytics", "AI & Automation"] as const).map(
                (filterName) => {
                  const active = matrixFilter === filterName;
                  const label =
                    filterName === "All"
                      ? `All Modules (${MATRIX_MODULES.length})`
                      : filterName;
                  return (
                    <button
                      key={filterName}
                      type="button"
                      onClick={() => setMatrixFilter(filterName)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                        active
                          ? "border-[#08090B]/20 bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]"
                          : "border-[var(--border)] bg-[var(--ww-surface)] text-[var(--ww-text-muted)] hover:bg-[var(--ww-surface-hover)] hover:text-[var(--ww-text)]",
                      )}
                    >
                      {label}
                    </button>
                  );
                },
              )}
            </div>
          </AgentBuildable>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMatrix.map((mod) => {
              const href = isAuthenticated ? mod.hrefAuth : mod.hrefGuest;
              return (
                <AgentBuildable
                  key={mod.id}
                  id={`mat-${mod.id}`}
                  controller={controller}
                  dimW={326}
                  dimH={188}
                >
                  {({ p }) => (
                    <Link
                      href={href}
                      onPointerMove={handleBlockPointerMove}
                      className="ww-interactive-block group flex h-full flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--ww-surface)] p-5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="rounded border border-[var(--border)] bg-[var(--ww-lime)]/30 px-2 py-0.5 text-[10px] font-semibold text-[var(--ww-text)]">
                            <TypedBuildText
                              text={mod.badge}
                              progress={p}
                              start={0.22}
                              end={0.58}
                              showCaret={false}
                            />
                          </span>
                          <span className="flex items-center gap-1 text-[var(--ww-text-muted)]">
                            <span>{mod.id}</span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                        <h3 className="mt-3 text-base font-semibold text-[var(--ww-text)]">
                          <TypedBuildText
                            text={mod.title}
                            progress={p}
                            start={0.3}
                            end={0.72}
                          />
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ww-text-muted)]">
                          <TypedBuildText
                            text={mod.description}
                            progress={p}
                            start={0.44}
                            end={0.95}
                            showCaret={false}
                          />
                        </p>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {mod.tags.map((tag, tagIdx) => {
                          const tagP = easeOutCubic(
                            clamp01((p - (0.58 + tagIdx * 0.1)) / 0.25),
                          );
                          return (
                            <span
                              key={tag}
                              style={
                                p >= 1
                                  ? undefined
                                  : {
                                      opacity: tagP,
                                      transform: `scale(${lerp(0.86, 1, tagP).toFixed(3)})`,
                                    }
                              }
                              className="rounded border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--ww-text-muted)]"
                            >
                              {tag}
                            </span>
                          );
                        })}
                      </div>
                    </Link>
                  )}
                </AgentBuildable>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: DIRECT ACCESS CTA CARD (5 individually built blocks) */}
        <section id="access" className="scroll-mt-24">
          <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--border)] bg-[var(--ww-surface)] px-6 py-12 text-center shadow-sm sm:px-10">
            <AgentBuildable
              id="acc-eyebrow"
              controller={controller}
              dimW={140}
              dimH={22}
              className="mx-auto inline-block"
            >
              {({ p }) => (
                <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--ww-accent)]">
                  <TypedBuildText
                    text="DIRECT ACCESS"
                    progress={p}
                    start={0.22}
                    end={0.86}
                  />
                </p>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="acc-headline"
              controller={controller}
              dimW={480}
              dimH={94}
              className="mt-3"
            >
              {({ p }) => (
                <div>
                  <h2 className="text-3xl font-bold tracking-tight text-[var(--ww-text)] sm:text-4xl">
                    <TypedBuildText
                      text="Let's Decode Every Kilowatt."
                      progress={p}
                      start={0.2}
                      end={0.78}
                    />
                  </h2>
                  <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--ww-text-muted)]">
                    <TypedBuildText
                      text={
                        userEmail
                          ? `Signed in as ${userEmail}. Jump straight into your verified bills, analytics, and forecast workspace.`
                          : "Sign in with Google or email OTP to analyze utility bills, flag anomalies, and forecast monthly costs."
                      }
                      progress={p}
                      start={0.36}
                      end={0.95}
                      showCaret={false}
                    />
                  </p>
                </div>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="acc-cta"
              controller={controller}
              dimW={440}
              dimH={52}
              className="mx-auto mt-7 inline-block"
            >
              {({ p }) => (
                <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--ww-bg)] p-2">
                  <span className="px-3 font-mono text-xs text-[var(--ww-text)]">
                    <TypedBuildText
                      text="wattwise.app"
                      progress={p}
                      start={0.25}
                      end={0.68}
                      showCaret={false}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyEndpoint()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--ww-surface)] px-3 text-xs font-medium text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]"
                  >
                    {copiedUrl ? (
                      <Check
                        className="h-3.5 w-3.5 text-[#16A34A]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedUrl ? "Copied URL" : "Copy Live URL"}</span>
                  </button>
                  <Link
                    href={primaryActionHref}
                    prefetch={true}
                    onClick={(e) =>
                      handlePrimaryCtaClick("acc-cta", primaryActionHref, e)
                    }
                    aria-busy={pendingNavKey === "acc-cta"}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--primary-foreground)] transition-colors hover:bg-[var(--ww-lime-hover)]"
                  >
                    <span>
                      {pendingNavKey === "acc-cta"
                        ? "Opening..."
                        : isAuthenticated
                          ? "Open Dashboard"
                          : "Sign in to Workspace"}
                    </span>
                    {pendingNavKey === "acc-cta" ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </Link>
                </div>
              )}
            </AgentBuildable>

            <AgentBuildable
              id="acc-links"
              controller={controller}
              dimW={390}
              dimH={38}
              className="mx-auto mt-5 block w-fit"
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {[
                  {
                    label: "Bills & OCR",
                    href: isAuthenticated
                      ? "/bills"
                      : "/login?redirectTo=%2Fbills",
                  },
                  {
                    label: "Tariff Estimator",
                    href: isAuthenticated
                      ? "/tariffs"
                      : "/login?redirectTo=%2Ftariffs",
                  },
                  {
                    label: "AI Assistant",
                    href: isAuthenticated
                      ? "/assistant"
                      : "/login?redirectTo=%2Fassistant",
                  },
                ].map((quick) => (
                  <Link
                    key={quick.label}
                    href={quick.href}
                    onPointerMove={handleBlockPointerMove}
                    className="ww-interactive-block rounded-md border border-[var(--border)] bg-[var(--ww-surface-elevated)] px-3 py-1.5 font-mono text-xs text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]"
                  >
                    {quick.label}
                  </Link>
                ))}
              </div>
            </AgentBuildable>

            <AgentBuildable
              id="acc-footer"
              controller={controller}
              dimW={520}
              dimH={44}
              className="mt-8"
            >
              {({ p }) => (
                <p className="border-t border-[var(--border)] pt-6 font-mono text-[11px] text-[var(--ww-text-muted)]">
                  <TypedBuildText
                    text={`© ${new Date().getFullYear()} WattWise. Soft Ivory & Midnight Obsidian telemetry UI. Built from first principles.`}
                    progress={p}
                    start={0.22}
                    end={0.94}
                    showCaret={false}
                  />
                </p>
              )}
            </AgentBuildable>
          </div>
        </section>
      </main>
    </div>
  );
}
