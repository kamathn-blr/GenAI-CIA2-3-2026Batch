export interface CapturedViewportTexture {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  dpr: number;
  isLightTheme: boolean;
}

function traceRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: [number, number, number, number],
): void {
  const [r0, r1, r2, r3] = radii.map((r) =>
    Math.min(Math.max(0, r), w * 0.5, h * 0.5),
  ) as [number, number, number, number];

  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [r0, r1, r2, r3]);
    return;
  }

  ctx.beginPath();
  ctx.moveTo(x + r0, y);
  ctx.lineTo(x + w - r1, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r1);
  ctx.lineTo(x + w, y + h - r2);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r2, y + h);
  ctx.lineTo(x + r3, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r3);
  ctx.lineTo(x, y + r0);
  ctx.quadraticCurveTo(x, y, x + r0, y);
  ctx.closePath();
}

function parseRadii(style: CSSStyleDeclaration): [number, number, number, number] {
  return [
    parseFloat(style.borderTopLeftRadius) || 0,
    parseFloat(style.borderTopRightRadius) || 0,
    parseFloat(style.borderBottomRightRadius) || 0,
    parseFloat(style.borderBottomLeftRadius) || 0,
  ];
}

function isNonTransparentColor(color: string | null | undefined): boolean {
  if (!color) return false;
  if (color === "transparent" || color === "none") return false;
  if (color === "rgba(0, 0, 0, 0)") return false;
  return true;
}

function applyTextTransform(text: string, transform: string): string {
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  if (transform === "capitalize") {
    return text.replace(/\b\w/g, (m) => m.toUpperCase());
  }
  return text;
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts.filter(Boolean);
}

function extractBalancedLinearGradient(bgImage: string): string | null {
  const idx = bgImage.toLowerCase().indexOf("linear-gradient(");
  if (idx < 0) return null;
  let depth = 0;
  const start = idx + "linear-gradient(".length;
  for (let i = start; i < bgImage.length; i++) {
    if (bgImage[i] === "(") depth++;
    else if (bgImage[i] === ")") {
      if (depth === 0) {
        return bgImage.slice(start, i);
      }
      depth--;
    }
  }
  return null;
}

function drawCssLinearGradient(
  ctx: CanvasRenderingContext2D,
  bgImage: string,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const inner = extractBalancedLinearGradient(bgImage);
  if (!inner) return false;
  const args = splitTopLevelCommas(inner);
  if (args.length < 2) return false;

  let deg = 180;
  let stopStartIdx = 0;
  const first = args[0].toLowerCase();
  if (first.endsWith("deg")) {
    deg = parseFloat(first) || 180;
    stopStartIdx = 1;
  } else if (first.startsWith("to ")) {
    stopStartIdx = 1;
    if (first.includes("right") && first.includes("bottom")) deg = 135;
    else if (first.includes("right")) deg = 90;
    else if (first.includes("left")) deg = 270;
    else if (first.includes("top")) deg = 0;
    else deg = 180;
  }

  const rad = ((deg - 90) * Math.PI) / 180;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const halfLen = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) * 0.5;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;

  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  const stops = args.slice(stopStartIdx);
  for (let i = 0; i < stops.length; i++) {
    const raw = stops[i];
    const pctMatch = raw.match(/(.*?)(\d+(?:\.\d+)?)%\s*$/);
    const colorStr = pctMatch ? pctMatch[1].trim() : raw.trim();
    const offset = pctMatch
      ? Math.min(1, Math.max(0, parseFloat(pctMatch[2]) / 100))
      : stops.length > 1
        ? i / (stops.length - 1)
        : 0;
    try {
      grad.addColorStop(offset, colorStr);
    } catch {
      return false;
    }
  }

  ctx.fillStyle = grad;
  return true;
}

