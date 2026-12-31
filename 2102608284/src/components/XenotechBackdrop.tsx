"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hueIndex: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
}

interface LitCell {
  col: number;
  row: number;
  alpha: number;
  color: string;
  hex: string;
  hasBracket: boolean;
}

interface SweepPulse {
  x: number;
  speed: number;
  alpha: number;
}

interface FluidNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  stiffness: number;
  damping: number;
}

const SPECTRUM_PALETTES: Record<string, string[]> = {
  // Multi-color rainbow cyber-prism (default)
  auto: ["#22d3ee", "#f472b6", "#34d399", "#a78bfa", "#38bdf8", "#fbbf24", "#a3e635"],
  matrix: ["#22c55e", "#10b981", "#a3e635", "#34d399", "#22d3ee"],
  crimson: ["#fb7185", "#f43f5e", "#fbbf24", "#e879f9", "#fb923c"],
  solar: ["#fbbf24", "#f97316", "#facc15", "#22d3ee", "#a78bfa"],
  ultra: ["#a78bfa", "#38bdf8", "#f472b6", "#818cf8", "#34d399"],
};

const HEX_CHARS = "0123456789ABCDEF";
function randomHexTag(col: number, row: number): string {
  const n = (col * 31 + row * 17 + Math.floor(Math.random() * 255)) & 0xff;
  return `${HEX_CHARS[(n >> 4) & 0xf]}${HEX_CHARS[n & 0xf]}`;
}

