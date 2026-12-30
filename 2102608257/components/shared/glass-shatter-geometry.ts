export interface Point2D {
  x: number;
  y: number;
}

export type ShatterPreset = "cinematic" | "fast";

export type MobileQuality = "auto" | "low" | "medium" | "high";

export interface ShatterConfig {
  /** Preset baseline ('cinematic' ~3400ms slow-motion, 'fast' ~1150ms) */
  preset: ShatterPreset;
  /** Total cinematic transition duration in ms */
  totalDuration: number;
  /** Alias for totalDuration for backward-compatible callers */
  duration: number;
  /** Duration over which spiderweb cracks expand across the glass (ms) */
  crackDuration: number;
  /** Time for the fracture front to propagate from click impact to the farthest viewport corner (ms) */
  fracturePropagationDuration: number;
  /** Duration for an individual crack segment to grow from 0% to 100% length (ms) */
  localCrackGrowthDuration: number;
  /** Delay after the crack front reaches a region before its glass fragments detach (ms) */
  shatterReleaseDelay: number;
  /** Brief zero-gravity suspension hold after the entire pane has shattered before falling starts (ms) */
  suspensionDuration: number;
  /** Delay after click before center splinters start detaching (ms) */
  breakupStart: number;
  /** Alias for breakupStart */
  breakupDelay: number;
  /** Outward release wave window for mid & outer shards (ms) */
  releaseWindow: number;
  /** Intensity of middle slow-motion time dilation (0 = linear, 0.55 = lush slow-mo, max 0.85) */
  slowMotionStrength: number;
  /** Independent speed multiplier for shattering, separation, and outward movement (0.35 = slow-mo breakup) */
  shatterSpeed: number;
  /** Independent speed multiplier for gravity and falling physics (1.0 = original natural fall) */
  fallSpeed: number;
  /** Downward gravity scale factor (0.75 = ~1420 px/s^2 weighted fall) */
  gravityStrength: number;
  /** Forward +Z depth impulse strength toward camera lens */
  forwardDepthStrength: number;
  /** 3D angular velocity intensity multiplier */
  rotationStrength: number;
  /** Smooth lateral & depth air drag coefficient (0..0.4) */
  airResistance: number;
  /** Broad studio white/silver highlight & Fresnel reflection intensity */
  reflectionStrength: number;
  /** Target fragment budget on desktop */
  fragmentCount: number;
  /** Physical cut-glass bevel thickness in CSS px */
  edgeThickness: number;
  /** Variation between small central splinters and large outer pieces */
  sizeDistribution: number;
  /** Density multiplier for tiny central splinters around impact */
  centerDensity: number;
  /** Number of primary radial fracture lines from click origin */
  radialCrackCount: number;
  /** Secondary hairline branching density (0..1) */
  branchingAmount: number;
  /** Outward explosion strength multiplier */
  shatterStrength: number;
  /** Deterministic PRNG seed; defaults to random per click */
  seed?: number;
  /** Responsive fragment count scaling on smaller viewports */
  mobileQuality: MobileQuality;
}

export const SHATTER_PRESETS: Record<ShatterPreset, Partial<ShatterConfig>> = {
  cinematic: {
    preset: "cinematic",
    totalDuration: 4600,
    duration: 4600,
    crackDuration: 1000,
    fracturePropagationDuration: 1000,
    localCrackGrowthDuration: 180,
    shatterReleaseDelay: 80,
    suspensionDuration: 280,
    breakupStart: 250,
    breakupDelay: 250,
    releaseWindow: 1200,
    slowMotionStrength: 0.55,
    shatterSpeed: 0.35,
    fallSpeed: 1.0,
    gravityStrength: 0.75,
    forwardDepthStrength: 1.2,
    rotationStrength: 0.7,
    airResistance: 0.12,
    reflectionStrength: 0.65,
    fragmentCount: 280,
    edgeThickness: 1.5,
    shatterStrength: 1.0,
  },
  fast: {
    preset: "fast",
    totalDuration: 1150,
    duration: 1150,
    crackDuration: 260,
    fracturePropagationDuration: 260,
    localCrackGrowthDuration: 65,
    shatterReleaseDelay: 30,
    suspensionDuration: 80,
    breakupStart: 95,
    breakupDelay: 95,
    releaseWindow: 210,
    slowMotionStrength: 0.15,
    shatterSpeed: 1.0,
    fallSpeed: 1.0,
    gravityStrength: 1.45,
    forwardDepthStrength: 1.15,
    rotationStrength: 1.0,
    airResistance: 0.08,
    reflectionStrength: 0.7,
    fragmentCount: 165,
    edgeThickness: 1.6,
    shatterStrength: 1.15,
  },
};

