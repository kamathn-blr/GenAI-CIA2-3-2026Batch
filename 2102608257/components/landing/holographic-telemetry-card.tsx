"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoilFinish = "prism" | "aurora" | "gold";

const FINISH_INDEX: Record<FoilFinish, number> = {
  prism: 0,
  aurora: 1,
  gold: 2,
};

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_tilt;
uniform float u_finish;
uniform float u_time;
uniform vec2 u_resolution;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float starSheet(vec2 uv, float cells, vec2 offset) {
  vec2 st = (uv + offset) * cells;
  vec2 id = floor(st);
  vec2 f = fract(st) - 0.5;
  vec2 rnd = hash22(id) - 0.5;
  float present = step(0.72, hash12(id + 19.3));
  float d = length(f - rnd * 0.58);
  return present * smoothstep(0.095, 0.015, d);
}

vec3 finishColor(float tone, float finishVal) {
  vec3 prism = 0.5 + 0.5 * cos(tone + vec3(0.0, 2.0943951, 4.1887902));

  vec3 teal = vec3(0.247, 0.878, 0.753);
  vec3 violet = vec3(0.478, 0.549, 1.0);
  vec3 flare = vec3(0.96, 0.42, 0.76);
  float aWave = 0.5 + 0.5 * sin(tone);
  float flareMask = pow(max(0.0, sin(tone * 1.65 + 0.7)), 4.0);
  vec3 aurora = mix(mix(teal, violet, aWave), flare, flareMask * 0.58);

  vec3 darkBrass = vec3(0.32, 0.22, 0.07);
  vec3 warmGold = vec3(0.941, 0.698, 0.290);
  vec3 paleGold = vec3(1.0, 0.92, 0.66);
  float gWave = 0.5 + 0.5 * cos(tone * 0.9);
  vec3 gold = mix(darkBrass, warmGold, smoothstep(0.1, 0.75, gWave));
  gold = mix(gold, paleGold, smoothstep(0.75, 1.0, gWave));

  float w1 = clamp(1.0 - abs(finishVal - 0.0), 0.0, 1.0);
  float w2 = clamp(1.0 - abs(finishVal - 1.0), 0.0, 1.0);
  float w3 = clamp(1.0 - abs(finishVal - 2.0), 0.0, 1.0);
  return prism * w1 + aurora * w2 + gold * w3;
}

