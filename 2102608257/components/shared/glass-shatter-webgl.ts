import type { CapturedViewportTexture } from "@/components/shared/glass-shatter-capture";
import type {
  ShatterConfig,
  ShatterFragment,
  SpiderwebFracture,
} from "@/components/shared/glass-shatter-geometry";

const BASE_GRAVITY_PX_S2 = 1780;

const VERTEX_SHADER_SOURCE = `
  attribute vec3 a_pos;
  attribute vec3 a_normal;
  attribute vec2 a_uv;
  attribute float a_face;

  uniform mat4 u_proj;
  uniform mat4 u_model;

  varying vec2 v_uv;
  varying vec3 v_normal;
  varying vec3 v_worldPos;
  varying float v_face;

  void main() {
    vec4 worldPos = u_model * vec4(a_pos, 1.0);
    v_worldPos = worldPos.xyz;
    v_normal = normalize(mat3(u_model) * a_normal);
    v_uv = a_uv;
    v_face = a_face;
    gl_Position = u_proj * worldPos;
  }
`;

const FRAGMENT_SHADER_SOURCE = `
  precision mediump float;

  uniform sampler2D u_tex;
  uniform vec3 u_cameraPos;
  uniform float u_alpha;
  uniform float u_reflectionStrength;
  uniform float u_nearBlur;

  varying vec2 v_uv;
  varying vec3 v_normal;
  varying vec3 v_worldPos;
  varying float v_face;

  vec4 sampleStudioTexture(vec2 uv, float blurAmount) {
    vec4 center = texture2D(u_tex, uv);
    if (blurAmount <= 0.01) {
      return center;
    }
    vec2 d = vec2(0.0024 * blurAmount);
    vec4 soft = center * 0.44
      + texture2D(u_tex, clamp(uv + vec2(d.x, 0.0), 0.0, 1.0)) * 0.14
      + texture2D(u_tex, clamp(uv - vec2(d.x, 0.0), 0.0, 1.0)) * 0.14
      + texture2D(u_tex, clamp(uv + vec2(0.0, d.y), 0.0, 1.0)) * 0.14
      + texture2D(u_tex, clamp(uv - vec2(0.0, d.y), 0.0, 1.0)) * 0.14;
    return mix(center, soft, clamp(blurAmount, 0.0, 0.85));
  }

  void main() {
    vec4 tex = sampleStudioTexture(v_uv, u_nearBlur);
    vec3 N = normalize(v_normal);
    vec3 V = normalize(u_cameraPos - v_worldPos);

    // Broad dark-studio soft white overhead light + cool secondary fill
    vec3 L1 = normalize(vec3(0.32, 0.72, 0.74));
    vec3 L2 = normalize(vec3(-0.56, -0.22, 0.78));

    float nDotL1 = max(dot(N, L1), 0.0);
    float nDotL2 = max(dot(N, L2), 0.0);

    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float specBroad = pow(max(dot(N, H1), 0.0), 26.0);
    float specSharp = pow(max(dot(N, H1), 0.0), 72.0);
    float specRim = pow(max(dot(N, H2), 0.0), 20.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.3);

    float glint = (specBroad * 0.72 + specSharp * 0.65 + specRim * 0.36 + fresnel * 0.52) * u_reflectionStrength;
    vec3 studioSilver = vec3(0.92, 0.95, 0.99);

    vec3 outColor;
    float outAlpha = u_alpha;

    if (v_face < 0.5) {
      // Front face: preserves outgoing webpage colors cleanly while catching brief silver highlights
      vec3 baseFront = tex.rgb * (0.93 + 0.08 * nDotL1 + 0.04 * nDotL2);
      outColor = mix(baseFront, studioSilver, clamp(glint * 0.78, 0.0, 0.88));
    } else if (v_face < 1.5) {
      // Reverse face: subtly darkened cool-reflective backside
      vec3 baseBack = tex.rgb * 0.44 + vec3(0.06, 0.075, 0.098);
      outColor = mix(baseBack, studioSilver, clamp(glint * 0.92, 0.0, 0.9));
    } else {
      // Thin cut-glass edges: cool silver with subtle studio glint
      vec3 edgeBase = vec3(0.56, 0.63, 0.72) + vec3(0.28, 0.31, 0.36) * nDotL1;
      outColor = mix(edgeBase, studioSilver, clamp(specBroad * 0.75 + fresnel * 0.72, 0.0, 0.94));
      outAlpha = u_alpha * 0.92;
    }

    gl_FragColor = vec4(outColor, outAlpha);
  }
`;