function drawTelemetryPageBackdrop(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
): boolean {
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = getComputedStyle(document.body);
  const isLightTheme =
    document.documentElement.dataset.theme !== "dark" &&
    !document.documentElement.classList.contains("dark");

  const bgColor =
    (isNonTransparentColor(bodyStyle.backgroundColor) &&
      bodyStyle.backgroundColor) ||
    (isLightTheme ? "#faf8f3" : "#08090b");

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, vw, vh);

  const auraPrimary =
    rootStyle.getPropertyValue("--ww-aura-primary").trim() ||
    (isLightTheme ? "rgba(205, 242, 43, 0.18)" : "rgba(205, 242, 43, 0.085)");
  const auraSecondary =
    rootStyle.getPropertyValue("--ww-aura-secondary").trim() ||
    (isLightTheme ? "rgba(61, 87, 0, 0.07)" : "rgba(122, 140, 255, 0.09)");
  const gridLine =
    rootStyle.getPropertyValue("--ww-grid-line").trim() ||
    (isLightTheme ? "rgba(8, 9, 11, 0.045)" : "rgba(250, 248, 243, 0.04)");
  const gridDot =
    rootStyle.getPropertyValue("--ww-grid-dot").trim() ||
    (isLightTheme ? "rgba(61, 87, 0, 0.14)" : "rgba(205, 242, 43, 0.18)");

  // Paint the two ambient corner auras matching app/globals.css
  try {
    const g1 = ctx.createRadialGradient(
      vw * 0.78,
      vh * 0.12,
      0,
      vw * 0.78,
      vh * 0.12,
      540,
    );
    g1.addColorStop(0, auraPrimary);
    g1.addColorStop(1, "transparent");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, vw, vh);

    const g2 = ctx.createRadialGradient(
      vw * 0.14,
      vh * 0.78,
      0,
      vw * 0.14,
      vh * 0.78,
      500,
    );
    g2.addColorStop(0, auraSecondary);
    g2.addColorStop(1, "transparent");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, vw, vh);
  } catch {
    // Ignore color syntax errors in minimal mock environments
  }

  // Paint crisp 44px telemetry grid + 176px intersection dots
  const scrollX = (window.scrollX || 0) % 44;
  const scrollY = (window.scrollY || 0) % 44;
  ctx.strokeStyle = gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -scrollX; x <= vw; x += 44) {
    const px = Math.round(x) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, vh);
  }
  for (let y = -scrollY; y <= vh; y += 44) {
    const py = Math.round(y) + 0.5;
    ctx.moveTo(0, py);
    ctx.lineTo(vw, py);
  }
  ctx.stroke();

  const dotScrollX = (window.scrollX || 0) % 176;
  const dotScrollY = (window.scrollY || 0) % 176;
  ctx.fillStyle = gridDot;
  for (let x = 1 - dotScrollX; x <= vw; x += 176) {
    for (let y = 1 - dotScrollY; y <= vh; y += 176) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  return isLightTheme;
}

