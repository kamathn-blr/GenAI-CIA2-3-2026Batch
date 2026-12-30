/**
 * Self-contained pure-TypeScript PDF 1.4 document builder.
 * Produces deterministic, readable multi-page PDFs with Type1 Helvetica fonts,
 * tables, callout boxes, and vector bar charts without external binaries.
 */

const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const MARGIN_LEFT = 42;
const MARGIN_RIGHT = 42;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const COLORS = {
  navy: { r: 0.06, g: 0.11, b: 0.2 },
  navySoft: { r: 0.11, g: 0.18, b: 0.3 },
  accent: { r: 0.02, g: 0.52, b: 0.78 },
  teal: { r: 0.05, g: 0.58, b: 0.53 },
  text: { r: 0.1, g: 0.15, b: 0.22 },
  muted: { r: 0.38, g: 0.45, b: 0.55 },
  border: { r: 0.82, g: 0.86, b: 0.91 },
  surface: { r: 0.96, g: 0.97, b: 0.99 },
  white: { r: 1, g: 1, b: 1 },
  warningBg: { r: 1, g: 0.97, b: 0.9 },
  warningAccent: { r: 0.8, g: 0.47, b: 0.02 },
  estimateBg: { r: 0.93, g: 0.97, b: 1 },
  estimateAccent: { r: 0.02, g: 0.48, b: 0.76 },
  aiBg: { r: 0.95, g: 0.95, b: 1 },
  aiAccent: { r: 0.38, g: 0.28, b: 0.78 },
  criticalBg: { r: 1, g: 0.94, b: 0.94 },
  criticalAccent: { r: 0.78, g: 0.15, b: 0.15 },
} as const;

export type PdfFontName = "F1" | "F2"; // F1 = Helvetica, F2 = Helvetica-Bold

/**
 * Normalizes Unicode punctuation and currency symbols into ASCII-safe strings
 * compatible with PDF Type1 Helvetica / WinAnsi encoding.
 */