export const DEFAULT_SHATTER_CONFIG: ShatterConfig = {
  preset: "cinematic",
  totalDuration: 4600,
  duration: 4600,
  crackDuration: 1000,
  fracturePropagationDuration: 1000,
  localCrackGrowthDuration: 180,
  shatterReleaseDelay: 80,
  suspensionDuration: 280,
  breakupStart: 250,
  breakupDelay: 250,
  releaseWindow: 1200,
  slowMotionStrength: 0.55,
  shatterSpeed: 0.35,
  fallSpeed: 1.0,
  gravityStrength: 0.75,
  forwardDepthStrength: 1.2,
  rotationStrength: 0.7,
  airResistance: 0.12,
  reflectionStrength: 0.65,
  fragmentCount: 280,
  edgeThickness: 1.5,
  sizeDistribution: 0.85,
  centerDensity: 1.08,
  radialCrackCount: 22,
  branchingAmount: 0.72,
  shatterStrength: 1.0,
  mobileQuality: "auto",
};

export function resolveShatterConfig(
  overrides?: Partial<ShatterConfig>,
  vw = 1280,
): ShatterConfig {
  const presetName = overrides?.preset ?? DEFAULT_SHATTER_CONFIG.preset;
  const presetValues = SHATTER_PRESETS[presetName] ?? SHATTER_PRESETS.cinematic;

  const resolvedDuration =
    overrides?.totalDuration ??
    overrides?.duration ??
    presetValues.totalDuration ??
    DEFAULT_SHATTER_CONFIG.totalDuration;
  const resolvedBreakup =
    overrides?.breakupStart ??
    overrides?.breakupDelay ??
    presetValues.breakupStart ??
    DEFAULT_SHATTER_CONFIG.breakupStart;

  const merged: ShatterConfig = {
    ...DEFAULT_SHATTER_CONFIG,
    ...presetValues,
    ...overrides,
    totalDuration: resolvedDuration,
    duration: resolvedDuration,
    breakupStart: resolvedBreakup,
    breakupDelay: resolvedBreakup,
  };

  if (!overrides?.fragmentCount) {
    const quality = merged.mobileQuality;
    if (quality === "low" || (quality === "auto" && vw < 640)) {
      merged.fragmentCount = Math.round(merged.fragmentCount * 0.4);
    } else if (quality === "medium" || (quality === "auto" && vw < 1024)) {
      merged.fragmentCount = Math.round(merged.fragmentCount * 0.64);
    }
  }
  if (!overrides?.radialCrackCount) {
    if (vw < 640) {
      merged.radialCrackCount = Math.max(
        10,
        Math.round(merged.radialCrackCount * 0.58),
      );
    } else if (vw < 1024) {
      merged.radialCrackCount = Math.max(
        14,
        Math.round(merged.radialCrackCount * 0.8),
      );
    }
  }

  return merged;
}

export interface ShatterFragment {
  id: number;
  vertices: Point2D[];
  uvs: Point2D[];
  centroid: Point2D;
  /** Maximum visual radius around centroid (px) for conservative frustum exit culling */
  boundingRadius: number;
  initialPosition: [number, number, number];
  initialRotation: [number, number, number];
  area: number;
  mass: number;
  distRatio: number;
  band: number;
  velocity: [number, number, number];
  angularVelocity: [number, number, number];
  angularDamping: number;
  /** Individual downward gravity multiplier for staggered fall speeds */
  gravityScale: number;
  releaseTimeMs: number;
  lifetimeMs: number;
  dirX: number;
  dirY: number;
  isHeroNearShard: boolean;
}