function drawSvgElement(
  ctx: CanvasRenderingContext2D,
  svg: SVGSVGElement,
  rect: DOMRect,
  colorFallback: string,
): void {
  if (typeof Path2D !== "function") return;
  const vbAttr = svg.getAttribute("viewBox");
  let vbX = 0;
  let vbY = 0;
  let vbW = rect.width || 24;
  let vbH = rect.height || 24;
  if (vbAttr) {
    const nums = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
      [vbX, vbY, vbW, vbH] = nums;
    }
  }
  if (vbW <= 0 || vbH <= 0) return;

  const preserve = svg.getAttribute("preserveAspectRatio") ?? "xMidYMid meet";
  let scaleX = rect.width / vbW;
  let scaleY = rect.height / vbH;
  let offsetX = rect.left;
  let offsetY = rect.top;

  if (preserve.includes("slice")) {
    const uniform = Math.max(scaleX, scaleY);
    scaleX = uniform;
    scaleY = uniform;
    offsetX = rect.left + (rect.width - vbW * uniform) * 0.5;
    offsetY = rect.top + (rect.height - vbH * uniform) * 0.5;
  } else if (!preserve.startsWith("none")) {
    const uniform = Math.min(scaleX, scaleY);
    scaleX = uniform;
    scaleY = uniform;
    offsetX = rect.left + (rect.width - vbW * uniform) * 0.5;
    offsetY = rect.top + (rect.height - vbH * uniform) * 0.5;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.left, rect.top, rect.width, rect.height);
  ctx.clip();
  ctx.translate(offsetX - vbX * scaleX, offsetY - vbY * scaleY);
  ctx.scale(scaleX, scaleY);

  const svgStyle = getComputedStyle(svg);
  const rootColor = svgStyle.color || colorFallback;

  const paintShape = (shape: Element) => {
    const s = getComputedStyle(shape);
    if (s.display === "none" || s.visibility === "hidden") return;
    const opacity = parseFloat(s.opacity);
    if (Number.isFinite(opacity) && opacity <= 0) return;

    const strokeAttr = shape.getAttribute("stroke") ?? svg.getAttribute("stroke");
    const fillAttr = shape.getAttribute("fill") ?? svg.getAttribute("fill");
    const resolvePaint = (attr: string | null, cssVal: string) => {
      if (attr === "none") return null;
      if (attr === "currentColor") return rootColor;
      if (isNonTransparentColor(cssVal)) return cssVal;
      if (attr && isNonTransparentColor(attr)) return attr;
      return null;
    };

    const fillPaint = resolvePaint(fillAttr, s.fill);
    const strokePaint = resolvePaint(strokeAttr, s.stroke);
    const strokeW = parseFloat(s.strokeWidth) || parseFloat(shape.getAttribute("stroke-width") || "0") || 1.5;

    let path: Path2D | null = null;
    const tag = shape.tagName.toLowerCase();
    if (tag === "path") {
      const d = shape.getAttribute("d");
      if (d) {
        try {
          path = new Path2D(d);
        } catch {
          path = null;
        }
      }
    } else if (tag === "circle") {
      const cx = parseFloat(shape.getAttribute("cx") || "0");
      const cy = parseFloat(shape.getAttribute("cy") || "0");
      const r = parseFloat(shape.getAttribute("r") || "0");
      if (r > 0) {
        path = new Path2D();
        path.arc(cx, cy, r, 0, Math.PI * 2);
      }
    } else if (tag === "rect") {
      const rx = parseFloat(shape.getAttribute("x") || "0");
      const ry = parseFloat(shape.getAttribute("y") || "0");
      const rw = parseFloat(shape.getAttribute("width") || "0");
      const rh = parseFloat(shape.getAttribute("height") || "0");
      if (rw > 0 && rh > 0) {
        path = new Path2D();
        path.rect(rx, ry, rw, rh);
      }
    } else if (tag === "line") {
      const x1 = parseFloat(shape.getAttribute("x1") || "0");
      const y1 = parseFloat(shape.getAttribute("y1") || "0");
      const x2 = parseFloat(shape.getAttribute("x2") || "0");
      const y2 = parseFloat(shape.getAttribute("y2") || "0");
      path = new Path2D();
      path.moveTo(x1, y1);
      path.lineTo(x2, y2);
    } else if (tag === "polygon" || tag === "polyline") {
      const ptsRaw = (shape.getAttribute("points") || "")
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (ptsRaw.length >= 4) {
        path = new Path2D();
        path.moveTo(ptsRaw[0], ptsRaw[1]);
        for (let k = 2; k < ptsRaw.length - 1; k += 2) {
          path.lineTo(ptsRaw[k], ptsRaw[k + 1]);
        }
        if (tag === "polygon") path.closePath();
      }
    }

    if (!path) return;
    ctx.save();
    if (Number.isFinite(opacity) && opacity < 1) {
      ctx.globalAlpha *= opacity;
    }
    if (fillPaint) {
      ctx.fillStyle = fillPaint;
      ctx.fill(path);
    }
    if (strokePaint) {
      ctx.strokeStyle = strokePaint;
      ctx.lineWidth = strokeW;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(path);
    }
    ctx.restore();
  };

  for (const child of svg.querySelectorAll(
    "path, circle, rect, line, polygon, polyline",
  )) {
    paintShape(child);
  }
  ctx.restore();
}