function getActivePalette(): string[] {
  const key = document.documentElement.dataset.spectrum || "auto";
  return SPECTRUM_PALETTES[key] ?? SPECTRUM_PALETTES.auto;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/**
 * 2090 Tactical Cyber-Grid Observatory Backdrop:
 * - Hover-revealed multi-color matrix grid & glowing cell phosphor trails
 * - Random hex telemetry readouts inside ignited cells (movie-hacker aesthetic)
 * - Precision tactical crosshair, rotating lock-on reticle & coordinates
 * - Click EMP multi-color burst & typing shockwave pulse
 * - Full-screen diagonal matrix sweep via `window.dispatchEvent(new Event("xeno:pulse"))`
 * - Interactive 3D parallax tilt on `.xeno-tilt` cards & internal hover grids on `.xeno-card`
 * Zero React re-renders during motion or typing; defers initial DOM touch past hydration.
 */
export function XenotechBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const spot = spotRef.current;
    const gridOverlay = gridRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const CELL = 48;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particleCount = Math.min(
      62,
      Math.max(28, Math.floor((width * height) / 24000))
    );
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.36,
      vy: (Math.random() - 0.5) * 0.36,
      r: 1.1 + Math.random() * 1.9,
      hueIndex: i,
      phase: Math.random() * Math.PI * 2,
    }));

    const ripples: Ripple[] = [];
    const litCells = new Map<string, LitCell>();
    const sweeps: SweepPulse[] = [];

    // Damped spring-physics viscous fluid wake following the pointer
    const fluidNodes: FluidNode[] = [
      { x: width * 0.5, y: height * 0.35, vx: 0, vy: 0, radius: 135, stiffness: 0.14, damping: 0.72 },
      { x: width * 0.5, y: height * 0.35, vx: 0, vy: 0, radius: 112, stiffness: 0.085, damping: 0.74 },
      { x: width * 0.5, y: height * 0.35, vx: 0, vy: 0, radius: 92, stiffness: 0.052, damping: 0.76 },
      { x: width * 0.5, y: height * 0.35, vx: 0, vy: 0, radius: 74, stiffness: 0.032, damping: 0.78 },
    ];

    const mouse = {
      x: width * 0.5,
      y: height * 0.35,
      active: false,
      locked: false,
    };

    let colorCursor = 0;
    let lastCellKey = "";
    let typingBoost = 0;
    let lastTypingRippleAt = 0;
    let activeTiltCard: HTMLElement | null = null;

    const igniteCell = (col: number, row: number, intensity = 0.85, color?: string) => {
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      if (col < 0 || row < 0 || col > cols || row > rows) return;
      const palette = getActivePalette();
      const key = `${col}:${row}`;
      const chosen = color ?? palette[colorCursor++ % palette.length];
      litCells.set(key, {
        col,
        row,
        alpha: Math.min(1, intensity),
        color: chosen,
        hex: randomHexTag(col, row),
        hasBracket: Math.random() > 0.38,
      });
      // Cap total active cells for rock-solid 60fps
      if (litCells.size > 180) {
        const firstKey = litCells.keys().next().value;
        if (firstKey !== undefined) litCells.delete(firstKey);
      }
    };

    // Gate direct DOM writes to sibling <AppShell> nodes until hydration completes
    const isShellReady = () =>
      document.documentElement.dataset.xenoHydrated === "true";

    const resetTilt = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.setProperty("--tilt-x", "0deg");
      el.style.setProperty("--tilt-y", "0deg");
      el.style.setProperty("--tilt-lift", "0px");
    };

    const triggerPulseSweep = () => {
      if (prefersReducedMotion) return;
      sweeps.push({ x: -80, speed: Math.max(14, width / 52), alpha: 1 });
      typingBoost = 1;
      if (!isShellReady()) return;
      const edge = document.getElementById("xeno-scan-edge");
      if (edge) edge.setAttribute("data-pulse", "active");
      const hudEl = document.getElementById("xeno-hud");
      if (hudEl) hudEl.setAttribute("data-pulse", "active");
      const stateEl = document.getElementById("xeno-signal-state");
      if (stateEl) stateEl.textContent = "MATRIX SCAN";
    };

    const onPointerMove = (e: PointerEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;

      if (spot) {
        spot.style.setProperty("--mx", `${e.clientX}px`);
        spot.style.setProperty("--my", `${e.clientY}px`);
      }
      if (gridOverlay) {
        gridOverlay.style.setProperty("--mx", `${e.clientX}px`);
        gridOverlay.style.setProperty("--my", `${e.clientY}px`);
        gridOverlay.style.opacity = "0.88";
      }

      // Ignite multi-color grid cell & soft adjacent cells on cursor hover!
      if (!prefersReducedMotion) {
        const col = Math.floor(e.clientX / CELL);
        const row = Math.floor(e.clientY / CELL);
        const cellKey = `${col}:${row}`;
        if (cellKey !== lastCellKey) {
          lastCellKey = cellKey;
          igniteCell(col, row, 0.92);
          // Occasional spark in adjacent neighbor cell for cinematic movie-hack trail
          const offsets = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          const [dx, dy] = offsets[Math.floor(Math.random() * offsets.length)];
          igniteCell(col + dx, row + dy, 0.42);
        }
      }

      // Skip sibling DOM text/style mutations until AppShell finishes hydrating
      if (!isShellReady()) return;

      // Live coordinates in header HUD
      const coordEl = document.getElementById("xeno-coords");
      if (coordEl) {
        const cx = String(Math.round(e.clientX)).padStart(4, "0");
        const cy = String(Math.round(e.clientY)).padStart(4, "0");
        coordEl.textContent = `X ${cx} · Y ${cy}`;
      }

      // Card hover micro-grid coordinates + subtle 3D parallax tilt
      const target = e.target as HTMLElement | null;
      const card = target?.closest?.(".xeno-card") as HTMLElement | null;
      if (card) {
        const rect = card.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        card.style.setProperty("--card-x", `${lx}px`);
        card.style.setProperty("--card-y", `${ly}px`);
      }

      const tiltCard = target?.closest?.(".xeno-tilt") as HTMLElement | null;
      if (activeTiltCard && activeTiltCard !== tiltCard) {
        resetTilt(activeTiltCard);
      }
      activeTiltCard = tiltCard;
      if (tiltCard && !prefersReducedMotion) {
        const rect = tiltCard.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
        const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
        tiltCard.style.setProperty("--tilt-x", `${(-ny * 5.2).toFixed(2)}deg`);
        tiltCard.style.setProperty("--tilt-y", `${(nx * 5.2).toFixed(2)}deg`);
        tiltCard.style.setProperty("--tilt-lift", "-4px");
      }

      const interactive = target?.closest?.("a, button, input, select, textarea");
      mouse.locked = Boolean(interactive);
      const stateEl = document.getElementById("xeno-signal-state");
      if (stateEl && typingBoost <= 0.1) {
        stateEl.textContent = mouse.locked ? "TARGET LOCK" : "GRID SCAN";
      }
    };

    const onPointerLeave = () => {
      mouse.active = false;
      mouse.locked = false;
      resetTilt(activeTiltCard);
      activeTiltCard = null;
      if (gridOverlay) {
        gridOverlay.style.opacity = "0";
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const palette = getActivePalette();
      // Multi-color concentric EMP rings on click
      for (let k = 0; k < 3; k++) {
        ripples.push({
          x: e.clientX,
          y: e.clientY,
          radius: 6 + k * 9,
          alpha: 0.78 - k * 0.18,
          color: palette[(colorCursor + k) % palette.length],
        });
      }
      if (ripples.length > 10) ripples.splice(0, ripples.length - 10);

      // Diamond cluster grid burst around click
      const cc = Math.floor(e.clientX / CELL);
      const cr = Math.floor(e.clientY / CELL);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
          const dist = Math.abs(dx) + Math.abs(dy);
          if (dist <= 2) {
            igniteCell(cc + dx, cr + dy, Math.max(0.32, 1 - dist * 0.25));
          }
        }
      }
    };

    const onSignalInput = () => {
      typingBoost = 1;
      if (isShellReady()) {
        const stateEl = document.getElementById("xeno-signal-state");
        if (stateEl) stateEl.textContent = "SIGNAL INPUT";
        const hudEl = document.getElementById("xeno-hud");
        if (hudEl) hudEl.setAttribute("data-pulse", "active");
        const edge = document.getElementById("xeno-scan-edge");
        if (edge) edge.setAttribute("data-pulse", "active");
      }

      const now = performance.now();
      if (!prefersReducedMotion && now - lastTypingRippleAt > 200) {
        lastTypingRippleAt = now;
        const palette = getActivePalette();
        const activeEl = document.activeElement as HTMLElement | null;
        if (
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.tagName === "SELECT")
        ) {
          const rect = activeEl.getBoundingClientRect();
          const rx = rect.left + Math.min(rect.width * 0.5, 56);
          const ry = rect.top + rect.height * 0.5;
          ripples.push({
            x: rx,
            y: ry,
            radius: 10,
            alpha: 0.55,
            color: palette[colorCursor % palette.length],
          });
          // Ignite a few surrounding matrix cells for dramatic typing feedback
          const cc = Math.floor(rx / CELL);
          const cr = Math.floor(ry / CELL);
          for (let i = 0; i < 4; i++) {
            igniteCell(
              cc + Math.floor(Math.random() * 5) - 2,
              cr + Math.floor(Math.random() * 3) - 1,
              0.55
            );
          }
          if (ripples.length > 10) ripples.shift();
        }
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("keydown", onSignalInput, { passive: true });
    window.addEventListener("input", onSignalInput, { passive: true });
    window.addEventListener("xeno:pulse", triggerPulseSweep);

    let rafId = 0;
    let tick = 0;

    const drawFrame = () => {
      tick += 0.016;
      const palette = getActivePalette();

      if (typingBoost > 0) {
        typingBoost = Math.max(0, typingBoost - 0.016);
        if (typingBoost === 0 && isShellReady()) {
          const hudEl = document.getElementById("xeno-hud");
          if (hudEl) hudEl.removeAttribute("data-pulse");
          const edge = document.getElementById("xeno-scan-edge");
          if (edge) edge.removeAttribute("data-pulse");
          const stateEl = document.getElementById("xeno-signal-state");
          if (stateEl) {
            stateEl.textContent = mouse.locked ? "TARGET LOCK" : "NODE ONLINE";
          }
        }
      }

      // Drive tiny waveform bar heights directly (zero React re-renders)
      if (!prefersReducedMotion && isShellReady()) {
        const wave = document.getElementById("xeno-wave");
        if (wave) {
          const bars = wave.children;
          for (let b = 0; b < bars.length; b++) {
            const el = bars[b] as HTMLElement;
            const base = 0.24 + 0.22 * Math.sin(tick * 3.8 + b * 1.15);
            const energy = typingBoost * (0.48 + 0.35 * Math.sin(tick * 18 + b * 1.8));
            const scale = Math.min(1, base + energy);
            el.style.transform = `scaleY(${scale.toFixed(2)})`;
            el.style.backgroundColor = palette[b % palette.length];
          }
        }
      }

      ctx.clearRect(0, 0, width, height);

      // 0) Viscous spring-physics liquid wake stretched smoothly by pointer velocity
      if (!prefersReducedMotion) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const targetX = mouse.active ? mouse.x : width * (0.5 + 0.18 * Math.sin(tick * 0.45));
        const targetY = mouse.active ? mouse.y : height * (0.42 + 0.14 * Math.cos(tick * 0.38));

        for (let f = 0; f < fluidNodes.length; f++) {
          const fn = fluidNodes[f];
          const leaderX = f === 0 ? targetX : fluidNodes[f - 1].x;
          const leaderY = f === 0 ? targetY : fluidNodes[f - 1].y;
          fn.vx = (fn.vx + (leaderX - fn.x) * fn.stiffness) * fn.damping;
          fn.vy = (fn.vy + (leaderY - fn.y) * fn.stiffness) * fn.damping;
          fn.x += fn.vx;
          fn.y += fn.vy;

          const speed = Math.hypot(fn.vx, fn.vy);
          const stretch = Math.min(1.65, 1 + speed * 0.025);
          const squash = 1 / Math.sqrt(stretch);
          const angle = Math.atan2(fn.vy, fn.vx);
          const fluidColor = palette[f % palette.length];
          const intensity = mouse.active ? 0.13 - f * 0.022 : 0.075 - f * 0.014;

          ctx.save();
          ctx.translate(fn.x, fn.y);
          ctx.rotate(angle);
          ctx.scale(stretch, squash);
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, fn.radius);
          grad.addColorStop(0, hexToRgba(fluidColor, Math.max(0.02, intensity)));
          grad.addColorStop(0.5, hexToRgba(fluidColor, Math.max(0.01, intensity * 0.42)));
          grad.addColorStop(1, hexToRgba(fluidColor, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, fn.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 1) Diagonal full-screen Matrix Scan Sweep waves
      for (let s = sweeps.length - 1; s >= 0; s--) {
        const sw = sweeps[s];
        sw.x += sw.speed;
        const grad = ctx.createLinearGradient(sw.x - 160, 0, sw.x + 24, 0);
        const leadColor = palette[s % palette.length];
        grad.addColorStop(0, hexToRgba(leadColor, 0));
        grad.addColorStop(0.75, hexToRgba(leadColor, 0.14 * sw.alpha));
        grad.addColorStop(1, hexToRgba(palette[(s + 1) % palette.length], 0.55 * sw.alpha));
        ctx.fillStyle = grad;
        ctx.fillRect(sw.x - 160, 0, 184, height);

        // Ignite a vertical ribbon of random cells along the beam front
        const beamCol = Math.floor(sw.x / CELL);
        const maxRow = Math.ceil(height / CELL);
        for (let r = 0; r <= maxRow; r++) {
          if (Math.random() < 0.26) {
            igniteCell(beamCol, r, 0.65 * sw.alpha);
          }
        }
        if (sw.x > width + 220) sweeps.splice(s, 1);
      }

      // 2) Hover-ignited multi-color tactical grid cells + hex tags
      if (litCells.size > 0) {
        ctx.font = "600 9px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";

        for (const [key, cell] of litCells.entries()) {
          cell.alpha -= prefersReducedMotion ? 0.05 : 0.015;
          if (cell.alpha <= 0) {
            litCells.delete(key);
            continue;
          }
          const x = cell.col * CELL;
          const y = cell.row * CELL;

          // Translucent neon fill
          ctx.fillStyle = hexToRgba(cell.color, cell.alpha * 0.14);
          ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);

          // Crisp glowing border
          ctx.strokeStyle = hexToRgba(cell.color, cell.alpha * 0.58);
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);

          // Corner reticle ticks on brighter cells
          if (cell.hasBracket && cell.alpha > 0.28) {
            ctx.strokeStyle = hexToRgba(cell.color, cell.alpha * 0.92);
            ctx.lineWidth = 1.4;
            const L = 7;
            ctx.beginPath();
            ctx.moveTo(x + 1, y + 1 + L);
            ctx.lineTo(x + 1, y + 1);
            ctx.lineTo(x + 1 + L, y + 1);
            ctx.moveTo(x + CELL - 1 - L, y + CELL - 1);
            ctx.lineTo(x + CELL - 1, y + CELL - 1);
            ctx.lineTo(x + CELL - 1, y + CELL - 1 - L);
            ctx.stroke();
          }

          // Subtle hex telemetry readout inside bright cells
          if (cell.alpha > 0.25) {
            ctx.fillStyle = hexToRgba(cell.color, cell.alpha * 0.78);
            ctx.fillText(`0x${cell.hex}`, x + 5, y + 5);
          }
        }
      }

      // 3) Interactive multi-color neural constellation particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const pColor = palette[p.hueIndex % palette.length];
        if (!prefersReducedMotion) {
          const speedMult = 1 + typingBoost * 2.4;
          p.x += p.vx * speedMult;
          p.y += p.vy * speedMult;

          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
          if (p.y < -20) p.y = height + 20;
          if (p.y > height + 20) p.y = -20;

          if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 36100 && distSq > 1600) {
              p.x += dx * 0.0024;
              p.y += dy * 0.0024;
            }
          }
        }

        const pulse = 0.45 + 0.25 * Math.sin(tick * 2 + p.phase) + typingBoost * 0.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(pColor, Math.min(0.88, pulse));
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dist = Math.hypot(p.x - q.x, p.y - q.y);
          if (dist < 120) {
            const alpha = (1 - dist / 120) * (0.14 + typingBoost * 0.09);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = hexToRgba(pColor, alpha);
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }

        // Colored neural filament to cursor
        if (mouse.active) {
          const dist = Math.hypot(mouse.x - p.x, mouse.y - p.y);
          if (dist < 175) {
            const alpha = (1 - dist / 175) * 0.38;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = hexToRgba(
              typingBoost > 0.1 ? palette[(p.hueIndex + 1) % palette.length] : pColor,
              alpha
            );
            ctx.lineWidth = 0.95;
            ctx.stroke();
          }
        }
      }

      // 4) Precision Tactical Crosshair & Rotating Targeting Reticle around cursor
      if (mouse.active && !prefersReducedMotion) {
        const primary = palette[0];
        const secondary = palette[1 % palette.length];
        const reticleColor = mouse.locked ? secondary : primary;

        // Soft fading orthogonal scanner hairlines
        const hGrad = ctx.createLinearGradient(mouse.x - 130, mouse.y, mouse.x + 130, mouse.y);
        hGrad.addColorStop(0, hexToRgba(primary, 0));
        hGrad.addColorStop(0.5, hexToRgba(reticleColor, 0.32));
        hGrad.addColorStop(1, hexToRgba(secondary, 0));
        ctx.strokeStyle = hGrad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mouse.x - 130, mouse.y);
        ctx.lineTo(mouse.x - 14, mouse.y);
        ctx.moveTo(mouse.x + 14, mouse.y);
        ctx.lineTo(mouse.x + 130, mouse.y);
        ctx.stroke();

        const vGrad = ctx.createLinearGradient(mouse.x, mouse.y - 130, mouse.x, mouse.y + 130);
        vGrad.addColorStop(0, hexToRgba(primary, 0));
        vGrad.addColorStop(0.5, hexToRgba(reticleColor, 0.32));
        vGrad.addColorStop(1, hexToRgba(secondary, 0));
        ctx.strokeStyle = vGrad;
        ctx.beginPath();
        ctx.moveTo(mouse.x, mouse.y - 130);
        ctx.lineTo(mouse.x, mouse.y - 14);
        ctx.moveTo(mouse.x, mouse.y + 14);
        ctx.lineTo(mouse.x, mouse.y + 130);
        ctx.stroke();

        // Rotating segmented reticle ring
        ctx.save();
        ctx.translate(mouse.x, mouse.y);
        ctx.rotate(tick * (mouse.locked ? 2.4 : 0.9));
        ctx.strokeStyle = hexToRgba(reticleColor, mouse.locked ? 0.85 : 0.45);
        ctx.lineWidth = mouse.locked ? 1.5 : 1;
        const r = mouse.locked ? 22 : 17;
        for (let a = 0; a < 4; a++) {
          const start = a * (Math.PI / 2) + 0.18;
          ctx.beginPath();
          ctx.arc(0, 0, r, start, start + Math.PI / 2 - 0.36);
          ctx.stroke();
        }
        ctx.restore();

        // Subtle coordinate readout beside cursor
        ctx.font = "600 9px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = hexToRgba(reticleColor, 0.68);
        const col = Math.floor(mouse.x / CELL);
        const row = Math.floor(mouse.y / CELL);
        ctx.fillText(
          `${mouse.locked ? "LOCK" : "SCAN"} [${col},${row}]`,
          mouse.x + 24,
          mouse.y - 16
        );
      }

      // 5) Multi-color click EMP ripple rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.radius += 3.9;
        rp.alpha -= 0.017;
        if (rp.alpha <= 0) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(rp.color, rp.alpha);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    if (prefersReducedMotion) {
      drawFrame();
    } else {
      // Defer first frame to rAF so sibling Suspense boundaries hydrate cleanly
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onSignalInput);
      window.removeEventListener("input", onSignalInput);
      window.removeEventListener("xeno:pulse", triggerPulseSweep);
      resetTilt(activeTiltCard);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Organic drifting liquid-aurora fluid backdrop orbs */}
      <div className="xeno-fluid-orb xeno-fluid-orb-a" />
      <div className="xeno-fluid-orb xeno-fluid-orb-b" />
      <div className="xeno-fluid-orb xeno-fluid-orb-c" />

      {/* Subtle rotating alien astral halo */}
      <div className="xeno-orbit-glow" />

      {/* Movie-hacker multi-color hover-revealed tactical coordinate grid */}
      <div ref={gridRef} className="xeno-hover-grid absolute inset-0 opacity-0" />

      {/* Interactive cell-trail, hex-code, reticle & constellation canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-90" />

      {/* Cursor-following multi-color spotlight */}
      <div ref={spotRef} className="xeno-spotlight absolute inset-0" />

      {/* Ultra-subtle glass scanlines */}
      <div className="xeno-scanlines absolute inset-0 opacity-[0.04]" />
    </div>
  );
}
