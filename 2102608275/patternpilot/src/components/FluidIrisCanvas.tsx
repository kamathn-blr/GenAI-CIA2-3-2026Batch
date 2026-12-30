import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';

interface FluidIrisCanvasProps {
  variant?: 'hero' | 'showcase' | 'closing';
  className?: string;
}

interface BlobNode {
  baseX: number;
  baseY: number;
  radius: number;
  color: [number, number, number];
  alpha: number;
  speedX: number;
  speedY: number;
  ampX: number;
  ampY: number;
  phase: number;
}

const VARIANT_BLOBS_DARK: Record<NonNullable<FluidIrisCanvasProps['variant']>, BlobNode[]> = {
  hero: [
    // Deep luminous white-lavender core rising from bottom horizon
    { baseX: 0.5, baseY: 1.06, radius: 0.62, color: [242, 238, 255], alpha: 0.92, speedX: 0.24, speedY: 0.19, ampX: 0.08, ampY: 0.05, phase: 0.0 },
    { baseX: 0.24, baseY: 0.94, radius: 0.52, color: [130, 96, 255], alpha: 0.85, speedX: 0.31, speedY: 0.23, ampX: 0.1, ampY: 0.07, phase: 1.4 },
    { baseX: 0.78, baseY: 0.92, radius: 0.54, color: [152, 122, 255], alpha: 0.82, speedX: 0.27, speedY: 0.21, ampX: 0.09, ampY: 0.06, phase: 2.8 },
    { baseX: 0.42, baseY: 0.8, radius: 0.46, color: [94, 62, 232], alpha: 0.72, speedX: 0.35, speedY: 0.29, ampX: 0.11, ampY: 0.06, phase: 4.1 },
    { baseX: 0.64, baseY: 0.74, radius: 0.42, color: [196, 178, 255], alpha: 0.56, speedX: 0.22, speedY: 0.32, ampX: 0.1, ampY: 0.07, phase: 5.2 },
    { baseX: 0.15, baseY: 0.68, radius: 0.38, color: [68, 42, 178], alpha: 0.58, speedX: 0.19, speedY: 0.25, ampX: 0.08, ampY: 0.05, phase: 3.3 },
    { baseX: 0.88, baseY: 0.66, radius: 0.4, color: [78, 52, 198], alpha: 0.55, speedX: 0.23, speedY: 0.28, ampX: 0.08, ampY: 0.05, phase: 0.9 },
  ],
  showcase: [
    // Inverted fluid iris aurora flowing across top-left edge
    { baseX: 0.16, baseY: -0.06, radius: 0.6, color: [240, 235, 255], alpha: 0.9, speedX: 0.26, speedY: 0.18, ampX: 0.1, ampY: 0.05, phase: 0.5 },
    { baseX: 0.38, baseY: 0.08, radius: 0.54, color: [132, 98, 255], alpha: 0.78, speedX: 0.22, speedY: 0.24, ampX: 0.12, ampY: 0.06, phase: 1.9 },
    { baseX: 0.06, baseY: 0.24, radius: 0.46, color: [186, 166, 255], alpha: 0.66, speedX: 0.3, speedY: 0.22, ampX: 0.08, ampY: 0.07, phase: 3.2 },
    { baseX: 0.62, baseY: 0.0, radius: 0.48, color: [88, 56, 218], alpha: 0.62, speedX: 0.2, speedY: 0.27, ampX: 0.1, ampY: 0.05, phase: 4.6 },
    { baseX: 0.84, baseY: 0.12, radius: 0.44, color: [62, 38, 166], alpha: 0.48, speedX: 0.18, speedY: 0.21, ampX: 0.08, ampY: 0.05, phase: 2.1 },
  ],
  closing: [
    { baseX: 0.5, baseY: 1.12, radius: 0.66, color: [232, 224, 255], alpha: 0.86, speedX: 0.22, speedY: 0.17, ampX: 0.1, ampY: 0.04, phase: 0.2 },
    { baseX: 0.22, baseY: 1.04, radius: 0.52, color: [112, 78, 250], alpha: 0.78, speedX: 0.29, speedY: 0.21, ampX: 0.11, ampY: 0.06, phase: 2.0 },
    { baseX: 0.78, baseY: 1.02, radius: 0.52, color: [148, 118, 255], alpha: 0.76, speedX: 0.25, speedY: 0.23, ampX: 0.1, ampY: 0.05, phase: 3.8 },
    { baseX: 0.52, baseY: 0.9, radius: 0.42, color: [88, 58, 224], alpha: 0.54, speedX: 0.31, speedY: 0.26, ampX: 0.12, ampY: 0.05, phase: 5.1 },
  ],
};

