"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  captureViewportTexture,
  type CapturedViewportTexture,
} from "@/components/shared/glass-shatter-capture";
import {
  DEFAULT_SHATTER_CONFIG,
  SHATTER_PRESETS,
  generateSpiderwebFracture,
  resolveShatterConfig,
  type Point2D,
  type ShatterConfig,
  type ShatterPreset,
  type SpiderwebFracture,
} from "@/components/shared/glass-shatter-geometry";
import {
  createGlassShatterRenderer,
  type ShatterRendererHandle,
} from "@/components/shared/glass-shatter-webgl";

/**
 * Set this flag to `false` to disable the glass shatter page transition globally.
 */
export const ENABLE_GLASS_SHATTER_TRANSITION = true;

export {
  DEFAULT_SHATTER_CONFIG,
  SHATTER_PRESETS,
  generateSpiderwebFracture,
  resolveShatterConfig,
  type Point2D,
  type ShatterConfig,
  type ShatterPreset,
  type SpiderwebFracture,
};

export interface ShatterTransitionOptions {
  /** Click/tap viewport origin; defaults to source element center or viewport center */
  origin?: Point2D;
  originX?: number;
  originY?: number;
  /** Activated element fallback when keyboard focus/Enter triggers with (0, 0) */
  sourceEl?: HTMLElement | null;
  /** Custom navigation callback (defaults to Next.js router.push(href) inside provider) */
  navigate?: () => void;
  href?: string;
  /** Multiplier for outward impulse & rotation (e.g. 1 = default) */
  intensity?: number;
  /** Override total transition duration in ms */
  duration?: number;
  /** Select 'cinematic' (~3400ms slow-motion) or 'fast' (~1150ms) preset */
  preset?: ShatterPreset;
  /** Fine-grained fracture & physics configuration overrides */
  config?: Partial<ShatterConfig>;
  /** Called cleanly once the shatter snapshot has been captured */
  onStart?: () => void;
  /** Called when transition completes or cancels */
  onComplete?: () => void;
}

interface GlassShatterContextValue {
  enabled: boolean;
  config: ShatterConfig;
  triggerShatter: (options: ShatterTransitionOptions) => boolean;
}

const GlassShatterContext =
  React.createContext<GlassShatterContextValue | null>(null);

export function useGlassShatter(): GlassShatterContextValue {
  const ctx = React.useContext(GlassShatterContext);
  if (ctx) return ctx;
  return {
    enabled: false,
    config: DEFAULT_SHATTER_CONFIG,
    triggerShatter: () => false,
  };
}

let activeImperativeCancel: (() => void) | null = null;

function resolveOriginPoint(
  options: ShatterTransitionOptions,
  vw: number,
  vh: number,
): Point2D {
  const rawX = options.origin?.x ?? options.originX ?? 0;
  const rawY = options.origin?.y ?? options.originY ?? 0;

  if (rawX > 0 || rawY > 0) {
    return { x: rawX, y: rawY };
  }

  if (options.sourceEl && typeof options.sourceEl.getBoundingClientRect === "function") {
    const rect = options.sourceEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width * 0.5,
        y: rect.top + rect.height * 0.5,
      };
    }
  }

  return { x: vw * 0.5, y: vh * 0.5 };
}

function shouldReduceMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Reusable imperative glass shatter transition helper for custom triggers outside hooks.
 * Captures the visible viewport into a texture, fractures into 3D extruded glass fragments,
 * reveals the destination route underneath, and disposes GPU resources cleanly.
 */