export function sanitizePdfText(input: string): string {
  return input
    .replaceAll("\u2192", "->")
    .replaceAll("\u2190", "<-")
    .replaceAll("\u2014", "--")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201C", '"')
    .replaceAll("\u201D", '"')
    .replaceAll("\u2022", "*")
    .replaceAll("\u2026", "...")
    .replaceAll("\u20B9", "INR ")
    .replaceAll("\u20AC", "EUR ")
    .replaceAll("\u00A3", "GBP ")
    .replaceAll("\u00A5", "JPY ")
    .replaceAll("\u00B1", "+/-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfLiteral(input: string): string {
  return sanitizePdfText(input)
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

/**
 * Estimates printable width for Helvetica at `fontSize` safely so text stays inside boxes.
 */
function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  const safe = sanitizePdfText(text);
  const avgFactor = bold ? 0.56 : 0.52;
  return safe.length * fontSize * avgFactor;
}

/**
 * Wraps text into lines fitting within `maxWidth` pt.
 */
export function wrapPdfText(
  text: string,
  maxWidth: number,
  fontSize: number,
  bold = false,
): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = "";
    }

    // Handle a single long token that exceeds maxWidth
    if (estimateTextWidth(word, fontSize, bold) > maxWidth) {
      const approxChars = Math.max(
        6,
        Math.floor(maxWidth / (fontSize * (bold ? 0.58 : 0.54))),
      );
      let remaining = word;
      while (remaining.length > approxChars) {
        lines.push(remaining.slice(0, approxChars));
        remaining = remaining.slice(approxChars);
      }
      current = remaining;
    } else {
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

export class PdfDocumentBuilder {
  private pages: string[][] = [];
  private currentOps: string[] = [];
  private cursorY = PAGE_HEIGHT - MARGIN_TOP;
  private readonly footerNote: string;

  constructor(footerNote = "WattWise Energy Report") {
    this.footerNote = sanitizePdfText(footerNote);
    this.startNewPage();
  }

  private startNewPage(): void {
    this.currentOps = [];
    this.pages.push(this.currentOps);
    this.cursorY = PAGE_HEIGHT - MARGIN_TOP;
  }

  ensureSpace(heightPt: number): void {
    if (this.cursorY - heightPt < MARGIN_BOTTOM) {
      this.startNewPage();
    }
  }

  advance(deltaPt: number): void {
    this.cursorY -= deltaPt;
  }

  private drawTextLine(
    text: string,
    x: number,
    y: number,
    size: number,
    font: PdfFontName = "F1",
    color: RgbColor = COLORS.text,
  ): void {
    const safe = escapePdfLiteral(text);
    this.currentOps.push(
      `BT /${font} ${fmtNum(size)} Tf ${fmtNum(color.r)} ${fmtNum(color.g)} ${fmtNum(color.b)} rg 1 0 0 1 ${fmtNum(x)} ${fmtNum(y)} Tm (${safe}) Tj ET`,
    );
  }

  private drawRect(
    x: number,
    yBottom: number,
    width: number,
    height: number,
    fill?: RgbColor,
    stroke?: RgbColor,
    lineWidth = 0.75,
  ): void {
    const parts: string[] = [];
    if (fill) {
      parts.push(`${fmtNum(fill.r)} ${fmtNum(fill.g)} ${fmtNum(fill.b)} rg`);
    }
    if (stroke) {
      parts.push(
        `${fmtNum(lineWidth)} w ${fmtNum(stroke.r)} ${fmtNum(stroke.g)} ${fmtNum(stroke.b)} RG`,
      );
    }
    parts.push(
      `${fmtNum(x)} ${fmtNum(yBottom)} ${fmtNum(width)} ${fmtNum(height)} re`,
    );
    if (fill && stroke) {
      parts.push("B");
    } else if (fill) {
      parts.push("f");
    } else if (stroke) {
      parts.push("S");
    }
    this.currentOps.push(parts.join(" "));
  }

  private drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: RgbColor = COLORS.border,
    lineWidth = 0.75,
  ): void {
    this.currentOps.push(
      `${fmtNum(lineWidth)} w ${fmtNum(color.r)} ${fmtNum(color.g)} ${fmtNum(color.b)} RG ${fmtNum(x1)} ${fmtNum(y1)} m ${fmtNum(x2)} ${fmtNum(y2)} l S`,
    );
  }

  addHeaderBanner(input: {
    title: string;
    subtitle: string;
    metadataLines: string[];
  }): void {
    const metaLines = input.metadataLines.slice(0, 4);
    const bannerHeight = 64 + metaLines.length * 13;
    this.ensureSpace(bannerHeight + 12);

    const yBottom = this.cursorY - bannerHeight;
    this.drawRect(MARGIN_LEFT, yBottom, CONTENT_WIDTH, bannerHeight, COLORS.navy);
    this.drawRect(MARGIN_LEFT, yBottom, 5, bannerHeight, COLORS.accent);

    this.drawTextLine(
      input.title,
      MARGIN_LEFT + 16,
      this.cursorY - 24,
      18,
      "F2",
      COLORS.white,
    );
    this.drawTextLine(
      input.subtitle,
      MARGIN_LEFT + 16,
      this.cursorY - 41,
      10,
      "F1",
      { r: 0.78, g: 0.87, b: 0.96 },
    );

    let metaY = this.cursorY - 58;
    for (const line of metaLines) {
      this.drawTextLine(
        line,
        MARGIN_LEFT + 16,
        metaY,
        8.5,
        "F1",
        { r: 0.85, g: 0.91, b: 0.97 },
      );
      metaY -= 13;
    }

    this.cursorY = yBottom - 14;
  }

  addSectionHeading(title: string, subtitle?: string): void {
    const needed = subtitle ? 36 : 24;
    this.ensureSpace(needed);

    this.drawRect(MARGIN_LEFT, this.cursorY - 12, 3, 13, COLORS.accent);
    this.drawTextLine(title, MARGIN_LEFT + 9, this.cursorY - 10, 12.5, "F2", COLORS.navy);
    this.cursorY -= 18;

    if (subtitle) {
      this.drawTextLine(subtitle, MARGIN_LEFT, this.cursorY - 2, 8.5, "F1", COLORS.muted);
      this.cursorY -= 12;
    }

    this.drawLine(MARGIN_LEFT, this.cursorY, MARGIN_LEFT + CONTENT_WIDTH, this.cursorY, COLORS.border, 0.75);
    this.cursorY -= 10;
  }

  addParagraph(
    text: string,
    options?: {
      fontSize?: number;
      bold?: boolean;
      color?: RgbColor;
      indent?: number;
      spacingAfter?: number;
    },
  ): void {
    const fontSize = options?.fontSize ?? 9.5;
    const bold = options?.bold ?? false;
    const color = options?.color ?? COLORS.text;
    const indent = options?.indent ?? 0;
    const spacingAfter = options?.spacingAfter ?? 6;
    const lineHeight = fontSize + 3.5;

    const lines = wrapPdfText(text, CONTENT_WIDTH - indent, fontSize, bold);
    for (const line of lines) {
      this.ensureSpace(lineHeight);
      this.drawTextLine(
        line,
        MARGIN_LEFT + indent,
        this.cursorY - fontSize,
        fontSize,
        bold ? "F2" : "F1",
        color,
      );
      this.cursorY -= lineHeight;
    }
    this.cursorY -= spacingAfter;
  }

  addKeyValueCards(
    cards: Array<{ label: string; value: string; note?: string }>,
  ): void {
    if (cards.length === 0) return;

    const cols = Math.min(3, cards.length);
    const gap = 10;
    const cardWidth = (CONTENT_WIDTH - gap * (cols - 1)) / cols;
    const cardHeight = 56;

    for (let i = 0; i < cards.length; i += cols) {
      const row = cards.slice(i, i + cols);
      this.ensureSpace(cardHeight + 10);
      const yBottom = this.cursorY - cardHeight;

      row.forEach((card, idx) => {
        const x = MARGIN_LEFT + idx * (cardWidth + gap);
        this.drawRect(
          x,
          yBottom,
          cardWidth,
          cardHeight,
          COLORS.surface,
          COLORS.border,
          0.75,
        );
        this.drawTextLine(card.label, x + 10, this.cursorY - 15, 8, "F1", COLORS.muted);
        this.drawTextLine(card.value, x + 10, this.cursorY - 33, 13, "F2", COLORS.navy);
        if (card.note) {
          const noteLines = wrapPdfText(card.note, cardWidth - 20, 7.5, false);
          this.drawTextLine(
            noteLines[0] ?? "",
            x + 10,
            this.cursorY - 47,
            7.5,
            "F1",
            COLORS.muted,
          );
        }
      });

      this.cursorY = yBottom - 10;
    }
  }

  addBarChart(input: {
    title: string;
    unitLabel: string;
    bars: Array<{ label: string; value: number; valueLabel: string }>;
    summaryText: string;
  }): void {
    const chartHeight = 165;
    this.ensureSpace(chartHeight + 40);

    const boxBottom = this.cursorY - chartHeight;
    this.drawRect(
      MARGIN_LEFT,
      boxBottom,
      CONTENT_WIDTH,
      chartHeight,
      COLORS.surface,
      COLORS.border,
      0.75,
    );

    this.drawTextLine(
      input.title,
      MARGIN_LEFT + 12,
      this.cursorY - 16,
      10,
      "F2",
      COLORS.navy,
    );
    this.drawTextLine(
      `Unit: ${input.unitLabel}`,
      MARGIN_LEFT + CONTENT_WIDTH - 95,
      this.cursorY - 16,
      8,
      "F1",
      COLORS.muted,
    );

    const plotLeft = MARGIN_LEFT + 44;
    const plotRight = MARGIN_LEFT + CONTENT_WIDTH - 18;
    const plotBottom = boxBottom + 34;
    const plotTop = this.cursorY - 32;
    const plotWidth = plotRight - plotLeft;
    const plotHeight = plotTop - plotBottom;

    const maxValue = Math.max(
      1,
      ...input.bars.map((b) => Math.max(0, b.value)),
    );

    // Horizontal gridlines & axis labels
    for (let step = 0; step <= 2; step++) {
      const ratio = step / 2;
      const y = plotBottom + plotHeight * ratio;
      this.drawLine(plotLeft, y, plotRight, y, COLORS.border, 0.5);
      const tickVal = Math.round(maxValue * ratio);
      this.drawTextLine(String(tickVal), MARGIN_LEFT + 10, y - 3, 7.5, "F1", COLORS.muted);
    }

    const bars = input.bars.slice(-12); // Fit cleanly in single horizontal plot
    const slotWidth = plotWidth / Math.max(1, bars.length);
    const barWidth = Math.min(34, Math.max(10, slotWidth * 0.58));

    bars.forEach((bar, idx) => {
      const barHeight = Math.max(
        2,
        (Math.max(0, bar.value) / maxValue) * (plotHeight - 12),
      );
      const x = plotLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
      this.drawRect(x, plotBottom, barWidth, barHeight, COLORS.accent);

      // Value label above bar
      this.drawTextLine(
        bar.valueLabel,
        x,
        plotBottom + barHeight + 4,
        7,
        "F2",
        COLORS.navy,
      );

      // Short period label below axis
      const shortLabel = sanitizePdfText(bar.label).slice(0, 10);
      this.drawTextLine(shortLabel, x - 2, plotBottom - 12, 7, "F1", COLORS.muted);
    });

    this.cursorY = boxBottom - 6;
    this.addParagraph(input.summaryText, {
      fontSize: 8.5,
      color: COLORS.muted,
      spacingAfter: 10,
    });
  }

  addTable(
    columns: Array<{ label: string; width: number; align?: "left" | "right" }>,
    rows: string[][],
  ): void {
    const headerHeight = 20;
    const rowHeight = 18;

    const drawHeader = () => {
      this.ensureSpace(headerHeight + rowHeight);
      const yBottom = this.cursorY - headerHeight;
      this.drawRect(MARGIN_LEFT, yBottom, CONTENT_WIDTH, headerHeight, COLORS.navySoft);

      let x = MARGIN_LEFT + 6;
      for (const col of columns) {
        this.drawTextLine(
          col.label,
          x,
          this.cursorY - 13,
          8,
          "F2",
          COLORS.white,
        );
        x += col.width;
      }
      this.cursorY = yBottom;
    };

    drawHeader();

    rows.forEach((row, rowIndex) => {
      if (this.cursorY - rowHeight < MARGIN_BOTTOM) {
        this.startNewPage();
        drawHeader();
      }

      const yBottom = this.cursorY - rowHeight;
      const bg = rowIndex % 2 === 1 ? COLORS.surface : COLORS.white;
      this.drawRect(MARGIN_LEFT, yBottom, CONTENT_WIDTH, rowHeight, bg, COLORS.border, 0.4);

      let x = MARGIN_LEFT + 6;
      columns.forEach((col, colIndex) => {
        const rawCell = row[colIndex] ?? "";
        const maxChars = Math.max(6, Math.floor((col.width - 8) / 4.5));
        const safeCell = sanitizePdfText(rawCell);
        const clipped =
          safeCell.length > maxChars
            ? `${safeCell.slice(0, maxChars - 3)}...`
            : safeCell;
        this.drawTextLine(clipped, x, this.cursorY - 12.5, 8, "F1", COLORS.text);
        x += col.width;
      });

      this.cursorY = yBottom;
    });

    this.cursorY -= 10;
  }

  addCalloutBox(input: {
    badge: string;
    title: string;
    lines: string[];
    tone: "info" | "warning" | "estimate" | "ai" | "critical";
  }): void {
    const palette =
      input.tone === "estimate"
        ? { bg: COLORS.estimateBg, accent: COLORS.estimateAccent }
        : input.tone === "ai"
          ? { bg: COLORS.aiBg, accent: COLORS.aiAccent }
          : input.tone === "warning"
            ? { bg: COLORS.warningBg, accent: COLORS.warningAccent }
            : input.tone === "critical"
              ? { bg: COLORS.criticalBg, accent: COLORS.criticalAccent }
              : { bg: COLORS.surface, accent: COLORS.accent };

    const wrappedParagraphs = input.lines.flatMap((line) =>
      wrapPdfText(line, CONTENT_WIDTH - 24, 8.5, false),
    );
    const boxHeight = 32 + wrappedParagraphs.length * 11.5;

    this.ensureSpace(boxHeight + 8);
    const yBottom = this.cursorY - boxHeight;

    this.drawRect(MARGIN_LEFT, yBottom, CONTENT_WIDTH, boxHeight, palette.bg, COLORS.border, 0.6);
    this.drawRect(MARGIN_LEFT, yBottom, 4, boxHeight, palette.accent);

    const headerText = `[${input.badge}] ${input.title}`;
    this.drawTextLine(
      headerText,
      MARGIN_LEFT + 12,
      this.cursorY - 15,
      9.5,
      "F2",
      palette.accent,
    );

    let lineY = this.cursorY - 28;
    for (const line of wrappedParagraphs) {
      this.drawTextLine(line, MARGIN_LEFT + 12, lineY, 8.5, "F1", COLORS.text);
      lineY -= 11.5;
    }

    this.cursorY = yBottom - 8;
  }

  build(): Uint8Array {
    const totalPages = this.pages.length;

    // Stamp page footer onto every page
    const finalizedPages = this.pages.map((ops, index) => {
      const pageNum = index + 1;
      const footerLine = `${fmtNum(0.5)} w ${fmtNum(COLORS.border.r)} ${fmtNum(COLORS.border.g)} ${fmtNum(COLORS.border.b)} RG ${fmtNum(MARGIN_LEFT)} ${fmtNum(MARGIN_BOTTOM - 16)} m ${fmtNum(MARGIN_LEFT + CONTENT_WIDTH)} ${fmtNum(MARGIN_BOTTOM - 16)} l S`;
      const footerLeft = `BT /F1 7.5 Tf ${fmtNum(COLORS.muted.r)} ${fmtNum(COLORS.muted.g)} ${fmtNum(COLORS.muted.b)} rg 1 0 0 1 ${fmtNum(MARGIN_LEFT)} ${fmtNum(MARGIN_BOTTOM - 28)} Tm (${escapePdfLiteral(this.footerNote)}) Tj ET`;
      const footerRight = `BT /F1 7.5 Tf ${fmtNum(COLORS.muted.r)} ${fmtNum(COLORS.muted.g)} ${fmtNum(COLORS.muted.b)} rg 1 0 0 1 ${fmtNum(PAGE_WIDTH - MARGIN_RIGHT - 56)} ${fmtNum(MARGIN_BOTTOM - 28)} Tm (Page ${pageNum} of ${totalPages}) Tj ET`;
      return [...ops, footerLine, footerLeft, footerRight].join("\n");
    });

    // Object numbering:
    // 1 = Catalog
    // 2 = Pages
    // 3 = Helvetica
    // 4 = Helvetica-Bold
    // For each page i (0..totalPages-1): pageObj = 5 + i*2, contentObj = 6 + i*2
    const objects: string[] = [];
    const pageObjectIds: number[] = [];

    for (let i = 0; i < totalPages; i++) {
      pageObjectIds.push(5 + i * 2);
    }

    objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`,
    );
    objects.push(
      "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    );
    objects.push(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    );

    finalizedPages.forEach((streamContent, i) => {
      const pageId = 5 + i * 2;
      const contentId = pageId + 1;
      const streamLength = Buffer.byteLength(streamContent, "latin1");

      objects.push(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtNum(PAGE_WIDTH)} ${fmtNum(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
      );
      objects.push(
        `${contentId} 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
      );
    });

    const header = "%PDF-1.4\n";
    let body = header;
    const offsets: number[] = [0]; // object 0 is free

    for (const obj of objects) {
      offsets.push(Buffer.byteLength(body, "latin1"));
      body += obj;
    }

    const xrefOffset = Buffer.byteLength(body, "latin1");
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }

    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Uint8Array.from(Buffer.from(body + xref + trailer, "latin1"));
  }
}