function drawTextNode(
  ctx: CanvasRenderingContext2D,
  textNode: Text,
  parentStyle: CSSStyleDeclaration,
  vw: number,
  vh: number,
): void {
  const raw = textNode.nodeValue ?? "";
  if (!raw.trim() || typeof document.createRange !== "function") return;

  const range = document.createRange();
  range.selectNodeContents(textNode);
  const fullRects = range.getClientRects();
  if (fullRects.length === 0) return;

  const firstRect = fullRects[0];
  const lastRect = fullRects[fullRects.length - 1];
  if (
    lastRect.bottom < -40 ||
    firstRect.top > vh + 40 ||
    lastRect.right < -40 ||
    firstRect.left > vw + 40
  ) {
    return;
  }

  const fontSize = parseFloat(parentStyle.fontSize) || 14;
  const fontFamily = parentStyle.fontFamily || "ui-sans-serif, system-ui, sans-serif";
  const fontWeight = parentStyle.fontWeight || "400";
  const fontStyle = parentStyle.fontStyle || "normal";
  const font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;

  ctx.save();
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const strokeW = parseFloat(parentStyle.webkitTextStrokeWidth || "0") || 0;
  const strokeColor = parentStyle.webkitTextStrokeColor;
  const fillVisible = isNonTransparentColor(parentStyle.color);
  const textTransform = parentStyle.textTransform || "none";
  const underline = (parentStyle.textDecorationLine || "").includes("underline");
  const underlineColor =
    parentStyle.textDecorationColor && isNonTransparentColor(parentStyle.textDecorationColor)
      ? parentStyle.textDecorationColor
      : parentStyle.color;

  if (
    "letterSpacing" in ctx &&
    parentStyle.letterSpacing &&
    parentStyle.letterSpacing !== "normal"
  ) {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
      parentStyle.letterSpacing;
  }

  const paintLine = (textStr: string, rect: DOMRect) => {
    const formatted = applyTextTransform(textStr, textTransform);
    if (!formatted) return;
    const x = rect.left;
    const y = rect.top + rect.height * 0.52;
    if (fillVisible) {
      ctx.fillStyle = parentStyle.color;
      ctx.fillText(formatted, x, y);
    }
    if (strokeW > 0 && isNonTransparentColor(strokeColor)) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.strokeText(formatted, x, y);
    }
    if (underline) {
      ctx.strokeStyle = underlineColor;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.11);
      ctx.beginPath();
      const uy = rect.bottom + 1;
      ctx.moveTo(x, uy);
      ctx.lineTo(x + rect.width, uy);
      ctx.stroke();
    }
  };

  if (fullRects.length === 1) {
    paintLine(raw.replace(/\s+/g, " ").trim(), fullRects[0]);
    ctx.restore();
    return;
  }

  // Multi-line wrapped paragraph: group tokens by line-top bucket via Range
  const tokens = raw.match(/\S+|\s+/g) ?? [];
  let charIdx = 0;
  const lines: Array<{ text: string; top: number; rect: DOMRect }> = [];

  for (const token of tokens) {
    const start = charIdx;
    const end = charIdx + token.length;
    charIdx = end;
    if (!token.trim()) continue;

    try {
      range.setStart(textNode, start);
      range.setEnd(textNode, end);
      const tokenRect = range.getBoundingClientRect();
      if (tokenRect.width === 0 || tokenRect.height === 0) continue;

      const lastLine = lines[lines.length - 1];
      if (lastLine && Math.abs(lastLine.top - tokenRect.top) < tokenRect.height * 0.55) {
        lastLine.text = `${lastLine.text} ${token}`;
        lastLine.rect = new DOMRect(
          Math.min(lastLine.rect.left, tokenRect.left),
          Math.min(lastLine.rect.top, tokenRect.top),
          Math.max(lastLine.rect.right, tokenRect.right) -
            Math.min(lastLine.rect.left, tokenRect.left),
          Math.max(lastLine.rect.bottom, tokenRect.bottom) -
            Math.min(lastLine.rect.top, tokenRect.top),
        );
      } else {
        lines.push({ text: token, top: tokenRect.top, rect: tokenRect });
      }
    } catch {
      // Fallback safely on range boundary exception
    }
  }

  for (const line of lines) {
    paintLine(line.text, line.rect);
  }
  ctx.restore();
}