void main() {
  vec2 uv = v_uv;
  vec2 p = (uv - 0.5) * vec2(1.0, 1.4);

  vec3 V = normalize(vec3(-u_tilt.x, u_tilt.y, 1.0));
  vec3 L = normalize(vec3(0.35 - 1.6 * u_tilt.x, 0.55 + 1.6 * u_tilt.y, 0.75));
  vec3 H = normalize(L + V);

  // Night base: deep midnight-obsidian vertical gradient with vignette
  vec3 night = mix(vec3(0.025, 0.032, 0.055), vec3(0.045, 0.068, 0.135), uv.y);
  float vig = smoothstep(0.98, 0.28, length(p * vec2(1.05, 0.88)));
  night *= (0.42 + 0.58 * vig);

  // Parallax star sheets (26, 15, 8 cells)
  float stars = 0.0;
  stars += starSheet(uv, 26.0, u_tilt * 0.02) * 0.55;
  stars += starSheet(uv, 15.0, u_tilt * 0.06) * 0.80;
  stars += starSheet(uv, 8.0,  u_tilt * 0.12) * 1.00;

  // Radiant in upper right
  vec2 radiant = vec2(0.76, 0.78);
  vec2 rel = (uv - radiant) * vec2(1.0, 1.4);
  float dist = length(rel);
  vec2 dir = dist > 0.0001 ? rel / dist : vec2(0.0, 1.0);

  // Concentric grooves fading by 0.62
  float grooveWave = smoothstep(0.74, 0.98, sin(150.0 * dist));
  float grooves = grooveWave * (1.0 - smoothstep(0.18, 0.62, dist)) * 0.36;

  // Eleven spokes, ~half carrying meteors whose position moves with tilt + slow drift
  float angle = atan(rel.y, rel.x);
  float sector = floor((angle + 3.14159265) / (6.2831853 / 11.0));
  float sectorCenter = (sector + 0.5) * (6.2831853 / 11.0) - 3.14159265;
  float angDiff = abs(angle - sectorCenter);
  float spokeLine = smoothstep(0.022, 0.004, angDiff) * (1.0 - smoothstep(0.10, 0.78, dist));

  float activeSpoke = step(0.48, hash12(vec2(sector, 7.1)));
  float seed = hash12(vec2(sector, 31.7));
  float headPos = fract(seed + 1.4 * u_tilt.x + 0.9 * u_tilt.y + u_time * 0.045) * 0.72 + 0.06;
  float streak = smoothstep(0.16, 0.0, headPos - dist) * step(dist, headPos);
  float headGlow = smoothstep(0.022, 0.0, abs(dist - headPos));
  float meteors = activeSpoke * spokeLine * (streak * 0.95 + headGlow * 1.45);

  // Fine diagonal band above bottom title + thin inset frame
  float bandMask = smoothstep(0.24, 0.255, uv.y) * (1.0 - smoothstep(0.285, 0.30, uv.y));
  float diag = smoothstep(0.45, 0.92, sin((uv.x * 1.15 + uv.y * 0.85) * 140.0));
  float band = bandMask * diag * 0.55;

  float edgeX = min(uv.x, 1.0 - uv.x);
  float edgeY = min(uv.y, 1.0 - uv.y);
  float edgeMin = min(edgeX, edgeY * 1.4);
  float frame = smoothstep(0.028, 0.024, edgeMin) * smoothstep(0.017, 0.021, edgeMin) * 0.75;

  // Angle-dependent diffraction tone & sweep band (10% floor)
  float tone = dot(dir, H.xy) * 2.2 + dist * 1.6 + dot(H.xy, vec2(1.7, 1.1)) * 2.0;
  vec3 foilRgb = finishColor(tone, u_finish);
  float sweep = max(
    0.10,
    smoothstep(0.2, 1.0, 0.5 + 0.5 * sin(dot(p, vec2(2.6, 3.4)) + 10.0 * u_tilt.x + 8.0 * u_tilt.y))
  );

  float foilMask = clamp(stars + grooves + meteors + band + frame, 0.0, 1.5);
  vec3 foilLayer = foilRgb * foilMask * sweep;

  // Glitter: 90x126 mirror grid, half empty, power 240
  vec2 gGrid = uv * vec2(90.0, 126.0);
  vec2 gId = floor(gGrid);
  vec2 gUv = fract(gGrid) - 0.5;
  float gPresent = step(0.5, hash12(gId + 4.9));
  vec2 gRand = hash22(gId + 11.7);
  vec3 gFacing = normalize(vec3((gRand.x - 0.5) * 1.45, (gRand.y - 0.5) * 1.45, 1.0));
  float gCircle = smoothstep(0.38, 0.14, length(gUv));
  float gSpark = pow(max(dot(gFacing, H), 0.0), 240.0);
  vec3 gHue = finishColor(tone + gRand.x * 3.14, u_finish);
  vec3 glitter = gPresent * gCircle * gSpark * mix(gHue, vec3(1.0), 0.55) * 2.2;

  // Soft lamp specular spot sliding across surface
  vec2 lampCenter = vec2(0.5 + H.x * 0.65, 0.5 + H.y * 0.55);
  float spec = smoothstep(0.52, 0.0, length((uv - lampCenter) * vec2(1.0, 1.35)));
  vec3 specCol = mix(foilRgb, vec3(1.0), 0.45) * spec * 0.24;

  vec3 col = night + foilLayer + glitter + specCol;
  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export interface HolographicTelemetryCardProps {
  ringOuter: number;
  ringMid: number;
  ringInner: number;
  boltStroke: number;
  boltFill: number;
  isComplete: boolean;
  reducedMotion: boolean;
  headerLeft: React.ReactNode;
  headerRight: React.ReactNode;
  dailyLabel: React.ReactNode;
  dailyValue: React.ReactNode;
  anomalyLabel: React.ReactNode;
  anomalyValue: React.ReactNode;
  className?: string;
}

const FOIL_OPTIONS: ReadonlyArray<{
  id: FoilFinish;
  label: string;
  dotColor: string;
}> = [
  { id: "prism", label: "Prism", dotColor: "#7A8CFF" },
  { id: "aurora", label: "Aurora", dotColor: "#3FE0C0" },
  { id: "gold", label: "Gold", dotColor: "#F0B24A" },
];

/**
 * Collectible 3D holographic telemetry card:
 * - Computed WebGL diffraction foil (stars, radiant grooves, meteors, 90x126 glitter, specular spot)
 * - Spring-damped pointer tilt, idle sine sway, drag-to-throw flip, and Arrow/Enter keyboard support
 * - Real DOM WattWise telemetry lettering rendered crisply above the foil layer
 */
export function HolographicTelemetryCard({
  ringOuter,
  ringMid,
  ringInner,
  boltStroke,
  boltFill,
  isComplete,
  reducedMotion,
  headerLeft,
  headerRight,
  dailyLabel,
  dailyValue,
  anomalyLabel,
  anomalyValue,
  className,
}: HolographicTelemetryCardProps) {
  const [foil, setFoil] = React.useState<FoilFinish>("prism");
  const [isBack, setIsBack] = React.useState(false);
  const [webglReady, setWebglReady] = React.useState(true);

  const stageRef = React.useRef<HTMLDivElement>(null);
  const cardRef = React.useRef<HTMLButtonElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const foilTargetRef = React.useRef<number>(FINISH_INDEX.prism);
  const reducedRef = React.useRef(reducedMotion);
  const isBackRef = React.useRef(isBack);

  React.useEffect(() => {
    foilTargetRef.current = FINISH_INDEX[foil];
  }, [foil]);

  React.useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  React.useEffect(() => {
    isBackRef.current = isBack;
  }, [isBack]);

  const physicsRef = React.useRef({
    rx: 0,
    ry: 0,
    vrx: 0,
    vry: 0,
    hoverActive: false,
    hoverRx: 0,
    hoverRy: 0,
    keyRx: 0,
    keyRy: 0,
    dragging: false,
    dragMoved: false,
    dragStartX: 0,
    lastPointerX: 0,
    dragVelY: 0,
    targetFlipY: 0,
    finishCurrent: 0,
  });

  // Sync aria-pressed flip state to targetFlipY
  const flipCard = React.useCallback((nextBack?: boolean) => {
    const p = physicsRef.current;
    const targetBack = nextBack !== undefined ? nextBack : !isBackRef.current;
    const baseTurns = Math.round(p.ry / 360) * 360;
    p.targetFlipY = baseTurns + (targetBack ? 180 : 0);
    setIsBack(targetBack);
  }, []);

  React.useEffect(() => {
    const cardEl = cardRef.current;
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!cardEl || !stageEl || typeof window === "undefined") return;

    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let uTiltLoc: WebGLUniformLocation | null = null;
    let uFinishLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uResLoc: WebGLUniformLocation | null = null;

    if (canvasEl) {
      try {
        gl = canvasEl.getContext("webgl", {
          alpha: false,
          antialias: false,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        });
      } catch {
        gl = null;
      }
    }

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
              gl.STATIC_DRAW,
            );
            const aPos = gl.getAttribLocation(program, "a_pos");
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
            uTiltLoc = gl.getUniformLocation(program, "u_tilt");
            uFinishLoc = gl.getUniformLocation(program, "u_finish");
            uTimeLoc = gl.getUniformLocation(program, "u_time");
            uResLoc = gl.getUniformLocation(program, "u_resolution");
          } else {
            gl = null;
          }
        }
      } else {
        gl = null;
      }
    }

    if (!gl) {
      setWebglReady(false);
    }

    let dprTier = Math.min(2, window.devicePixelRatio || 1);
    let slowFrames = 0;
    let isVisible = true;
    let rafId = 0;
    let lastNow = performance.now();

    const resizeCanvas = () => {
      if (!canvasEl || !gl) return;
      const w = Math.max(1, Math.round(cardEl.clientWidth * dprTier));
      const h = Math.max(1, Math.round(cardEl.clientHeight * dprTier));
      if (canvasEl.width !== w || canvasEl.height !== h) {
        canvasEl.width = w;
        canvasEl.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              if (isVisible && !document.hidden && rafId === 0) {
                lastNow = performance.now();
                rafId = window.requestAnimationFrame(tick);
              }
            },
            { threshold: 0.05 },
          )
        : null;
    observer?.observe(stageEl);

    const onVisibility = () => {
      if (!document.hidden && isVisible && rafId === 0) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const tick = (now: number) => {
      rafId = 0;
      if (document.hidden || !isVisible) return;

      const dtMs = now - lastNow;
      lastNow = now;
      const dt = Math.min(0.05, Math.max(0.004, dtMs / 1000));

      // Step down DPR if frames run long
      if (dtMs > 28 && dprTier > 0.75) {
        slowFrames += 1;
        if (slowFrames >= 6) {
          dprTier = dprTier > 1.5 ? 1.5 : dprTier > 1 ? 1 : 0.75;
          slowFrames = 0;
        }
      } else {
        slowFrames = 0;
      }

      const p = physicsRef.current;
      const sec = now / 1000;

      // Idle sine sway unless reducedMotion or actively hovered/dragged
      const swayRx =
        !reducedRef.current && !p.hoverActive && !p.dragging
          ? Math.sin(sec * 0.85) * 4.2
          : 0;
      const swayRy =
        !reducedRef.current && !p.hoverActive && !p.dragging
          ? Math.cos(sec * 0.62) * 6.5
          : 0;

      if (!p.dragging) {
        const targetRx = (p.hoverActive ? p.hoverRx : swayRx) + p.keyRx;
        const targetRy =
          p.targetFlipY + (p.hoverActive ? p.hoverRy : swayRy) + p.keyRy;

        // Spring stiffness 90 (rx) & 70 (ry), damping 13 & 11
        const ax = 90 * (targetRx - p.rx) - 13 * p.vrx;
        const ay = 70 * (targetRy - p.ry) - 11 * p.vry;

        p.vrx += ax * dt;
        p.vry += ay * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
      }

      // Smoothly crossfade finish uniform (~200ms)
      const finishAlpha = 1 - Math.exp(-dt * 12);
      p.finishCurrent += (foilTargetRef.current - p.finishCurrent) * finishAlpha;

      cardEl.style.setProperty("--rx", `${p.rx.toFixed(2)}deg`);
      cardEl.style.setProperty("--ry", `${p.ry.toFixed(2)}deg`);

      const radX = (p.rx * Math.PI) / 180;
      const radY = (p.ry * Math.PI) / 180;
      const facingSign = Math.cos(radY) >= 0 ? 1 : -1;
      cardEl.dataset.side = facingSign >= 0 ? "front" : "back";

      if (gl && program && canvasEl) {
        resizeCanvas();
        const tiltX = Math.sin(radY) * facingSign;
        const tiltY = Math.sin(radX);

        gl.useProgram(program);
        gl.uniform2f(uTiltLoc, tiltX, tiltY);
        gl.uniform1f(uFinishLoc, p.finishCurrent);
        gl.uniform1f(uTimeLoc, reducedRef.current ? 0 : sec);
        gl.uniform2f(uResLoc, canvasEl.width, canvasEl.height);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    if (p.dragging) {
      const dx = e.clientX - p.lastPointerX;
      if (Math.abs(e.clientX - p.dragStartX) > 4) {
        p.dragMoved = true;
      }
      p.lastPointerX = e.clientX;
      p.ry += dx * 0.55;
      p.dragVelY = (dx * 0.55) / 0.016;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    p.hoverActive = true;
    p.hoverRx = -ny * 17;
    p.hoverRy = nx * 22;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    p.dragging = true;
    p.dragMoved = false;
    p.dragStartX = e.clientX;
    p.lastPointerX = e.clientX;
    p.dragVelY = 0;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (!p.dragMoved) {
      flipCard();
      return;
    }

    // Release carries drag velocity to nearest face (flick spins over, slow drag settles back)
    const projectedY = p.ry + p.dragVelY * 0.14;
    const nearestHalfTurns = Math.round(projectedY / 180);
    p.targetFlipY = nearestHalfTurns * 180;
    p.vry = p.dragVelY;
    const nextBack = Math.abs(nearestHalfTurns % 2) === 1;
    setIsBack(nextBack);
  };

  const handlePointerLeave = () => {
    const p = physicsRef.current;
    p.hoverActive = false;
    p.hoverRx = 0;
    p.hoverRy = 0;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const p = physicsRef.current;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      flipCard();
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      p.keyRy = Math.max(-22, p.keyRy - 6);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      p.keyRy = Math.min(22, p.keyRy + 6);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      p.keyRx = Math.min(17, p.keyRx + 5);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      p.keyRx = Math.max(-17, p.keyRx - 5);
    }
  };

  return (
    <div
      ref={stageRef}
      data-foil={foil}
      className={cn("ww-holo-stage relative flex flex-col items-center gap-3", className)}
    >
      {/* Wide radial glow + blurred ellipse underneath, crossfading over 700ms via @property --holo-glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 -z-10 rounded-full opacity-45 blur-3xl"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, var(--holo-glow), transparent 68%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-5 left-1/2 -z-10 h-10 w-4/5 -translate-x-1/2 rounded-full opacity-60 blur-2xl"
        style={{
          background: "var(--holo-glow)",
        }}
      />

      {/* Neon Lime backdrop shadow card matching WattWise blueprint */}
      <div className="ww-holo-perspective relative w-full max-w-[340px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-3 -right-3 h-full w-full rounded-[22px] bg-[#CDF22B]"
        />

        <button
          ref={cardRef}
          type="button"
          data-side={isBack ? "back" : "front"}
          aria-pressed={isBack}
          aria-label="WattWise 3D holographic telemetry card. Drag horizontally to spin, press Enter or click to flip between front telemetry and back verification pass, or use arrow keys to tilt."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onKeyDown={handleKeyDown}
          className="ww-holo-card relative block aspect-[5/7] w-full cursor-grab rounded-[22px] text-left active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CDF22B]"
        >
          {/* FRONT FACE */}
          <div
            className={cn(
              "ww-holo-face ww-holo-face-front absolute inset-0 overflow-hidden rounded-[22px] border border-white/15 bg-[#08090B] shadow-2xl",
              !webglReady &&
                "bg-[conic-gradient(from_130deg_at_70%_25%,#08090b,#182442,#2a3b68,#101726,#08090b)]",
            )}
          >
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-0 h-full w-full",
                !webglReady && "hidden",
              )}
            />

            {/* Crisp white/lime real DOM telemetry overlay — never foil-masked */}
            <div className="relative z-10 flex h-full flex-col justify-between p-5">
              <div className="flex items-center justify-between font-mono text-[10px] text-[#EEF0F8]/90">
                <span>{headerLeft}</span>
                <span className="font-semibold text-[#CDF22B]">
                  {headerRight}
                </span>
              </div>

              <div className="my-auto flex items-center justify-center">
                <svg
                  viewBox="0 0 180 180"
                  className="h-44 w-44"
                  role="img"
                  aria-label="WattWise energy telemetry illustration"
                >
                  <defs>
                    <radialGradient
                      id="ivoryGridGlow"
                      cx="50%"
                      cy="50%"
                      r="50%"
                    >
                      <stop offset="0%" stopColor="#CDF22B" stopOpacity="0.35" />
                      <stop
                        offset="70%"
                        stopColor="#CDF22B"
                        stopOpacity="0.08"
                      />
                      <stop
                        offset="100%"
                        stopColor="#08090B"
                        stopOpacity="0"
                      />
                    </radialGradient>
                    <mask id="outerDashRingMask">
                      <circle
                        cx="90"
                        cy="90"
                        r="74"
                        fill="none"
                        stroke="white"
                        strokeWidth="5"
                        pathLength={100}
                        strokeDasharray="100"
                        strokeDashoffset={(100 * (1 - ringOuter)).toFixed(1)}
                        transform="rotate(-90 90 90)"
                      />
                    </mask>
                  </defs>
                  <circle
                    cx="90"
                    cy="90"
                    r="82"
                    fill="url(#ivoryGridGlow)"
                    fillOpacity={isComplete ? 1 : boltFill}
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="74"
                    fill="none"
                    stroke="#CDF22B"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    mask={isComplete ? undefined : "url(#outerDashRingMask)"}
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="54"
                    fill="none"
                    stroke="#FAF8F3"
                    strokeOpacity="0.22"
                    strokeWidth="1"
                    pathLength={100}
                    strokeDasharray={isComplete ? undefined : "100"}
                    strokeDashoffset={
                      isComplete
                        ? undefined
                        : (100 * (1 - ringMid)).toFixed(1)
                    }
                    transform="rotate(-90 90 90)"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="34"
                    fill="none"
                    stroke="#CDF22B"
                    strokeWidth="1.5"
                    pathLength={100}
                    strokeDasharray={isComplete ? undefined : "100"}
                    strokeDashoffset={
                      isComplete
                        ? undefined
                        : (100 * (1 - ringInner)).toFixed(1)
                    }
                    transform="rotate(90 90 90)"
                  />
                  <path
                    d="M98 44 L66 96 H89 L81 136 L114 84 H91 L98 44 Z"
                    fill="#CDF22B"
                    fillOpacity={isComplete ? 1 : boltFill}
                    stroke="#FAF8F3"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                    pathLength={100}
                    strokeDasharray={isComplete ? undefined : "100"}
                    strokeDashoffset={
                      isComplete
                        ? undefined
                        : (100 * (1 - boltStroke)).toFixed(1)
                    }
                  />
                </svg>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-white/15 pt-3 font-mono text-[10px]">
                <div>
                  <span className="text-[#EEF0F8]/70">{dailyLabel}</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#EEF0F8]">
                    {dailyValue}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[#EEF0F8]/70">{anomalyLabel}</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#CDF22B]">
                    {anomalyValue}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* BACK FACE */}
          <div className="ww-holo-face ww-holo-face-back absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[22px] border border-white/15 bg-[#08090B] p-5 text-[#EEF0F8] shadow-2xl">
            <div className="flex items-center justify-between font-mono text-[10px] text-[#EEF0F8]/80">
              <span>WATTWISE TELEMETRY PASS</span>
              <span className="text-[#CDF22B]">No. 0412</span>
            </div>

            <div className="space-y-3 font-mono text-[11px] leading-relaxed text-[#EEF0F8]/80">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#EEF0F8]">
                Deterministic Verification Seal
              </p>
              <p>
                Verified meter ledger · Daily kWh normalization · Zero
                unconfirmed extraction figures enter analytics or forecasts.
              </p>
              <div className="grid grid-cols-2 gap-2 border-y border-white/15 py-2.5 text-[10px]">
                <div>
                  <span className="text-[#EEF0F8]/60">ENGINE</span>
                  <p className="font-semibold text-[#EEF0F8]">6-LAYER v1.0</p>
                </div>
                <div className="text-right">
                  <span className="text-[#EEF0F8]/60">ISOLATION</span>
                  <p className="font-semibold text-[#CDF22B]">STRICT RLS</p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                aria-hidden="true"
                className="ww-holo-barcode h-9 w-full rounded opacity-90"
              />
              <p className="text-center font-mono text-[9px] tracking-[0.26em] text-[#EEF0F8]/65">
                WW-247-0412-TELEMETRY
              </p>
            </div>
          </div>
        </button>
      </div>

      {/* Compact 3-way Foil switch (Prism / Aurora / Gold) with CSS :has() spring thumb */}
      <fieldset
        aria-label="Foil"
        className="flex items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--ww-surface)]/90 px-3 py-1.5 shadow-sm backdrop-blur-md"
      >
        <legend className="sr-only">Foil</legend>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ww-text-muted)]">
          Foil
        </span>
        <div
          role="radiogroup"
          aria-label="Foil finish"
          className="ww-foil-switch rounded-full border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-0.5"
        >
          <span aria-hidden="true" className="ww-foil-thumb" />
          {FOIL_OPTIONS.map((opt) => {
            const checked = foil === opt.id;
            return (
              <label
                key={opt.id}
                className={cn(
                  "relative z-10 flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold transition-colors",
                  checked
                    ? "text-[var(--ww-text)]"
                    : "text-[var(--ww-text-muted)] hover:text-[var(--ww-text)]",
                )}
              >
                <input
                  type="radio"
                  name="ww-card-foil"
                  value={opt.id}
                  checked={checked}
                  onChange={() => setFoil(opt.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: opt.dotColor }}
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