export interface CrackSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  startDistRatio: number;
  endDistRatio: number;
  startTimeMs: number;
  growthDurationMs: number;
  width: number;
  opacity: number;
  isStructural: boolean;
  releaseTimeMs: number;
  hasDepthShadow: boolean;
}

export interface SpiderwebFracture {
  fragments: ShatterFragment[];
  cracks: CrackSegment[];
  origin: Point2D;
  viewport: { width: number; height: number };
  seed: number;
  maxDist: number;
  centralSplinterCount: number;
  /** Global timestamp (ms) when all fragments have shattered + held briefly, and gravity activates */
  fallStartMs: number;
}

export function createPrng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function computeAreaAndCentroid(pts: readonly Point2D[]): {
  area: number;
  centroid: Point2D;
  boundingRadius: number;
} {
  let doubleArea = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const cross = a.x * b.y - b.x * a.y;
    doubleArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  const area = Math.abs(doubleArea) * 0.5;
  let resolvedCentroid: Point2D;
  if (Math.abs(doubleArea) < 1e-4) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    resolvedCentroid = { x: sx / n, y: sy / n };
  } else {
    resolvedCentroid = {
      x: cx / (3 * doubleArea),
      y: cy / (3 * doubleArea),
    };
  }

  let maxR = 0;
  for (const p of pts) {
    const d = Math.hypot(p.x - resolvedCentroid.x, p.y - resolvedCentroid.y);
    if (d > maxR) maxR = d;
  }

  return {
    area,
    centroid: resolvedCentroid,
    boundingRadius: maxR,
  };
}

function ensureScreenCcw(pts: Point2D[]): Point2D[] {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * -b.y - b.x * -a.y;
  }
  return sum < 0 ? [...pts].reverse() : pts;
}

/**
 * Exact Sutherland-Hodgman polygon clipper constraining any polygon to `[0, vw] x [0, vh]`.
 */
export function clipPolygonToViewport(
  polygon: readonly Point2D[],
  vw: number,
  vh: number,
): Point2D[] {
  type EdgePlane = {
    inside: (p: Point2D) => boolean;
    intersect: (a: Point2D, b: Point2D) => Point2D;
  };

  const planes: EdgePlane[] = [
    {
      inside: (p) => p.x >= 0,
      intersect: (a, b) => {
        const t = (0 - a.x) / (b.x - a.x || 1e-6);
        return { x: 0, y: a.y + t * (b.y - a.y) };
      },
    },
    {
      inside: (p) => p.x <= vw,
      intersect: (a, b) => {
        const t = (vw - a.x) / (b.x - a.x || 1e-6);
        return { x: vw, y: a.y + t * (b.y - a.y) };
      },
    },
    {
      inside: (p) => p.y >= 0,
      intersect: (a, b) => {
        const t = (0 - a.y) / (b.y - a.y || 1e-6);
        return { x: a.x + t * (b.x - a.x), y: 0 };
      },
    },
    {
      inside: (p) => p.y <= vh,
      intersect: (a, b) => {
        const t = (vh - a.y) / (b.y - a.y || 1e-6);
        return { x: a.x + t * (b.x - a.x), y: vh };
      },
    },
  ];

  let output = [...polygon];
  for (const plane of planes) {
    if (output.length === 0) break;
    const input = output;
    output = [];
    let s = input[input.length - 1];
    for (const e of input) {
      if (plane.inside(e)) {
        if (!plane.inside(s)) {
          output.push(plane.intersect(s, e));
        }
        output.push(e);
      } else if (plane.inside(s)) {
        output.push(plane.intersect(s, e));
      }
      s = e;
    }
  }

  const deduped: Point2D[] = [];
  for (const pt of output) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.25) {
      deduped.push(pt);
    }
  }
  if (deduped.length > 1) {
    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.25) {
      deduped.pop();
    }
  }
  return deduped;
}

function lerpPoint(a: Point2D, b: Point2D, t: number): Point2D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/**
 * Generates a watertight, radially biased spiderweb fracture pattern spanning
 * `[0, vw] x [0, vh]` with heavy, realistic slow-motion fragment physics.
 */