const VARIANT_BLOBS_LIGHT: Record<NonNullable<FluidIrisCanvasProps['variant']>, BlobNode[]> = {
  hero: [
    // Balanced luminous velvet-iris & amethyst aurora rising gracefully across pearl canvas
    { baseX: 0.5, baseY: 1.05, radius: 0.65, color: [104, 68, 255], alpha: 0.52, speedX: 0.26, speedY: 0.2, ampX: 0.09, ampY: 0.055, phase: 0.0 },
    { baseX: 0.21, baseY: 0.95, radius: 0.55, color: [134, 106, 255], alpha: 0.5, speedX: 0.32, speedY: 0.24, ampX: 0.11, ampY: 0.07, phase: 1.4 },
    { baseX: 0.81, baseY: 0.91, radius: 0.55, color: [184, 120, 252], alpha: 0.46, speedX: 0.28, speedY: 0.22, ampX: 0.1, ampY: 0.06, phase: 2.8 },
    { baseX: 0.41, baseY: 0.8, radius: 0.47, color: [158, 128, 255], alpha: 0.4, speedX: 0.36, speedY: 0.29, ampX: 0.11, ampY: 0.06, phase: 4.1 },
    { baseX: 0.67, baseY: 0.71, radius: 0.43, color: [96, 196, 250], alpha: 0.3, speedX: 0.23, speedY: 0.32, ampX: 0.1, ampY: 0.07, phase: 5.2 },
    { baseX: 0.13, baseY: 0.66, radius: 0.4, color: [190, 172, 255], alpha: 0.38, speedX: 0.2, speedY: 0.26, ampX: 0.08, ampY: 0.05, phase: 3.3 },
    { baseX: 0.89, baseY: 0.64, radius: 0.4, color: [164, 82, 246], alpha: 0.32, speedX: 0.24, speedY: 0.28, ampX: 0.08, ampY: 0.05, phase: 0.9 },
  ],
  showcase: [
    { baseX: 0.16, baseY: -0.06, radius: 0.61, color: [114, 82, 255], alpha: 0.46, speedX: 0.26, speedY: 0.19, ampX: 0.1, ampY: 0.05, phase: 0.5 },
    { baseX: 0.38, baseY: 0.08, radius: 0.54, color: [184, 120, 252], alpha: 0.38, speedX: 0.23, speedY: 0.24, ampX: 0.11, ampY: 0.06, phase: 1.9 },
    { baseX: 0.06, baseY: 0.24, radius: 0.46, color: [158, 128, 255], alpha: 0.35, speedX: 0.3, speedY: 0.22, ampX: 0.08, ampY: 0.07, phase: 3.2 },
    { baseX: 0.62, baseY: 0.0, radius: 0.48, color: [96, 196, 250], alpha: 0.26, speedX: 0.2, speedY: 0.27, ampX: 0.1, ampY: 0.05, phase: 4.6 },
    { baseX: 0.84, baseY: 0.12, radius: 0.44, color: [190, 172, 255], alpha: 0.29, speedX: 0.19, speedY: 0.22, ampX: 0.08, ampY: 0.05, phase: 2.1 },
  ],
  closing: [
    { baseX: 0.5, baseY: 1.11, radius: 0.66, color: [104, 68, 255], alpha: 0.44, speedX: 0.23, speedY: 0.18, ampX: 0.1, ampY: 0.045, phase: 0.2 },
    { baseX: 0.22, baseY: 1.03, radius: 0.52, color: [134, 106, 255], alpha: 0.38, speedX: 0.29, speedY: 0.22, ampX: 0.11, ampY: 0.06, phase: 2.0 },
    { baseX: 0.78, baseY: 1.01, radius: 0.52, color: [184, 120, 252], alpha: 0.38, speedX: 0.26, speedY: 0.24, ampX: 0.1, ampY: 0.05, phase: 3.8 },
    { baseX: 0.52, baseY: 0.89, radius: 0.42, color: [96, 196, 250], alpha: 0.25, speedX: 0.31, speedY: 0.26, ampX: 0.11, ampY: 0.05, phase: 5.1 },
  ],
};