interface FragmentDrawSlice {
  startVertex: number;
  vertexCount: number;
  fragment: ShatterFragment;
}

export interface ShatterRendererHandle {
  mode: "webgl" | "canvas2d";
  renderFrame: (elapsedMs: number) => boolean;
  dispose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function buildPerspectiveMatrix(
  out: Float32Array,
  fovRad: number,
  aspect: number,
  near: number,
  far: number,
): void {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
}

function writeModelMatrix(
  out: Float32Array,
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number,
): void {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  out[0] = cy * cz;
  out[1] = cy * sz;
  out[2] = -sy;
  out[3] = 0;

  out[4] = sx * sy * cz - cx * sz;
  out[5] = sx * sy * sz + cx * cz;
  out[6] = sx * cy;
  out[7] = 0;

  out[8] = cx * sy * cz + sx * sz;
  out[9] = cx * sy * sz - sx * cz;
  out[10] = cx * cy;
  out[11] = 0;

  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
}

/**
 * Evaluates a fragment's slow-motion dilated trajectory, curved momentum,
 * subtle air drag, perspective exit bounds, and optical camera proximity.
 */
function evaluateFragmentState(
  frag: ShatterFragment,
  elapsedMs: number,
  fallStartMs: number,
  config: ShatterConfig,
  camZ: number,
  tanHalfFov: number,
  vh: number,
  vw: number,
): {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  alpha: number;
  nearBlur: number;
} {
  const [x0, y0, z0] = frag.initialPosition;
  if (elapsedMs <= frag.releaseTimeMs) {
    return {
      visible: true,
      x: x0,
      y: y0,
      z: z0,
      rx: frag.initialRotation[0],
      ry: frag.initialRotation[1],
      rz: frag.initialRotation[2],
      alpha: 1,
      nearBlur: 0,
    };
  }

  const localWallMs = elapsedMs - frag.releaseTimeMs;
  if (localWallMs >= frag.lifetimeMs) {
    return {
      visible: false,
      x: x0,
      y: y0,
      z: z0,
      rx: 0,
      ry: 0,
      rz: 0,
      alpha: 0,
      nearBlur: 0,
    };
  }

  // Phase 2 (elapsedMs <= fallStartMs): slow-motion outward separation with ZERO gravity
  // Phase 3 (elapsedMs > fallStartMs): activate original gravity & falling speed
  const tRaw = localWallMs / 1000;
  const shatterScale = clamp(config.shatterSpeed, 0.1, 2.0);
  const fallScale = clamp(config.fallSpeed, 0.1, 2.5);
  const tShatter = tRaw * shatterScale;
  const tFall =
    elapsedMs > fallStartMs
      ? ((elapsedMs - fallStartMs) / 1000) * fallScale
      : 0;

  const dragK = clamp(config.airResistance, 0, 0.45);
  const shatterDecay =
    dragK > 0.001
      ? (1 - Math.exp(-dragK * 2.2 * tShatter)) / (dragK * 2.2)
      : tShatter;

  const x = x0 + frag.velocity[0] * shatterDecay;

  // Original gravity & falling acceleration (0 during Phase 2 suspension, active in Phase 3)
  const gEffective = BASE_GRAVITY_PX_S2 * config.gravityStrength * frag.gravityScale;
  const fallAccelerationBoost = 0.65 + 0.55 * clamp(tFall / 1.4, 0, 1);
  const y =
    y0 +
    frag.velocity[1] * shatterDecay -
    0.5 * gEffective * fallAccelerationBoost * tFall * tFall;

  // Genuine 3D forward motion toward camera during separation; capped safely ahead of near plane
  const rawZ = z0 + frag.velocity[2] * shatterDecay;
  const z = Math.min(camZ * 0.66, rawZ);

  // Slow initial 3D rotation during Phase 2 breakup, blending smoothly toward natural fall tumble in Phase 3
  const rotBlend =
    elapsedMs > fallStartMs
      ? 0.5 - 0.5 * Math.cos(Math.PI * clamp((elapsedMs - fallStartMs) / 900, 0, 1))
      : 0;
  const effectiveRotTime =
    tRaw * (shatterScale + (fallScale - shatterScale) * rotBlend * 0.72);
  const damp = frag.angularDamping;
  const rotTime =
    damp > 0.001
      ? ((1 - Math.exp(-damp * 1.4 * effectiveRotTime)) / (damp * 1.4)) * 0.7 +
        effectiveRotTime * 0.3
      : effectiveRotTime;
  const rx = frag.initialRotation[0] + frag.angularVelocity[0] * rotTime;
  const ry = frag.initialRotation[1] + frag.angularVelocity[1] * rotTime;
  const rz = frag.initialRotation[2] + frag.angularVelocity[2] * rotTime;

  // Only fade subtly near the end of lifetime; primarily let shards fall naturally below viewport
  const lifeProgress = localWallMs / frag.lifetimeMs;
  const alpha =
    lifeProgress < 0.88 ? 1 : clamp(1 - (lifeProgress - 0.88) / 0.12, 0, 1);

  // Depth-aware bottom exit frustum check so shards clear completely before cleanup
  const depthFromCam = Math.max(40, camZ - z);
  const frustumHalfH = depthFromCam * tanHalfFov;
  const frustumHalfW = frustumHalfH * (vw / Math.max(1, vh));
  const margin = frag.boundingRadius + 36;

  if (y < -frustumHalfH - margin || Math.abs(x) > frustumHalfW + margin) {
    return {
      visible: false,
      x,
      y,
      z,
      rx,
      ry,
      rz,
      alpha: 0,
      nearBlur: 0,
    };
  }

  // Subtle near-camera soft lens blur ONLY when a hero shard approaches very close to viewer
  const camProximity = clamp(z / camZ, 0, 1);
  const nearBlur = camProximity > 0.36 ? clamp((camProximity - 0.36) / 0.3, 0, 0.85) : 0;

  return {
    visible: alpha > 0.01,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    alpha,
    nearBlur,
  };
}

/**
 * Draws progressive spiderweb cracks on the companion 2D `<canvas>` over Phases 1-3,
 * hiding cracks inside any crater zones whose surrounding shards have already detached.
 */
function renderCrackOverlay(
  ctx: CanvasRenderingContext2D | null,
  fracture: SpiderwebFracture,
  elapsedMs: number,
  config: ShatterConfig,
  isLightTheme: boolean,
  clearFirst = true,
): void {
  if (!ctx) return;
  const { width, height } = fracture.viewport;
  if (clearFirst) {
    ctx.clearRect(0, 0, width, height);
  }

  const maxCrackLife =
    config.fracturePropagationDuration +
    config.localCrackGrowthDuration +
    config.shatterReleaseDelay +
    380;
  if (elapsedMs >= maxCrackLife) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Immediate impact mark at exact click coordinates (0-80ms sharp burst, settling cleanly)
  if (elapsedMs < 240) {
    const impactFade = 1 - clamp(elapsedMs / 240, 0, 1);
    const r = 8 + easeOutCubic(clamp(elapsedMs / 80, 0, 1)) * 18;
    const grad = ctx.createRadialGradient(
      fracture.origin.x,
      fracture.origin.y,
      0,
      fracture.origin.x,
      fracture.origin.y,
      r,
    );
    grad.addColorStop(
      0,
      isLightTheme
        ? `rgba(255, 255, 255, ${0.88 * impactFade})`
        : `rgba(248, 250, 252, ${0.94 * impactFade})`,
    );
    grad.addColorStop(
      0.45,
      isLightTheme
        ? `rgba(100, 116, 139, ${0.34 * impactFade})`
        : `rgba(203, 213, 225, ${0.34 * impactFade})`,
    );
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fracture.origin.x, fracture.origin.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const seg of fracture.cracks) {
    if (elapsedMs <= seg.startTimeMs) continue;

    let releaseFade = 1;
    if (elapsedMs >= seg.releaseTimeMs) {
      releaseFade = 1 - clamp((elapsedMs - seg.releaseTimeMs) / 90, 0, 1);
      if (releaseFade <= 0.02) continue;
    }

    const segT = clamp(
      (elapsedMs - seg.startTimeMs) / Math.max(20, seg.growthDurationMs),
      0,
      1,
    );
    const ex = seg.x1 + (seg.x2 - seg.x1) * segT;
    const ey = seg.y1 + (seg.y2 - seg.y1) * segT;
    const alpha = seg.opacity * releaseFade;

    if (seg.hasDepthShadow) {
      ctx.strokeStyle = isLightTheme
        ? `rgba(15, 23, 42, ${alpha * 0.22})`
        : `rgba(2, 4, 8, ${alpha * 0.56})`;
      ctx.lineWidth = seg.width + 0.85;
      ctx.beginPath();
      ctx.moveTo(seg.x1 + 0.85, seg.y1 + 0.85);
      ctx.lineTo(ex + 0.85, ey + 0.85);
      ctx.stroke();
    }

    ctx.strokeStyle = isLightTheme
      ? `rgba(71, 85, 105, ${alpha * 0.72})`
      : `rgba(226, 234, 244, ${alpha * 0.88})`;
    ctx.lineWidth = seg.width;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    if (isLightTheme) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.56})`;
      ctx.lineWidth = Math.max(0.4, seg.width * 0.52);
      ctx.beginPath();
      ctx.moveTo(seg.x1 - 0.5, seg.y1 - 0.5);
      ctx.lineTo(ex - 0.5, ey - 0.5);
      ctx.stroke();
    }

    // Subtle advancing crack-tip glint while the crack is actively growing
    if (segT > 0.05 && segT < 0.98 && seg.isStructural) {
      ctx.fillStyle = isLightTheme
        ? `rgba(255, 255, 255, ${0.72 * releaseFade})`
        : `rgba(248, 250, 252, ${0.88 * releaseFade})`;
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(0.9, seg.width * 0.85), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function buildExtrudedGeometryBuffer(
  fracture: SpiderwebFracture,
  thicknessPx: number,
): {
  bufferData: Float32Array;
  slices: FragmentDrawSlice[];
} {
  const halfT = clamp(thicknessPx, 0.8, 4.0) * 0.5;
  const floatsPerVertex = 9;

  let totalVertices = 0;
  for (const frag of fracture.fragments) {
    const n = frag.vertices.length;
    totalVertices += (n - 2) * 3 * 2 + n * 6;
  }

  const data = new Float32Array(totalVertices * floatsPerVertex);
  const slices: FragmentDrawSlice[] = [];
  let cursor = 0;

  const pushVertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    faceType: number,
  ) => {
    const base = cursor * floatsPerVertex;
    data[base] = x;
    data[base + 1] = y;
    data[base + 2] = z;
    data[base + 3] = nx;
    data[base + 4] = ny;
    data[base + 5] = nz;
    data[base + 6] = u;
    data[base + 7] = v;
    data[base + 8] = faceType;
    cursor++;
  };

  for (const frag of fracture.fragments) {
    const startVertex = cursor;
    const n = frag.vertices.length;
    const cx = frag.centroid.x;
    const cy = frag.centroid.y;

    const lx = (i: number) => frag.vertices[i].x - cx;
    const ly = (i: number) => cy - frag.vertices[i].y;

    for (let i = 1; i < n - 1; i++) {
      for (const idx of [0, i, i + 1]) {
        pushVertex(
          lx(idx),
          ly(idx),
          halfT,
          0,
          0,
          1,
          frag.uvs[idx].x,
          frag.uvs[idx].y,
          0,
        );
      }
    }

    for (let i = 1; i < n - 1; i++) {
      for (const idx of [0, i + 1, i]) {
        pushVertex(
          lx(idx),
          ly(idx),
          -halfT,
          0,
          0,
          -1,
          frag.uvs[idx].x,
          frag.uvs[idx].y,
          1,
        );
      }
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = lx(i);
      const y1 = ly(i);
      const x2 = lx(j);
      const y2 = ly(j);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const enx = dy / len;
      const eny = -dx / len;
      const u1 = frag.uvs[i].x;
      const v1 = frag.uvs[i].y;
      const u2 = frag.uvs[j].x;
      const v2 = frag.uvs[j].y;

      pushVertex(x1, y1, halfT, enx, eny, 0, u1, v1, 2);
      pushVertex(x1, y1, -halfT, enx, eny, 0, u1, v1, 2);
      pushVertex(x2, y2, halfT, enx, eny, 0, u2, v2, 2);

      pushVertex(x2, y2, halfT, enx, eny, 0, u2, v2, 2);
      pushVertex(x1, y1, -halfT, enx, eny, 0, u1, v1, 2);
      pushVertex(x2, y2, -halfT, enx, eny, 0, u2, v2, 2);
    }

    slices.push({
      startVertex,
      vertexCount: cursor - startVertex,
      fragment: frag,
    });
  }

  return { bufferData: data, slices };
}

function createCanvas2DFallbackRenderer(
  webglCanvas: HTMLCanvasElement,
  crackCanvas: HTMLCanvasElement,
  captured: CapturedViewportTexture,
  fracture: SpiderwebFracture,
  config: ShatterConfig,
): ShatterRendererHandle {
  webglCanvas.style.display = "none";
  const ctx = crackCanvas.getContext("2d");
  const vw = fracture.viewport.width;
  const vh = fracture.viewport.height;
  const dpr = captured.dpr;

  crackCanvas.width = Math.max(1, Math.round(vw * dpr));
  crackCanvas.height = Math.max(1, Math.round(vh * dpr));

  const fovRad = (42 * Math.PI) / 180;
  const tanHalfFov = Math.tan(fovRad * 0.5);
  const camZ = (vh * 0.5) / tanHalfFov;

  return {
    mode: "canvas2d",
    renderFrame(elapsedMs: number): boolean {
      if (!ctx) return elapsedMs < config.totalDuration;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      let anyVisible = false;
      for (const frag of fracture.fragments) {
        const state = evaluateFragmentState(
          frag,
          elapsedMs,
          fracture.fallStartMs,
          config,
          camZ,
          tanHalfFov,
          vh,
          vw,
        );
        if (!state.visible) continue;
        anyVisible = true;

        const scale = camZ / Math.max(40, camZ - state.z);
        const screenX = vw * 0.5 + state.x;
        const screenY = vh * 0.5 - state.y;

        ctx.save();
        ctx.globalAlpha = state.alpha;
        ctx.translate(screenX, screenY);
        ctx.scale(
          scale * Math.max(0.24, Math.cos(state.ry)),
          scale * Math.max(0.24, Math.cos(state.rx)),
        );
        ctx.rotate(-state.rz);

        ctx.beginPath();
        for (let i = 0; i < frag.vertices.length; i++) {
          const lx = frag.vertices[i].x - frag.centroid.x;
          const ly = frag.vertices[i].y - frag.centroid.y;
          if (i === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        }
        ctx.closePath();

        ctx.save();
        ctx.clip();
        try {
          ctx.drawImage(
            captured.canvas,
            -frag.centroid.x,
            -frag.centroid.y,
            vw,
            vh,
          );
        } catch {
          ctx.fillStyle = captured.isLightTheme ? "#faf8f3" : "#08090b";
          ctx.fill();
        }

        const tiltAmount = Math.min(
          1,
          (Math.abs(Math.sin(state.rx)) + Math.abs(Math.sin(state.ry))) * 0.55,
        );
        if (tiltAmount > 0.08) {
          ctx.fillStyle = `rgba(255, 255, 255, ${tiltAmount * 0.34 * config.reflectionStrength})`;
          ctx.fill();
        }
        ctx.restore();

        ctx.strokeStyle = captured.isLightTheme
          ? "rgba(148, 163, 184, 0.72)"
          : "rgba(226, 232, 240, 0.58)";
        ctx.lineWidth = Math.max(1, config.edgeThickness * 0.7);
        ctx.stroke();
        ctx.restore();
      }

      renderCrackOverlay(
        ctx,
        fracture,
        elapsedMs,
        config,
        captured.isLightTheme,
        false,
      );
      ctx.restore();
      return anyVisible;
    },
    dispose() {
      if (ctx) {
        ctx.clearRect(0, 0, crackCanvas.width, crackCanvas.height);
      }
    },
  };
}

/**
 * Creates a cinematic slow-motion WebGL 3D extruded-glass prism renderer
 * (with cool silver cracks and near-camera soft focus) and falls back gracefully
 * to a 2D clipped-polygon renderer if WebGL is unavailable.
 */
export function createGlassShatterRenderer(
  webglCanvas: HTMLCanvasElement,
  crackCanvas: HTMLCanvasElement,
  captured: CapturedViewportTexture,
  fracture: SpiderwebFracture,
  config: ShatterConfig,
): ShatterRendererHandle {
  const vw = fracture.viewport.width;
  const vh = fracture.viewport.height;
  const dpr = captured.dpr;

  crackCanvas.width = Math.max(1, Math.round(vw * dpr));
  crackCanvas.height = Math.max(1, Math.round(vh * dpr));
  const crackCtx = crackCanvas.getContext("2d");

  let gl: WebGLRenderingContext | null = null;
  try {
    gl = webglCanvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    gl = null;
  }

  if (!gl) {
    return createCanvas2DFallbackRenderer(
      webglCanvas,
      crackCanvas,
      captured,
      fracture,
      config,
    );
  }

  webglCanvas.width = Math.max(1, Math.round(vw * dpr));
  webglCanvas.height = Math.max(1, Math.round(vh * dpr));

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const program = vs && fs ? gl.createProgram() : null;

  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (program) gl.deleteProgram(program);
    return createCanvas2DFallbackRenderer(
      webglCanvas,
      crackCanvas,
      captured,
      fracture,
      config,
    );
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    return createCanvas2DFallbackRenderer(
      webglCanvas,
      crackCanvas,
      captured,
      fracture,
      config,
    );
  }

  gl.useProgram(program);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    captured.canvas,
  );

  const { bufferData, slices } = buildExtrudedGeometryBuffer(
    fracture,
    config.edgeThickness,
  );
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, bufferData, gl.STATIC_DRAW);

  const stride = 9 * 4;
  const aPos = gl.getAttribLocation(program, "a_pos");
  const aNormal = gl.getAttribLocation(program, "a_normal");
  const aUv = gl.getAttribLocation(program, "a_uv");
  const aFace = gl.getAttribLocation(program, "a_face");

  if (aPos >= 0) {
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
  }
  if (aNormal >= 0) {
    gl.enableVertexAttribArray(aNormal);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, stride, 3 * 4);
  }
  if (aUv >= 0) {
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, stride, 6 * 4);
  }
  if (aFace >= 0) {
    gl.enableVertexAttribArray(aFace);
    gl.vertexAttribPointer(aFace, 1, gl.FLOAT, false, stride, 8 * 4);
  }

  const uProj = gl.getUniformLocation(program, "u_proj");
  const uModel = gl.getUniformLocation(program, "u_model");
  const uCameraPos = gl.getUniformLocation(program, "u_cameraPos");
  const uAlpha = gl.getUniformLocation(program, "u_alpha");
  const uReflection = gl.getUniformLocation(program, "u_reflectionStrength");
  const uNearBlur = gl.getUniformLocation(program, "u_nearBlur");
  const uTex = gl.getUniformLocation(program, "u_tex");

  const fovRad = (42 * Math.PI) / 180;
  const tanHalfFov = Math.tan(fovRad * 0.5);
  const aspect = vw / Math.max(1, vh);
  const camZ = (vh * 0.5) / tanHalfFov;

  const projMatrix = new Float32Array(16);
  const modelMatrix = new Float32Array(16);
  buildPerspectiveMatrix(projMatrix, fovRad, aspect, 10, camZ * 4.5);

  gl.viewport(0, 0, webglCanvas.width, webglCanvas.height);
  gl.uniformMatrix4fv(uProj, false, projMatrix);
  gl.uniform3f(uCameraPos, 0, 0, 0);
  gl.uniform1f(uReflection, config.reflectionStrength);
  gl.uniform1f(uNearBlur, 0);
  gl.uniform1i(uTex, 0);

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let disposed = false;

  return {
    mode: "webgl",
    renderFrame(elapsedMs: number): boolean {
      if (disposed || !gl) return false;

      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let anyVisible = false;

      for (const slice of slices) {
        const state = evaluateFragmentState(
          slice.fragment,
          elapsedMs,
          fracture.fallStartMs,
          config,
          camZ,
          tanHalfFov,
          vh,
          vw,
        );
        if (!state.visible) continue;
        anyVisible = true;

        writeModelMatrix(
          modelMatrix,
          state.x,
          state.y,
          state.z - camZ,
          state.rx,
          state.ry,
          state.rz,
        );

        gl.uniformMatrix4fv(uModel, false, modelMatrix);
        gl.uniform1f(uAlpha, state.alpha);
        gl.uniform1f(uNearBlur, state.nearBlur);
        gl.drawArrays(gl.TRIANGLES, slice.startVertex, slice.vertexCount);
      }

      if (crackCtx) {
        crackCtx.save();
        crackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderCrackOverlay(
          crackCtx,
          fracture,
          elapsedMs,
          config,
          captured.isLightTheme,
          true,
        );
        crackCtx.restore();
      }

      return anyVisible;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (gl) {
        if (vbo) gl.deleteBuffer(vbo);
        if (texture) gl.deleteTexture(texture);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
      if (crackCtx) {
        crackCtx.clearRect(0, 0, crackCanvas.width, crackCanvas.height);
      }
    },
  };
}