export function generateSpiderwebFracture(
  vw: number,
  vh: number,
  originX: number,
  originY: number,
  config: ShatterConfig,
): SpiderwebFracture {
  const width = Math.max(240, vw);
  const height = Math.max(240, vh);
  const ox = clamp(originX, 2, width - 2);
  const oy = clamp(originY, 2, height - 2);
  const seed = config.seed ?? Math.floor(Math.random() * 1_000_000_000) + 1;
  const rand = createPrng(seed);

  const rays = clamp(Math.round(config.radialCrackCount), 10, 34);
  const maxDist =
    Math.hypot(Math.max(ox, width - ox), Math.max(oy, height - oy)) + 80;
  const minDim = Math.min(width, height);

  const baseBands = 6;
  const desiredSplits = clamp(
    config.fragmentCount / (rays * baseBands),
    0.75,
    2.5,
  );
  const centerDensity = clamp(config.centerDensity, 0.4, 2.0);

  // Asymmetric wedge angles (mix of narrow elongated splinters & wider luxury panes)
  const rawWeights: number[] = [];
  let weightSum = 0;
  for (let i = 0; i < rays; i++) {
    const narrowSplinter =
      i % 4 === 1 ? 0.38 + rand() * 0.28 : 0.78 + rand() * 0.75;
    rawWeights.push(narrowSplinter);
    weightSum += narrowSplinter;
  }

  const angles: number[] = [];
  let accAngle = rand() * Math.PI * 2;
  for (let i = 0; i < rays; i++) {
    angles.push(accAngle);
    accAngle += (rawWeights[i] / weightSum) * Math.PI * 2;
  }

  const bandFactors = [
    0.044 / Math.sqrt(centerDensity),
    0.112 / Math.sqrt(centerDensity),
    0.215,
    0.385,
    0.655,
    1.18,
  ];

  const rings: Point2D[][] = Array.from({ length: baseBands }, () => []);
  for (let b = 0; b < baseBands; b++) {
    for (let i = 0; i < rays; i++) {
      const ang = angles[i] + (rand() - 0.5) * 0.045;
      const baseR =
        b < baseBands - 1
          ? Math.max(
              15 * (b + 1),
              minDim * bandFactors[b] * (0.76 + rand() * 0.54),
            )
          : maxDist * (1.04 + rand() * 0.12);
      const prevR =
        b > 0
          ? Math.hypot(rings[b - 1][i].x - ox, rings[b - 1][i].y - oy) + 14
          : 14;
      const r = Math.max(baseR, prevR);
      rings[b].push({
        x: ox + Math.cos(ang) * r,
        y: oy + Math.sin(ang) * r,
      });
    }
  }

  const originPt: Point2D = { x: ox, y: oy };
  const rawPolygons: Array<{ pts: Point2D[]; band: number }> = [];
  const cracks: CrackSegment[] = [];

  const pushSubdividedCell = (pts: Point2D[], band: number) => {
    const splitChance =
      band === 0
        ? clamp(0.48 * centerDensity * (desiredSplits * 0.85), 0.18, 0.9)
        : band === 1
          ? clamp(0.9 * centerDensity * (desiredSplits * 0.78), 0.38, 0.96)
          : band === 2
            ? clamp(0.74 * desiredSplits * 0.76, 0.28, 0.94)
            : band === 3
              ? clamp(0.56 * desiredSplits * 0.68, 0.18, 0.84)
              : clamp(0.36 * desiredSplits * 0.64, 0.1, 0.66);

    if (pts.length === 3) {
      if (rand() < splitChance) {
        const edgeChoice = Math.floor(rand() * 3);
        const a = pts[edgeChoice];
        const b = pts[(edgeChoice + 1) % 3];
        const c = pts[(edgeChoice + 2) % 3];
        const m = lerpPoint(b, c, 0.28 + rand() * 0.44);
        rawPolygons.push({ pts: [a, b, m], band });
        rawPolygons.push({ pts: [a, m, c], band });
        cracks.push({
          x1: a.x,
          y1: a.y,
          x2: m.x,
          y2: m.y,
          startDistRatio: clamp(
            Math.hypot(a.x - ox, a.y - oy) / maxDist,
            0,
            1,
          ),
          endDistRatio: clamp(Math.hypot(m.x - ox, m.y - oy) / maxDist, 0, 1),
          startTimeMs: 0,
          growthDurationMs: config.localCrackGrowthDuration,
          width: clamp(1.3 - band * 0.14, 0.52, 1.45),
          opacity: clamp(0.92 - band * 0.08, 0.42, 0.94),
          isStructural: true,
          releaseTimeMs: 0,
          hasDepthShadow: rand() > 0.42,
        });
        return;
      }
      rawPolygons.push({ pts, band });
      return;
    }

    if (rand() < splitChance) {
      const [p0, p1, p2, p3] = pts;
      if (rand() < 0.58) {
        const diagA = rand() > 0.5;
        const tri1 = diagA ? [p0, p1, p2] : [p0, p1, p3];
        const tri2 = diagA ? [p0, p2, p3] : [p1, p2, p3];
        const ca = diagA ? p0 : p1;
        const cb = diagA ? p2 : p3;
        cracks.push({
          x1: ca.x,
          y1: ca.y,
          x2: cb.x,
          y2: cb.y,
          startDistRatio: clamp(
            Math.hypot(ca.x - ox, ca.y - oy) / maxDist,
            0,
            1,
          ),
          endDistRatio: clamp(
            Math.hypot(cb.x - ox, cb.y - oy) / maxDist,
            0,
            1,
          ),
          startTimeMs: 0,
          growthDurationMs: config.localCrackGrowthDuration,
          width: clamp(1.25 - band * 0.13, 0.48, 1.4),
          opacity: clamp(0.88 - band * 0.08, 0.4, 0.9),
          isStructural: true,
          releaseTimeMs: 0,
          hasDepthShadow: rand() > 0.42,
        });

        if (band <= 2 && rand() < splitChance * 0.56) {
          pushSubdividedCell(tri1, band);
        } else {
          rawPolygons.push({ pts: tri1, band });
        }
        if (band <= 2 && rand() < splitChance * 0.48) {
          pushSubdividedCell(tri2, band);
        } else {
          rawPolygons.push({ pts: tri2, band });
        }
        return;
      } else {
        const m1 = lerpPoint(p0, p3, 0.25 + rand() * 0.5);
        const m2 = lerpPoint(p1, p2, 0.25 + rand() * 0.5);
        cracks.push({
          x1: m1.x,
          y1: m1.y,
          x2: m2.x,
          y2: m2.y,
          startDistRatio: clamp(
            Math.hypot(m1.x - ox, m1.y - oy) / maxDist,
            0,
            1,
          ),
          endDistRatio: clamp(
            Math.hypot(m2.x - ox, m2.y - oy) / maxDist,
            0,
            1,
          ),
          startTimeMs: 0,
          growthDurationMs: config.localCrackGrowthDuration,
          width: clamp(1.2 - band * 0.12, 0.48, 1.35),
          opacity: clamp(0.85 - band * 0.08, 0.4, 0.88),
          isStructural: true,
          releaseTimeMs: 0,
          hasDepthShadow: rand() > 0.48,
        });
        rawPolygons.push({ pts: [p0, p1, m2, m1], band });
        rawPolygons.push({ pts: [m1, m2, p2, p3], band });
        return;
      }
    }

    rawPolygons.push({ pts, band });
  };

  for (let i = 0; i < rays; i++) {
    const next = (i + 1) % rays;
    pushSubdividedCell([originPt, rings[0][i], rings[0][next]], 0);

    let prevPt = originPt;
    for (let b = 0; b < baseBands; b++) {
      const curPt = rings[b][i];
      const nextPt = rings[b][next];
      const rStart = clamp(
        Math.hypot(prevPt.x - ox, prevPt.y - oy) / maxDist,
        0,
        1,
      );
      const rEnd = clamp(
        Math.hypot(curPt.x - ox, curPt.y - oy) / maxDist,
        0,
        1,
      );

      cracks.push({
        x1: prevPt.x,
        y1: prevPt.y,
        x2: curPt.x,
        y2: curPt.y,
        startDistRatio: rStart,
        endDistRatio: rEnd,
        startTimeMs: 0,
        growthDurationMs: config.localCrackGrowthDuration,
        width: clamp(1.7 - b * 0.18, 0.5, 1.75),
        opacity: clamp(0.96 - b * 0.09, 0.4, 0.96),
        isStructural: true,
        releaseTimeMs: 0,
        hasDepthShadow: b <= 3 && rand() > 0.35,
      });

      if (b < baseBands - 1) {
        const ringR1 = clamp(
          Math.hypot(curPt.x - ox, curPt.y - oy) / maxDist,
          0,
          1,
        );
        const ringR2 = clamp(
          Math.hypot(nextPt.x - ox, nextPt.y - oy) / maxDist,
          0,
          1,
        );
        cracks.push({
          x1: curPt.x,
          y1: curPt.y,
          x2: nextPt.x,
          y2: nextPt.y,
          startDistRatio: ringR1,
          endDistRatio: ringR2,
          startTimeMs: 0,
          growthDurationMs: config.localCrackGrowthDuration,
          width: clamp(1.42 - b * 0.17, 0.48, 1.48),
          opacity: clamp(0.9 - b * 0.1, 0.36, 0.92),
          isStructural: true,
          releaseTimeMs: 0,
          hasDepthShadow: b <= 2 && rand() > 0.45,
        });
      }

      if (b > 0) {
        pushSubdividedCell(
          [rings[b - 1][i], rings[b][i], rings[b][next], rings[b - 1][next]],
          b,
        );
      }
      prevPt = curPt;
    }
  }

  // First pass clips all polygons cleanly to viewport and computes typical piece area
  const clippedMeta: Array<{
    vertices: Point2D[];
    centroid: Point2D;
    area: number;
    boundingRadius: number;
    band: number;
  }> = [];
  let totalAreaAccum = 0;

  for (const raw of rawPolygons) {
    const clipped = clipPolygonToViewport(raw.pts, width, height);
    if (clipped.length < 3) continue;
    const ccw = ensureScreenCcw(clipped);
    const { area, centroid, boundingRadius } = computeAreaAndCentroid(ccw);
    if (area < 3) continue;
    totalAreaAccum += area;
    clippedMeta.push({
      vertices: ccw,
      centroid,
      area,
      boundingRadius,
      band: raw.band,
    });
  }

  const typicalCellArea =
    totalAreaAccum / Math.max(40, clippedMeta.length);

  // Select a small set of mid/large shards to drift closer to the camera lens cleanly
  let heroShardBudget = Math.max(4, Math.min(9, Math.round(clippedMeta.length * 0.03)));

  const fragments: ShatterFragment[] = [];
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  let centralSplinterCount = 0;

  for (const meta of clippedMeta) {
    const { vertices, centroid, area, boundingRadius, band } = meta;
    const dx = centroid.x - ox;
    const dy = centroid.y - oy;
    const dist = Math.hypot(dx, dy) || 1;
    const distRatio = clamp(dist / maxDist, 0, 1);
    const dirX = dx / dist;
    const dirY = dy / dist;

    if (band <= 1 || area < typicalCellArea * 0.32) {
      centralSplinterCount++;
    }

    const mass = clamp(Math.sqrt(area / typicalCellArea), 0.32, 2.8);
    const isLarge = mass > 1.35;
    const isSmall = mass < 0.72;

    // Pick selective mid/large shards near mid-screen to pass noticeably closer to viewer
    const isHeroNearShard =
      heroShardBudget > 0 &&
      band >= 2 &&
      band <= 4 &&
      mass >= 1.05 &&
      distRatio > 0.18 &&
      distRatio < 0.68 &&
      rand() > 0.68;
    if (isHeroNearShard) {
      heroShardBudget--;
    }

    const nearBoost = Math.pow(1 - distRatio * 0.58, 1.25);
    const lateralAngleJitter = (rand() - 0.5) * 0.52;
    const cosJ = Math.cos(lateralAngleJitter);
    const sinJ = Math.sin(lateralAngleJitter);
    const jDirX = dirX * cosJ - dirY * sinJ;
    const jDirY = dirX * sinJ + dirY * cosJ;

    // Restrained lateral spread & natural vertical arcs (some lift gently before falling,
    // others drift diagonally downward right away); scaled at runtime by shatterSpeed
    const baseLateralSpeed =
      (68 + rand() * 145) *
      nearBoost *
      config.shatterStrength /
      Math.pow(mass, 0.32);

    const vx =
      jDirX * baseLateralSpeed +
      (rand() - 0.5) * (isSmall ? 85 : 42);

    // About half lift gently on breakup before gravity takes over; half drift diagonally downward
    const liftsUpward = rand() > 0.44 || distRatio < 0.25;
    const verticalBurst = liftsUpward
      ? 55 + rand() * 125 * nearBoost
      : -(20 + rand() * 75);
    const vy =
      -jDirY * baseLateralSpeed * 0.65 +
      verticalBurst / Math.pow(mass, 0.25);

    // Distinct 3D depth velocities: most approach gently; hero shards glide close to camera
    const baseDepth = config.forwardDepthStrength * 265;
    const vz = isHeroNearShard
      ? baseDepth * (1.25 + rand() * 0.45)
      : baseDepth * (0.28 + rand() * 0.62) * (0.45 + nearBoost * 0.75) / Math.pow(mass, 0.32);

    // Elegant, heavy rotation (smaller splinters tumble faster, large glass pieces rotate stately)
    const spinBase =
      (isLarge ? 0.65 : isSmall ? 2.2 : 1.25) *
      (0.55 + rand() * 0.85) *
      config.rotationStrength;
    const wx = (rand() > 0.5 ? 1 : -1) * spinBase * (0.4 + rand() * 0.8);
    const wy = (rand() > 0.5 ? 1 : -1) * spinBase * (0.4 + rand() * 0.85);
    const wz = (rand() > 0.5 ? 1 : -1) * spinBase * (0.22 + rand() * 0.55);

    // Release each fragment only AFTER the advancing fracture front reaches its location
    const arrivalTimeMs = distRatio * config.fracturePropagationDuration;
    const heavyHoldDelay = isLarge ? 95 + rand() * 190 : 0;
    const releaseTimeMs =
      arrivalTimeMs +
      config.localCrackGrowthDuration * 0.5 +
      config.shatterReleaseDelay +
      heavyHoldDelay +
      rand() * 55;

    // Individual gravity multiplier & lifetime so small splinters fall out earlier and
    // larger glass fragments drift slower and cross the lower half last
    const gravityScale = isSmall
      ? 1.12 + rand() * 0.25
      : isLarge
        ? 0.78 + rand() * 0.22
        : 0.92 + rand() * 0.24;

    const totalRunWindow = Math.max(800, config.totalDuration - releaseTimeMs);
    const lifetimeMs = isSmall
      ? clamp(totalRunWindow * (0.58 + rand() * 0.22), 620, totalRunWindow)
      : totalRunWindow * (0.94 + rand() * 0.06);

    const uvs: Point2D[] = vertices.map((p) => ({
      x: clamp(p.x / width, 0, 1),
      y: clamp(1 - p.y / height, 0, 1),
    }));

    fragments.push({
      id: fragments.length,
      vertices,
      uvs,
      centroid,
      boundingRadius,
      initialPosition: [centroid.x - halfW, halfH - centroid.y, 0],
      initialRotation: [0, 0, 0],
      area,
      mass,
      distRatio,
      band,
      velocity: [vx, vy, vz],
      angularVelocity: [wx, wy, wz],
      angularDamping: 0.2 + rand() * 0.24,
      gravityScale,
      releaseTimeMs,
      lifetimeMs,
      dirX,
      dirY,
      isHeroNearShard,
    });
  }

  // Secondary non-structural hairline cracks branching partway across shards
  const branchTotal = Math.round(
    rays * 4.0 * clamp(config.branchingAmount, 0, 1),
  );
  for (let b = 0; b < branchTotal; b++) {
    const srcFrag =
      fragments[
        Math.floor(
          rand() *
            Math.min(
              fragments.length,
              Math.max(12, Math.floor(fragments.length * 0.78)),
            ),
        )
      ];
    if (!srcFrag || srcFrag.vertices.length < 3) continue;
    const edgePt =
      srcFrag.vertices[Math.floor(rand() * srcFrag.vertices.length)];
    const targetPt = lerpPoint(edgePt, srcFrag.centroid, 0.32 + rand() * 0.48);
    const r1 = clamp(Math.hypot(edgePt.x - ox, edgePt.y - oy) / maxDist, 0, 1);
    const r2 = clamp(
      Math.hypot(targetPt.x - ox, targetPt.y - oy) / maxDist,
      0,
      1,
    );

    cracks.push({
      x1: edgePt.x,
      y1: edgePt.y,
      x2: targetPt.x,
      y2: targetPt.y,
      startDistRatio: r1,
      endDistRatio: r2,
      startTimeMs: 0,
      growthDurationMs: config.localCrackGrowthDuration,
      width: clamp(0.95 - r1 * 0.45, 0.38, 1.05),
      opacity: clamp(0.76 - r1 * 0.32, 0.3, 0.8),
      isStructural: false,
      releaseTimeMs: srcFrag.releaseTimeMs,
      hasDepthShadow: false,
    });
  }

  // Orient every crack segment outward from the closer endpoint and assign
  // distance-based propagation timing so the fracture wave visibly travels
  // from the click point to every edge and corner.
  for (const crack of cracks) {
    if (crack.endDistRatio < crack.startDistRatio) {
      const tx = crack.x1;
      const ty = crack.y1;
      const tr = crack.startDistRatio;
      crack.x1 = crack.x2;
      crack.y1 = crack.y2;
      crack.startDistRatio = crack.endDistRatio;
      crack.x2 = tx;
      crack.y2 = ty;
      crack.endDistRatio = tr;
    }

    const span = Math.max(0, crack.endDistRatio - crack.startDistRatio);
    const branchJitter = crack.isStructural
      ? (span < 0.04 ? 24 : 0) + rand() * 28
      : 35 + rand() * 55;

    crack.startTimeMs = clamp(
      crack.startDistRatio * config.fracturePropagationDuration + branchJitter,
      0,
      config.fracturePropagationDuration + 90,
    );
    crack.growthDurationMs = clamp(
      config.localCrackGrowthDuration * (0.65 + span * 3.2),
      config.localCrackGrowthDuration * 0.55,
      config.localCrackGrowthDuration * 1.45,
    );

    if (crack.isStructural) {
      const avgDist = (crack.startDistRatio + crack.endDistRatio) * 0.5;
      const minRetire = crack.startTimeMs + crack.growthDurationMs + 35;
      crack.releaseTimeMs = Math.max(
        minRetire,
        avgDist * config.fracturePropagationDuration +
          config.localCrackGrowthDuration * 0.5 +
          config.shatterReleaseDelay +
          50,
      );
    } else {
      crack.releaseTimeMs = Math.max(
        crack.startTimeMs + crack.growthDurationMs + 25,
        crack.releaseTimeMs,
      );
    }
  }

  let maxReleaseTimeMs = 0;
  for (const frag of fragments) {
    if (frag.releaseTimeMs > maxReleaseTimeMs) {
      maxReleaseTimeMs = frag.releaseTimeMs;
    }
  }
  const fallStartMs = maxReleaseTimeMs + config.suspensionDuration;

  // Ensure no fragment expires or fades out during Phase 2 suspension before gravity activates
  for (const frag of fragments) {
    const minVisibleUntilFall =
      fallStartMs - frag.releaseTimeMs + (frag.mass < 0.72 ? 1600 : 2600);
    const maxWindow = Math.max(900, config.totalDuration - frag.releaseTimeMs);
    frag.lifetimeMs = clamp(
      Math.max(frag.lifetimeMs, minVisibleUntilFall),
      minVisibleUntilFall,
      maxWindow,
    );
  }

  return {
    fragments,
    cracks,
    origin: originPt,
    viewport: { width, height },
    seed,
    maxDist,
    centralSplinterCount,
    fallStartMs,
  };
}