/**
 * Renders the currently visible WattWise viewport into a single device-pixel-scaled
 * `<canvas>` texture in ~15-25ms so WebGL can fracture the live webpage cleanly.
 */
export function captureViewportTexture(
  vw: number,
  vh: number,
  maxDpr = 2,
): CapturedViewportTexture {
  const width = Math.max(320, Math.round(vw));
  const height = Math.max(240, Math.round(vh));
  const rawDpr =
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  // Cap large textures on ultra-dense screens so GPU upload stays instantaneous
  const maxPixels = 2600 * 1800;
  let dpr = Math.min(rawDpr, maxDpr);
  if (width * height * dpr * dpr > maxPixels) {
    dpr = Math.max(1, Math.sqrt(maxPixels / (width * height)));
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));

  const ctx = canvas.getContext("2d");
  const isLightTheme =
    typeof document !== "undefined" &&
    document.documentElement.dataset.theme !== "dark" &&
    !document.documentElement.classList.contains("dark");

  if (!ctx || typeof document === "undefined") {
    return { canvas, width, height, dpr, isLightTheme };
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  drawTelemetryPageBackdrop(ctx, width, height);

  const paintNodeTree = (root: HTMLElement, inheritedAlpha: number) => {
    const paintEl = (el: HTMLElement, parentAlpha: number) => {
      if (
        el.tagName === "SCRIPT" ||
        el.tagName === "STYLE" ||
        el.tagName === "NOSCRIPT" ||
        el.dataset.testid === "glass-shatter-overlay"
      ) {
        return;
      }

      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") {
        return;
      }

      const localOpacity = parseFloat(style.opacity);
      const alpha =
        parentAlpha * (Number.isFinite(localOpacity) ? localOpacity : 1);
      if (alpha <= 0.01) return;

      const rect = el.getBoundingClientRect();
      const inView =
        rect.right >= -30 &&
        rect.left <= width + 30 &&
        rect.bottom >= -30 &&
        rect.top <= height + 30;
      const hasChildren = el.childNodes.length > 0;
      if (!inView && !hasChildren) return;

      // Skip painting huge non-visible sections cleanly while preserving fixed children
      if (
        !inView &&
        (el.tagName === "SECTION" || el.tagName === "FOOTER") &&
        style.position === "static"
      ) {
        return;
      }

      ctx.save();
      ctx.globalAlpha = alpha;

      const radii = parseRadii(style);
      const clips =
        style.overflow === "hidden" ||
        style.overflow === "clip" ||
        style.overflowX === "hidden" ||
        style.overflowY === "hidden";

      if (inView && rect.width > 0 && rect.height > 0) {
        const hasBgColor = isNonTransparentColor(style.backgroundColor);
        const hasLinearGrad =
          style.backgroundImage &&
          style.backgroundImage !== "none" &&
          style.backgroundImage.includes("linear-gradient");

        if (hasBgColor || hasLinearGrad) {
          traceRoundedRectPath(
            ctx,
            rect.left,
            rect.top,
            rect.width,
            rect.height,
            radii,
          );
          if (hasBgColor) {
            ctx.fillStyle = style.backgroundColor;
            ctx.fill();
          }
          if (
            hasLinearGrad &&
            drawCssLinearGradient(
              ctx,
              style.backgroundImage,
              rect.left,
              rect.top,
              rect.width,
              rect.height,
            )
          ) {
            ctx.fill();
          }
        }

        // Canvas / Image content
        if (el.tagName === "CANVAS") {
          try {
            traceRoundedRectPath(
              ctx,
              rect.left,
              rect.top,
              rect.width,
              rect.height,
              radii,
            );
            ctx.save();
            ctx.clip();
            ctx.drawImage(
              el as HTMLCanvasElement,
              rect.left,
              rect.top,
              rect.width,
              rect.height,
            );
            ctx.restore();
          } catch {
            // Ignore unreadable or untainted buffers
          }
        } else if (el.tagName === "IMG") {
          const img = el as HTMLImageElement;
          if (img.complete && img.naturalWidth > 0) {
            try {
              ctx.drawImage(img, rect.left, rect.top, rect.width, rect.height);
            } catch {
              // Ignore cross-origin tainted image
            }
          }
        } else if (el instanceof SVGSVGElement) {
          drawSvgElement(ctx, el, rect, style.color);
          ctx.restore();
          return;
        }

        // Borders
        const bt = parseFloat(style.borderTopWidth) || 0;
        const br = parseFloat(style.borderRightWidth) || 0;
        const bb = parseFloat(style.borderBottomWidth) || 0;
        const bl = parseFloat(style.borderLeftWidth) || 0;
        if (bt > 0 && br === bt && bb === bt && bl === bt) {
          if (isNonTransparentColor(style.borderTopColor)) {
            traceRoundedRectPath(
              ctx,
              rect.left + bt * 0.5,
              rect.top + bt * 0.5,
              Math.max(0, rect.width - bt),
              Math.max(0, rect.height - bt),
              radii,
            );
            ctx.strokeStyle = style.borderTopColor;
            ctx.lineWidth = bt;
            ctx.stroke();
          }
        } else if (bb > 0 && isNonTransparentColor(style.borderBottomColor)) {
          ctx.strokeStyle = style.borderBottomColor;
          ctx.lineWidth = bb;
          ctx.beginPath();
          ctx.moveTo(rect.left, rect.bottom - bb * 0.5);
          ctx.lineTo(rect.right, rect.bottom - bb * 0.5);
          ctx.stroke();
        }
      }

      if (clips && rect.width > 0 && rect.height > 0) {
        traceRoundedRectPath(
          ctx,
          rect.left,
          rect.top,
          rect.width,
          rect.height,
          radii,
        );
        ctx.clip();
      }

      // Separate static/relative flow children from sticky/fixed layers so headers paint on top
      const flowNodes: Node[] = [];
      const topLayers: HTMLElement[] = [];

      for (const child of Array.from(el.childNodes)) {
        if (child instanceof HTMLElement) {
          const cs = getComputedStyle(child);
          if (cs.position === "sticky" || cs.position === "fixed") {
            topLayers.push(child);
            continue;
          }
        }
        flowNodes.push(child);
      }

      for (const child of flowNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          drawTextNode(ctx, child as Text, style, width, height);
        } else if (child instanceof HTMLElement) {
          paintEl(child, alpha);
        } else if (child instanceof SVGSVGElement) {
          const sRect = child.getBoundingClientRect();
          if (sRect.width > 0 && sRect.height > 0) {
            drawSvgElement(ctx, child, sRect, style.color);
          }
        }
      }

      for (const pinned of topLayers) {
        paintEl(pinned, alpha);
      }

      ctx.restore();
    };

    paintEl(root, inheritedAlpha);
  };

  // Paint decorative electricity traces, then main page stage
  const backdropEl = document.querySelector<HTMLElement>(
    "[data-testid='telemetry-backdrop'], .ww-telemetry-backdrop",
  );
  if (backdropEl) {
    paintNodeTree(backdropEl, 1);
  }
  const stage = document.getElementById("wattwise-shatter-stage");
  if (stage) {
    paintNodeTree(stage, 1);
  } else {
    paintNodeTree(document.body, 1);
  }

  ctx.restore();
  return { canvas, width, height, dpr, isLightTheme };
}