export function shatterTransition(
  options: ShatterTransitionOptions,
  enabled = ENABLE_GLASS_SHATTER_TRANSITION,
): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  const runNav = () => {
    if (options.navigate) {
      options.navigate();
    } else if (options.href) {
      window.location.assign(options.href);
    }
  };

  if (!enabled || shouldReduceMotion()) {
    options.onStart?.();
    runNav();
    options.onComplete?.();
    return false;
  }

  if (activeImperativeCancel) {
    return false;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const origin = resolveOriginPoint(options, vw, vh);

  const cfgOverrides: Partial<ShatterConfig> = {
    ...options.config,
    ...(options.preset ? { preset: options.preset } : {}),
    ...(options.duration !== undefined
      ? { duration: options.duration, totalDuration: options.duration }
      : {}),
    ...(options.intensity !== undefined
      ? {
          shatterStrength:
            DEFAULT_SHATTER_CONFIG.shatterStrength * options.intensity,
          rotationStrength:
            DEFAULT_SHATTER_CONFIG.rotationStrength * options.intensity,
        }
      : {}),
  };

  const resolvedConfig = resolveShatterConfig(cfgOverrides, vw);
  const captured = captureViewportTexture(vw, vh);
  const fracture = generateSpiderwebFracture(
    vw,
    vh,
    origin.x,
    origin.y,
    resolvedConfig,
  );

  const host = document.createElement("div");
  host.dataset.testid = "glass-shatter-overlay";
  host.dataset.fragmentCount = String(fracture.fragments.length);
  host.dataset.centralSplinterCount = String(fracture.centralSplinterCount);
  host.setAttribute("aria-hidden", "true");
  host.className =
    "pointer-events-none fixed inset-0 z-[9999] overflow-hidden select-none";

  const webglCanvas = document.createElement("canvas");
  webglCanvas.dataset.testid = "glass-webgl-canvas";
  webglCanvas.className =
    "pointer-events-none fixed inset-0 h-full w-full";
  webglCanvas.style.width = `${vw}px`;
  webglCanvas.style.height = `${vh}px`;

  const crackCanvas = document.createElement("canvas");
  crackCanvas.dataset.testid = "glass-crack-canvas";
  crackCanvas.className =
    "pointer-events-none fixed inset-0 h-full w-full";
  crackCanvas.style.width = `${vw}px`;
  crackCanvas.style.height = `${vh}px`;

  host.appendChild(webglCanvas);
  host.appendChild(crackCanvas);
  document.body.appendChild(host);

  const renderer = createGlassShatterRenderer(
    webglCanvas,
    crackCanvas,
    captured,
    fracture,
    resolvedConfig,
  );
  host.dataset.rendererMode = renderer.mode;
  renderer.renderFrame(0);

  options.onStart?.();

  let rafId = 0;
  let lastNow: number | null = null;
  let elapsedMs = 0;
  let navigated = false;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    activeImperativeCancel = null;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
    }
    window.removeEventListener("popstate", cleanup);
    window.removeEventListener("resize", cleanup);
    window.removeEventListener("orientationchange", cleanup);
    if (!navigated) {
      navigated = true;
      runNav();
    }
    renderer.dispose();
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
    options.onComplete?.();
  };

  activeImperativeCancel = cleanup;
  window.addEventListener("popstate", cleanup);
  window.addEventListener("resize", cleanup);
  window.addEventListener("orientationchange", cleanup);

  const tick = (now: number) => {
    if (cleanedUp) return;
    if (lastNow === null) {
      lastNow = now;
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const rawDt = Math.max(0, now - lastNow);
    lastNow = now;
    // Clamp frame delta during initial transition spike so impact & slow-mo breakup never skip
    const dt = Math.min(rawDt, 45);
    elapsedMs += dt;

    if (!navigated && elapsedMs >= 36) {
      navigated = true;
      React.startTransition(() => {
        runNav();
      });
    }

    const anyVisible = renderer.renderFrame(elapsedMs);
    if (elapsedMs < resolvedConfig.totalDuration && anyVisible) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = window.requestAnimationFrame(tick);
  return true;
}

interface ActiveShatterSession {
  id: number;
  captured: CapturedViewportTexture;
  fracture: SpiderwebFracture;
  config: ShatterConfig;
  navigate: () => void;
}

function GlassShatterOverlay({
  session,
  onDone,
}: {
  session: ActiveShatterSession;
  onDone: (id: number) => void;
}) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const webglCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const crackCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useLayoutEffect(() => {
    const webglCanvas = webglCanvasRef.current;
    const crackCanvas = crackCanvasRef.current;
    if (!webglCanvas || !crackCanvas) {
      onDone(session.id);
      return;
    }

    const renderer: ShatterRendererHandle = createGlassShatterRenderer(
      webglCanvas,
      crackCanvas,
      session.captured,
      session.fracture,
      session.config,
    );

    if (hostRef.current) {
      hostRef.current.dataset.rendererMode = renderer.mode;
    }

    // Paint intact frame 0 synchronously so cover is 100% seamless before routing
    renderer.renderFrame(0);

    let rafId = 0;
    let lastNow: number | null = null;
    let elapsedMs = 0;
    let navigated = false;
    let disposed = false;

    const finish = () => {
      if (disposed) return;
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (!navigated) {
        navigated = true;
        session.navigate();
      }
      renderer.dispose();
      onDone(session.id);
    };

    const tick = (now: number) => {
      if (disposed) return;
      if (lastNow === null) {
        lastNow = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const rawDt = Math.max(0, now - lastNow);
      lastNow = now;
      // Preserve initial crack expansion & center slow-mo breakup across router mount work
      const dt = Math.min(rawDt, 45);
      elapsedMs += dt;

      if (!navigated && elapsedMs >= 36) {
        navigated = true;
        React.startTransition(() => {
          session.navigate();
        });
      }

      const anyVisible = renderer.renderFrame(elapsedMs);
      if (elapsedMs < session.config.totalDuration && anyVisible) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (!disposed) {
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        renderer.dispose();
      }
    };
  }, [session, onDone]);

  const { width: vw, height: vh } = session.fracture.viewport;

  return (
    <div
      ref={hostRef}
      data-testid="glass-shatter-overlay"
      data-fragment-count={session.fracture.fragments.length}
      data-central-splinter-count={session.fracture.centralSplinterCount}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden select-none"
    >
      <canvas
        ref={webglCanvasRef}
        data-testid="glass-webgl-canvas"
        className="pointer-events-none fixed inset-0 h-full w-full"
        style={{ width: `${vw}px`, height: `${vh}px` }}
      />
      <canvas
        ref={crackCanvasRef}
        data-testid="glass-crack-canvas"
        className="pointer-events-none fixed inset-0 h-full w-full"
        style={{ width: `${vw}px`, height: `${vh}px` }}
      />
    </div>
  );
}

export function GlassShatterProvider({
  children,
  enabled = ENABLE_GLASS_SHATTER_TRANSITION,
  config: providerConfig,
}: {
  children: React.ReactNode;
  enabled?: boolean;
  config?: Partial<ShatterConfig>;
}) {
  const router = useRouter();
  const [activeSession, setActiveSession] =
    React.useState<ActiveShatterSession | null>(null);
  const sessionIdRef = React.useRef(1);
  const isShatteringRef = React.useRef(false);

  const dismiss = React.useCallback(() => {
    isShatteringRef.current = false;
    setActiveSession(null);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("popstate", dismiss);
    window.addEventListener("resize", dismiss);
    window.addEventListener("orientationchange", dismiss);
    return () => {
      window.removeEventListener("popstate", dismiss);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("orientationchange", dismiss);
    };
  }, [dismiss]);

  const handleDone = React.useCallback((id: number) => {
    setActiveSession((prev) => {
      if (prev?.id === id) {
        isShatteringRef.current = false;
        return null;
      }
      return prev;
    });
  }, []);

  const triggerShatter = React.useCallback(
    (options: ShatterTransitionOptions) => {
      if (!enabled || typeof window === "undefined") {
        return false;
      }

      if (shouldReduceMotion() || isShatteringRef.current) {
        return false;
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const origin = resolveOriginPoint(options, vw, vh);

      const mergedOverrides: Partial<ShatterConfig> = {
        ...providerConfig,
        ...options.config,
        ...(options.preset ? { preset: options.preset } : {}),
        ...(options.duration !== undefined
          ? { duration: options.duration, totalDuration: options.duration }
          : {}),
        ...(options.intensity !== undefined
          ? {
              shatterStrength:
                DEFAULT_SHATTER_CONFIG.shatterStrength * options.intensity,
              rotationStrength:
                DEFAULT_SHATTER_CONFIG.rotationStrength * options.intensity,
            }
          : {}),
      };

      const resolvedConfig = resolveShatterConfig(mergedOverrides, vw);
      const captured = captureViewportTexture(vw, vh);
      const fracture = generateSpiderwebFracture(
        vw,
        vh,
        origin.x,
        origin.y,
        resolvedConfig,
      );

      const id = ++sessionIdRef.current;
      isShatteringRef.current = true;
      options.onStart?.();

      setActiveSession({
        id,
        captured,
        fracture,
        config: resolvedConfig,
        navigate: () => {
          if (options.navigate) {
            options.navigate();
          } else if (options.href) {
            router.push(options.href);
          }
        },
      });

      return true;
    },
    [enabled, providerConfig, router],
  );

  const resolvedContextConfig = React.useMemo(
    () => resolveShatterConfig(providerConfig),
    [providerConfig],
  );

  const contextValue = React.useMemo(
    () => ({
      enabled,
      config: resolvedContextConfig,
      triggerShatter,
    }),
    [enabled, resolvedContextConfig, triggerShatter],
  );

  return (
    <GlassShatterContext.Provider value={contextValue}>
      {children}
      {activeSession && typeof document !== "undefined"
        ? createPortal(
            <GlassShatterOverlay
              key={activeSession.id}
              session={activeSession}
              onDone={handleDone}
            />,
            document.body,
          )
        : null}
    </GlassShatterContext.Provider>
  );
}
