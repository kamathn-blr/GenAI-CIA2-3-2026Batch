import { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Interactive 3D nested halftone blueprint cube.
 * Features spring-velocity orbital tilt, breathing z-layer expansion,
 * inner wireframe core, and travelling luminous iris energy waves.
 */
export function HalftoneCube({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let inView = true;

    // Spring-damped orbital state driven by pointer position & velocity
    let rx = 0.56;
    let ry = 0.78;
    let vx = 0;
    let vy = 0;
    let targetRx = 0.56;
    let targetRy = 0.78;
    let pointerBoost = 0;
    let targetBoost = 0;

    type Pt = {
      x: number;
      y: number;
      z: number;
      alpha: number;
      size: number;
      layer: 'outer' | 'inner';
      phase: number;
    };
    const points: Pt[] = [];

    const addFace = (
      uSteps: number,
      vSteps: number,
      fn: (u: number, v: number) => [number, number, number]
    ) => {
      for (let i = 0; i <= uSteps; i++) {
        for (let j = 0; j <= vSteps; j++) {
          const u = i / uSteps;
          const v = j / vSteps;
          const edgeDist = Math.min(u, 1 - u, v, 1 - v);
          // Architectural carved inner aperture
          if (edgeDist > 0.22 && edgeDist < 0.35) continue;
          const [x, y, z] = fn(u * 2 - 1, v * 2 - 1);
          const shade = edgeDist < 0.22 ? 0.96 : 0.48;
          points.push({
            x,
            y,
            z,
            alpha: shade,
            size: edgeDist < 0.1 ? 1.65 : 1.08,
            layer: 'outer',
            phase: (x + y + z) * 1.4,
          });
        }
      }
    };

    const steps = 19;
    addFace(steps, steps, (u, v) => [u, -1, v]);
    addFace(steps, steps, (u, v) => [1, u, v]);
    addFace(steps, steps, (u, v) => [u, v, 1]);

    // Inner nested solid-matrix core cube
    const s = 0.44;
    const innerSteps = 8;
    for (let i = 0; i <= innerSteps; i++) {
      for (let j = 0; j <= innerSteps; j++) {
        const u = (i / innerSteps) * 2 - 1;
        const v = (j / innerSteps) * 2 - 1;
        points.push({ x: u * s, y: -s, z: v * s, alpha: 0.85, size: 1.25, layer: 'inner', phase: u + v });
        points.push({ x: s, y: u * s, z: v * s, alpha: 0.72, size: 1.12, layer: 'inner', phase: u - v });
        points.push({ x: u * s, y: v * s, z: s, alpha: 0.78, size: 1.18, layer: 'inner', phase: v - u });
      }
    }

    // Precision wireframe vertices for subtle floating inner blueprint cage
    const edgePairs: [[number, number, number], [number, number, number]][] = [];
    const c = 0.46;
    const verts: [number, number, number][] = [
      [-c, -c, -c], [c, -c, -c], [c, c, -c], [-c, c, -c],
      [-c, -c, c], [c, -c, c], [c, c, c], [-c, c, c],
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of edges) edgePairs.push([verts[a], verts[b]]);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      targetRy = 0.78 + nx * 0.42;
      targetRx = 0.56 + ny * 0.28;
      targetBoost = 1;
    };

    const onLeave = () => {
      targetBoost = 0;
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        if (visible && !inView) {
          inView = true;
          if (!prefersReduced) rafId = requestAnimationFrame(render);
        } else if (!visible) {
          inView = false;
          cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.02 }
    );

    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      const t = prefersReduced ? 0 : now * 0.001;

      // Ambient continuous breathing orbit layered with spring pointer inertia
      const autoRy = Math.sin(t * 0.34) * 0.14;
      const autoRx = Math.cos(t * 0.26) * 0.08;

      vx = (vx + (targetRx + autoRx - rx) * 0.055) * 0.8;
      vy = (vy + (targetRy + autoRy - ry) * 0.055) * 0.8;
      rx += vx;
      ry += vy;
      pointerBoost += (targetBoost - pointerBoost) * 0.05;

      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);

      // Gentle breathing layer expansion (outer expands slightly away from inner core)
      const outerBreath = 1 + Math.sin(t * 0.85) * 0.032 + pointerBoost * 0.04;
      const innerBreath = 1 - Math.sin(t * 0.85) * 0.04;
      const floatY = Math.sin(t * 0.72) * 5;

      const scale = Math.min(w, h) * 0.29;
      const cx = w * 0.52;
      const cy = h * 0.48 + floatY;

      // Soft ambient core halo behind inner cube
      const coreHalo = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 0.95);
      if (isDark) {
        coreHalo.addColorStop(0, `rgba(168, 146, 255, ${(0.22 + pointerBoost * 0.08).toFixed(3)})`);
        coreHalo.addColorStop(0.5, 'rgba(109, 74, 255, 0.06)');
        coreHalo.addColorStop(1, 'rgba(109, 74, 255, 0)');
      } else {
        coreHalo.addColorStop(0, `rgba(109, 74, 255, ${(0.2 + pointerBoost * 0.07).toFixed(3)})`);
        coreHalo.addColorStop(0.5, 'rgba(139, 115, 255, 0.07)');
        coreHalo.addColorStop(1, 'rgba(139, 115, 255, 0)');
      }
      ctx.fillStyle = coreHalo;
      ctx.fillRect(0, 0, w, h);

      const project = (x: number, y: number, z: number): [number, number, number] => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const persp = 3.7 / (4.35 - z2 * 0.58);
        return [cx + x1 * scale * persp, cy + y2 * scale * persp, z2];
      };

      // Subtle connecting wireframe cage around inner cube
      ctx.strokeStyle = isDark ? 'rgba(196, 184, 255, 0.16)' : 'rgba(91, 61, 245, 0.24)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const [a, b] of edgePairs) {
        const [ax, ay] = project(a[0] * innerBreath, a[1] * innerBreath, a[2] * innerBreath);
        const [bx, by] = project(b[0] * innerBreath, b[1] * innerBreath, b[2] * innerBreath);
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();

      // Travelling luminous iris wave across 3D cube matrix
      const waveCoord = ((t * 0.85) % 4.6) - 2.3;

      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const m = p.layer === 'outer' ? outerBreath : innerBreath;
        const [sx, sy, z2] = project(p.x * m, p.y * m, p.z * m);

        const depthAlpha = Math.max(0.1, Math.min(1, (z2 + 1.45) / 2.55));
        const scanFade = Math.max(0.2, Math.min(1, 1 - (sy / Math.max(1, h) - 0.58) * 0.78));

        // Luminous wave energy
        const waveDist = Math.abs((p.x + p.y + p.z) * 0.65 - waveCoord);
        const waveEnergy = prefersReduced ? 0 : Math.max(0, 1 - waveDist / 0.72);
        const energyBoost = waveEnergy * waveEnergy;

        const baseAlpha = p.alpha * depthAlpha * scanFade * (p.layer === 'inner' ? 0.78 : 0.64);
        const alpha = Math.min(1, baseAlpha + energyBoost * 0.45);
        if (alpha < 0.04) continue;

        const dotSize = p.size * (1.1 + energyBoost * 0.65);

        if (isDark) {
          if (energyBoost > 0.15) {
            ctx.fillStyle = `rgba(244, 240, 255, ${alpha.toFixed(3)})`;
          } else if (p.layer === 'inner') {
            ctx.fillStyle = `rgba(186, 168, 255, ${alpha.toFixed(3)})`;
          } else {
            const r = Math.round(212 + depthAlpha * 42);
            const g = Math.round(208 + depthAlpha * 44);
            ctx.fillStyle = `rgba(${r}, ${g}, 255, ${alpha.toFixed(3)})`;
          }
        } else {
          if (energyBoost > 0.15) {
            ctx.fillStyle = `rgba(91, 61, 245, ${Math.min(1, alpha + 0.12).toFixed(3)})`;
          } else if (p.layer === 'inner') {
            ctx.fillStyle = `rgba(109, 74, 255, ${(alpha * 0.92).toFixed(3)})`;
          } else {
            const r = Math.round(32 + depthAlpha * 38);
            const g = Math.round(28 + depthAlpha * 30);
            const b = Math.round(88 + depthAlpha * 74);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.92).toFixed(3)})`;
          }
        }

        ctx.fillRect(sx - dotSize * 0.5, sy - dotSize * 0.5, dotSize, dotSize);
      }

      if (!prefersReduced && inView) {
        rafId = requestAnimationFrame(render);
      }
    };

    resize();
    io.observe(canvas);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