/**
 * Real-time GPU-composited fluid iris light field.
 * Multi-lobe radial aurora waves advect organically and physically swirl toward pointer motion
 * across both midnight-iris dark mode and pearl-alabaster light mode.
 */
export function FluidIrisCanvas({ variant = 'hero', className = '' }: FluidIrisCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const blobs = (isDark ? VARIANT_BLOBS_DARK : VARIANT_BLOBS_LIGHT)[variant];
    let rafId = 0;
    let inView = true;
    let width = 0;
    let height = 0;

    // Damped spring pointer state + slower secondary fluid wake node (normalized 0..1 space)
    let pTargetX = 0.5;
    let pTargetY = variant === 'showcase' ? 0.25 : 0.78;
    let pActive = 0;
    let pTargetActive = 0;
    let px = pTargetX;
    let py = pTargetY;
    let pvx = 0;
    let pvy = 0;
    let px2 = pTargetX;
    let py2 = pTargetY;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.65;
      width = Math.max(160, Math.round(rect.width * scale));
      height = Math.max(120, Math.round(rect.height * scale));
      canvas.width = width;
      canvas.height = height;
    };

    const drawFrame = (nowMs: number) => {
      const t = prefersReduced ? 0 : nowMs * 0.001;

      // Critically-damped spring follow for silky liquid inertia
      const k = isDark ? 0.055 : 0.075;
      const damp = isDark ? 0.78 : 0.76;
      pvx = (pvx + (pTargetX - px) * k) * damp;
      pvy = (pvy + (pTargetY - py) * k) * damp;
      px += pvx;
      py += pvy;
      // Secondary trailing wake lags behind cursor for fluid ribbon motion
      px2 += (px - px2) * 0.065;
      py2 += (py - py2) * 0.065;
      pActive += (pTargetActive - pActive) * (pTargetActive > pActive ? 0.09 : 0.045);

      const pointerSpeed = Math.hypot(pvx, pvy);

      // Theme-matched base fill
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = isDark ? '#020416' : '#f7f5ff';
      ctx.fillRect(0, 0, width, height);

      // Additive luminous screen in dark mode; silky layered watercolor wash in light mode
      ctx.globalCompositeOperation = isDark ? 'screen' : 'source-over';

      const maxDim = Math.max(width, height);
      const pullStrength = isDark ? 0.12 : 0.17;
      const swirlScale = isDark ? 1.8 : 2.2;

      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        let nx =
          b.baseX +
          Math.sin(t * b.speedX + b.phase) * b.ampX +
          Math.cos(t * b.speedY * 0.7 + b.phase * 1.3) * (b.ampX * 0.45);
        let ny =
          b.baseY +
          Math.cos(t * b.speedY + b.phase) * b.ampY +
          Math.sin(t * b.speedX * 0.8 + b.phase * 0.9) * (b.ampY * 0.4);

        // Fluid pointer coupling: waves visibly bend & swirl around cursor velocity
        if (pActive > 0.01) {
          const dx = px - nx;
          const dy = py - ny;
          const dist = Math.hypot(dx, dy) + 0.08;
          const pull = (pullStrength * pActive) / (dist * 1.8 + 0.45);
          nx += dx * pull + pvy * (i % 2 === 0 ? swirlScale : -swirlScale * 0.8);
          ny += dy * pull - pvx * (i % 2 === 0 ? swirlScale * 0.8 : -swirlScale);
        }

        const cx = nx * width;
        const cy = ny * height;
        const pulse = 1 + Math.sin(t * 0.55 + b.phase * 1.7) * 0.075;
        const r = b.radius * maxDim * pulse;

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        const [cr, cg, cb] = b.color;
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${b.alpha.toFixed(3)})`);
        grad.addColorStop(0.38, `rgba(${cr}, ${cg}, ${cb}, ${(b.alpha * 0.54).toFixed(3)})`);
        if (isDark) {
          grad.addColorStop(
            0.7,
            `rgba(${Math.max(12, cr - 60)}, ${Math.max(8, cg - 55)}, ${cb}, ${(b.alpha * 0.14).toFixed(3)})`
          );
          grad.addColorStop(1, 'rgba(2, 4, 22, 0)');
        } else {
          grad.addColorStop(
            0.74,
            `rgba(${Math.min(255, cr + 28)}, ${Math.min(255, cg + 28)}, ${cb}, ${(b.alpha * 0.18).toFixed(3)})`
          );
          grad.addColorStop(1, 'rgba(247, 245, 255, 0)');
        }

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Dark-mode cursor spotlight rendered inside additive screen pass
      if (isDark && pActive > 0.02) {
        const rx = px * width;
        const ry = py * height;
        const rr = maxDim * (0.28 + Math.min(0.14, pointerSpeed * 18));
        const pGrad = ctx.createRadialGradient(rx, ry, 0, rx, ry, rr);
        pGrad.addColorStop(0, `rgba(240, 232, 255, ${(0.34 * pActive).toFixed(3)})`);
        pGrad.addColorStop(0.42, `rgba(148, 120, 255, ${(0.18 * pActive).toFixed(3)})`);
        pGrad.addColorStop(1, 'rgba(2, 4, 22, 0)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Smooth architectural horizon rib (keeps headlines razor-sharp in both themes)
      ctx.globalCompositeOperation = 'source-over';
      if (variant === 'hero') {
        const rib = ctx.createRadialGradient(
          width * 0.5,
          height * 0.1,
          0,
          width * 0.5,
          height * 0.1,
          width * (isDark ? 0.72 : 0.62)
        );
        if (isDark) {
          rib.addColorStop(0, 'rgba(1, 3, 20, 0.96)');
          rib.addColorStop(0.55, 'rgba(2, 4, 22, 0.72)');
          rib.addColorStop(0.84, 'rgba(2, 4, 22, 0.18)');
          rib.addColorStop(1, 'rgba(2, 4, 22, 0)');
        } else {
          // Balanced pearl arch keeping headline crisp while letting iris aurora breathe smoothly
          rib.addColorStop(0, 'rgba(252, 251, 255, 0.9)');
          rib.addColorStop(0.5, 'rgba(250, 248, 255, 0.62)');
          rib.addColorStop(0.82, 'rgba(247, 245, 255, 0.14)');
          rib.addColorStop(1, 'rgba(247, 245, 255, 0)');
        }
        ctx.fillStyle = rib;
        ctx.fillRect(0, 0, width, height);
      } else if (variant === 'showcase') {
        const rib = ctx.createRadialGradient(
          width * 0.74,
          height * 0.94,
          0,
          width * 0.74,
          height * 0.94,
          width * 0.88
        );
        if (isDark) {
          rib.addColorStop(0, 'rgba(2, 4, 22, 0.92)');
          rib.addColorStop(0.52, 'rgba(2, 4, 22, 0.55)');
          rib.addColorStop(1, 'rgba(2, 4, 22, 0)');
        } else {
          rib.addColorStop(0, 'rgba(250, 248, 255, 0.78)');
          rib.addColorStop(0.52, 'rgba(247, 245, 255, 0.36)');
          rib.addColorStop(1, 'rgba(247, 245, 255, 0)');
        }
        ctx.fillStyle = rib;
        ctx.fillRect(0, 0, width, height);
      } else {
        const rib = ctx.createLinearGradient(0, 0, 0, height * 0.72);
        if (isDark) {
          rib.addColorStop(0, 'rgba(1, 3, 20, 0.96)');
          rib.addColorStop(0.55, 'rgba(1, 3, 20, 0.55)');
          rib.addColorStop(1, 'rgba(1, 3, 20, 0)');
        } else {
          rib.addColorStop(0, 'rgba(252, 251, 255, 0.84)');
          rib.addColorStop(0.55, 'rgba(247, 245, 255, 0.42)');
          rib.addColorStop(1, 'rgba(247, 245, 255, 0)');
        }
        ctx.fillStyle = rib;
        ctx.fillRect(0, 0, width, height);
      }

      // Light-mode subtle liquid caustic & trailing wake painted ABOVE the pearl arch
      // calibrated for silky, unmistakable yet understated responsiveness
      if (!isDark && pActive > 0.015) {
        const speedBoost = Math.min(0.14, pointerSpeed * 8);

        // Soft trailing secondary amethyst-sky wake
        const wx = px2 * width;
        const wy = py2 * height;
        const wr = maxDim * (0.25 + speedBoost * 0.75);
        const wGrad = ctx.createRadialGradient(wx, wy, 0, wx, wy, wr);
        wGrad.addColorStop(0, `rgba(168, 85, 247, ${(0.11 * pActive).toFixed(3)})`);
        wGrad.addColorStop(0.48, `rgba(56, 189, 248, ${(0.06 * pActive).toFixed(3)})`);
        wGrad.addColorStop(1, 'rgba(247, 245, 255, 0)');
        ctx.fillStyle = wGrad;
        ctx.fillRect(0, 0, width, height);

        // Refined velvet-iris luminous cursor lens
        const rx = px * width;
        const ry = py * height;
        const rr = maxDim * (0.22 + speedBoost * 0.9);
        const pGrad = ctx.createRadialGradient(rx, ry, 0, rx, ry, rr);
        pGrad.addColorStop(0, `rgba(104, 68, 255, ${(0.17 * pActive).toFixed(3)})`);
        pGrad.addColorStop(0.4, `rgba(155, 114, 255, ${(0.1 * pActive).toFixed(3)})`);
        pGrad.addColorStop(0.74, `rgba(192, 132, 252, ${(0.04 * pActive).toFixed(3)})`);
        pGrad.addColorStop(1, 'rgba(247, 245, 255, 0)');
        ctx.fillStyle = pGrad;
        ctx.fillRect(0, 0, width, height);
      }

      if (!prefersReduced && inView) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const parent = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      if (nx >= -0.05 && nx <= 1.05 && ny >= -0.05 && ny <= 1.05) {
        pTargetX = Math.max(0, Math.min(1, nx));
        pTargetY = Math.max(0, Math.min(1, ny));
        pTargetActive = 1;
      } else {
        pTargetActive = 0;
      }
    };

    const onPointerLeave = () => {
      pTargetActive = 0;
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        if (visible && !inView) {
          inView = true;
          if (!prefersReduced) rafId = requestAnimationFrame(drawFrame);
        } else if (!visible) {
          inView = false;
          cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.02 }
    );

    resize();
    if (parent) {
      io.observe(parent);
      parent.addEventListener('pointermove', onPointerMove, { passive: true });
      parent.addEventListener('pointerleave', onPointerLeave, { passive: true });
    }
    window.addEventListener('resize', resize);
    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('resize', resize);
      if (parent) {
        parent.removeEventListener('pointermove', onPointerMove);
        parent.removeEventListener('pointerleave', onPointerLeave);
      }
    };
  }, [variant, isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
