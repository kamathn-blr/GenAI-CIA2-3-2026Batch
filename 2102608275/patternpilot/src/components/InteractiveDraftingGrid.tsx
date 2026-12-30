import { useEffect, useRef, type RefObject } from 'react';
import { useTheme } from '../context/ThemeContext';

const GRID_SIZE = 44; // Matches .bg-drafting-grid background-size in index.css
const LIGHT_RADIUS = 240;
const CELL_DECAY_PER_SEC = 1.1;

interface TrailCell {
  col: number;
  row: number;
  energy: number;
  hue: 'violet' | 'blue' | 'indigo';
}

interface InteractiveDraftingGridProps {
  containerRef: RefObject<HTMLElement | null>;
}

export function InteractiveDraftingGrid({ containerRef }: InteractiveDraftingGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = performance.now();

    let pointerActive = false;
    let targetX = 0;
    let targetY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let presence = 0;
    let lastCellKey = '';

    const cells = new Map<string, TrailCell>();
    const hueCycle: Array<'violet' | 'indigo' | 'blue'> = ['violet', 'indigo', 'blue'];
    let hueStep = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (!pointerActive) {
        smoothX = x;
        smoothY = y;
      }
      targetX = x;
      targetY = y;
      pointerActive = true;

      const col = Math.floor(x / GRID_SIZE);
      const row = Math.floor(y / GRID_SIZE);
      const key = `${col}:${row}`;
      if (key !== lastCellKey) {
        lastCellKey = key;
        const hue = hueCycle[hueStep % hueCycle.length];
        hueStep += 1;
        cells.set(key, { col, row, energy: 1, hue });
      }
    };

    const onPointerLeave = () => {
      pointerActive = false;
      lastCellKey = '';
    };

    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const colorRgb = (hue: 'violet' | 'indigo' | 'blue', isDark: boolean) => {
      if (hue === 'violet') return isDark ? '167, 139, 250' : '109, 40, 217';
      if (hue === 'indigo') return isDark ? '129, 140, 248' : '79, 70, 229';
      return isDark ? '96, 165, 250' : '37, 99, 235';
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const isDark = themeRef.current === 'dark';

      const lerp = 1 - Math.exp(-dt * 12);
      smoothX += (targetX - smoothX) * lerp;
      smoothY += (targetY - smoothY) * lerp;

      const presenceTarget = pointerActive ? 1 : 0;
      presence += (presenceTarget - presence) * (1 - Math.exp(-dt * (pointerActive ? 8 : 3.5)));

      ctx.clearRect(0, 0, width, height);

      // 1. Crisp line-only fading cell border trace along cursor path (both themes)
      for (const [key, cell] of cells) {
        cell.energy -= dt * CELL_DECAY_PER_SEC;
        if (cell.energy <= 0.01) {
          cells.delete(key);
          continue;
        }
        const eased = cell.energy * cell.energy;
        const rgb = colorRgb(cell.hue, isDark);
        const cx = cell.col * GRID_SIZE;
        const cy = cell.row * GRID_SIZE;

        ctx.strokeStyle = `rgba(${rgb}, ${(isDark ? 0.55 : 0.48) * eased})`;
        ctx.lineWidth = isDark ? 1.15 : 1.25;
        ctx.strokeRect(cx + 0.5, cy + 0.5, GRID_SIZE, GRID_SIZE);
      }

      // 2. Cursor-lit gradient grid lines + crisp intersection glints only
      if (presence > 0.01) {
        const minCol = Math.max(0, Math.floor((smoothX - LIGHT_RADIUS) / GRID_SIZE));
        const maxCol = Math.min(Math.ceil(width / GRID_SIZE), Math.ceil((smoothX + LIGHT_RADIUS) / GRID_SIZE));
        const minRow = Math.max(0, Math.floor((smoothY - LIGHT_RADIUS) / GRID_SIZE));
        const maxRow = Math.min(Math.ceil(height / GRID_SIZE), Math.ceil((smoothY + LIGHT_RADIUS) / GRID_SIZE));

        ctx.save();
        ctx.beginPath();
        ctx.arc(smoothX, smoothY, LIGHT_RADIUS, 0, Math.PI * 2);
        ctx.clip();

        const lineGrad = ctx.createRadialGradient(
          smoothX,
          smoothY,
          8,
          smoothX,
          smoothY,
          LIGHT_RADIUS
        );
        if (isDark) {
          lineGrad.addColorStop(0, `rgba(167, 139, 250, ${0.86 * presence})`);
          lineGrad.addColorStop(0.42, `rgba(129, 140, 248, ${0.52 * presence})`);
          lineGrad.addColorStop(0.76, `rgba(56, 189, 248, ${0.22 * presence})`);
          lineGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        } else {
          lineGrad.addColorStop(0, `rgba(29, 78, 216, ${0.82 * presence})`);
          lineGrad.addColorStop(0.42, `rgba(79, 70, 229, ${0.52 * presence})`);
          lineGrad.addColorStop(0.78, `rgba(37, 99, 235, ${0.22 * presence})`);
          lineGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
        }

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = isDark ? 1.15 : 1.25;
        ctx.beginPath();
        for (let c = minCol; c <= maxCol; c++) {
          const x = c * GRID_SIZE + 0.5;
          ctx.moveTo(x, Math.max(0, smoothY - LIGHT_RADIUS));
          ctx.lineTo(x, Math.min(height, smoothY + LIGHT_RADIUS));
        }
        for (let r = minRow; r <= maxRow; r++) {
          const y = r * GRID_SIZE + 0.5;
          ctx.moveTo(Math.max(0, smoothX - LIGHT_RADIUS), y);
          ctx.lineTo(Math.min(width, smoothX + LIGHT_RADIUS), y);
        }
        ctx.stroke();

        // Crisp subtle intersection dots near cursor
        for (let c = minCol; c <= maxCol; c++) {
          const x = c * GRID_SIZE + 0.5;
          const dx = x - smoothX;
          for (let r = minRow; r <= maxRow; r++) {
            const y = r * GRID_SIZE + 0.5;
            const dy = y - smoothY;
            const dist = Math.hypot(dx, dy);
            if (dist > LIGHT_RADIUS * 0.7) continue;
            const falloff = 1 - dist / (LIGHT_RADIUS * 0.7);
            const alpha = falloff * falloff * presence * (isDark ? 0.92 : 0.88);
            const dotRgb = c % 2 === 0 ? colorRgb('violet', isDark) : colorRgb('blue', isDark);
            ctx.fillStyle = `rgba(${dotRgb}, ${alpha})`;
            ctx.beginPath();
            ctx.arc(x, y, 1.45 + falloff * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}
