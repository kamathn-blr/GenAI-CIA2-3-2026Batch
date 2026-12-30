import { roundDecimal } from "@/lib/billing/money";
import {
  computeOverallConfidence,
  createEmptyExtractedFields,
  createZeroConfidenceMap,
  type NormalizedExtractionResult,
} from "@/lib/extraction/schema";

const PARSER_NAME = "deterministic-text-bill-parser";
const PARSER_VERSION = "1.0.0";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function normalizeDateToken(raw: string): string | null {
  const token = raw.trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(token);
  if (m) {
    return toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(token);
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = Number(m[3]);
    // Prefer DD/MM/YYYY unless second > 12
    if (second <= 12) {
      return toIsoDate(year, second, first);
    }
    return toIsoDate(year, first, second);
  }

  // DD Mon YYYY (e.g. 01 Jan 2026)
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\s*,?\s*(\d{4})$/.exec(token);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month) {
      return toIsoDate(Number(m[3]), month, Number(m[1]));
    }
  }

  // Mon DD, YYYY (e.g. Jan 01, 2026)
  m = /^([A-Za-z]{3,9})\s+(\d{1,2})\s*,?\s*(\d{4})$/.exec(token);
  if (m) {
    const month = MONTHS[m[1].toLowerCase()];
    if (month) {
      return toIsoDate(Number(m[3]), month, Number(m[2]));
    }
  }

  return null;
}

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function detectCurrencyCode(snippet: string): {
  currency: string | null;
  confidence: number;
} {
  if (/\bINR\b/i.test(snippet) || /₹/.test(snippet) || /\bRs\.?\b/i.test(snippet)) {
    return { currency: "INR", confidence: 0.9 };
  }
  if (/\bUSD\b/i.test(snippet) || /\$/.test(snippet)) {
    return { currency: "USD", confidence: 0.85 };
  }
  if (/\bEUR\b/i.test(snippet) || /€/.test(snippet)) {
    return { currency: "EUR", confidence: 0.85 };
  }
  if (/\bGBP\b/i.test(snippet) || /£/.test(snippet)) {
    return { currency: "GBP", confidence: 0.85 };
  }
  const isoMatch = /\b(AUD|CAD|SGD)\b/i.exec(snippet);
  if (isoMatch) {
    return { currency: isoMatch[1].toUpperCase(), confidence: 0.85 };
  }
  return { currency: null, confidence: 0 };
}

const DATE_TOKEN_PATTERN =
  "(?:\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\s*,?\\s*\\d{4}|[A-Za-z]{3,9}\\s+\\d{1,2}\\s*,?\\s*\\d{4})";

/**
 * Deterministically parses extracted electricity bill text into normalized fields
 * and per-field confidence scores.
 */
export function parseBillTextDeterministically(
  rawText: string,
  defaultCurrency?: string,
): NormalizedExtractionResult {
  const fields = createEmptyExtractedFields();
  const confidence = createZeroConfidenceMap();
  const warnings: string[] = [];

  const text = rawText.replace(/\r\n/g, "\n").trim();
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    warnings.push("No readable text was found in the document.");
    return {
      fields,
      confidence,
      overallConfidence: 0,
      parserName: PARSER_NAME,
      parserVersion: PARSER_VERSION,
      warnings,
    };
  }

  // 1. Provider name
  for (const line of lines) {
    const labeled =
      /^(?:electricity\s+provider|provider|utility|supplier|company|biller)\s*[:\-]\s*(.+)$/i.exec(
        line,
      );
    if (labeled && labeled[1].trim().length >= 2) {
      fields.provider_name = labeled[1].trim().slice(0, 120);
      confidence.provider_name = 0.92;
      break;
    }
  }

  if (!fields.provider_name) {
    const knownUtility =
      /\b(BESCOM|MESCOM|HESCOM|GESCOM|CESC|TATA POWER|MSEDCL|TANGEDCO|BSES RAJDHANI|BSES YAMUNA|ADANI ELECTRICITY|PG&E|CON EDISON|DUKE ENERGY)\b/i.exec(
        text,
      );
    if (knownUtility) {
      fields.provider_name = knownUtility[1].trim().slice(0, 120);
      confidence.provider_name = 0.82;
    } else if (lines[0] && lines[0].length <= 80 && !/^\d/.test(lines[0])) {
      fields.provider_name = lines[0];
      confidence.provider_name = 0.5;
    }
  }

  // 2. Billing period dates
  const periodRegex = new RegExp(
    `(?:billing\\s*period|bill\\s*period|service\\s*period|period)\\s*[:\\-]?\\s*(${DATE_TOKEN_PATTERN})\\s*(?:to|\\-|–|—|through)\\s*(${DATE_TOKEN_PATTERN})`,
    "i",
  );
  const periodMatch = periodRegex.exec(text);
  if (periodMatch) {
    const start = normalizeDateToken(periodMatch[1]);
    const end = normalizeDateToken(periodMatch[2]);
    if (start && end && end >= start) {
      fields.billing_period_start = start;
      fields.billing_period_end = end;
      confidence.billing_period_start = 0.92;
      confidence.billing_period_end = 0.92;
    } else if (start && end) {
      warnings.push("Extracted billing period end date preceded start date.");
    }
  } else {
    const fromToRegex = new RegExp(
      `from\\s*[:\\-]?\\s*(${DATE_TOKEN_PATTERN})\\s+to\\s+(${DATE_TOKEN_PATTERN})`,
      "i",
    );
    const fromTo = fromToRegex.exec(text);
    if (fromTo) {
      const start = normalizeDateToken(fromTo[1]);
      const end = normalizeDateToken(fromTo[2]);
      if (start && end && end >= start) {
        fields.billing_period_start = start;
        fields.billing_period_end = end;
        confidence.billing_period_start = 0.8;
        confidence.billing_period_end = 0.8;
      }
    }
  }

  // 3. Due date
  const dueRegex = new RegExp(
    `(?:due\\s*date|pay\\s*by|payment\\s*due)\\s*[:\\-]?\\s*(${DATE_TOKEN_PATTERN})`,
    "i",
  );
  const dueMatch = dueRegex.exec(text);
  if (dueMatch) {
    const due = normalizeDateToken(dueMatch[1]);
    if (due) {
      fields.due_date = due;
      confidence.due_date = 0.88;
    }
  }

  // 4. Units consumed (kWh)
  const labeledKwh =
    /(?:units?\s*consumed|energy\s*consumed|total\s*units|consumption|billed\s*units|kwh\s*used)\s*[:\-]?\s*([\d,]+(?:\.\d+)?)\s*(?:kwh|units?)?/i.exec(
      text,
    );
  if (labeledKwh) {
    const num = parseNumericToken(labeledKwh[1]);
    if (num !== null) {
      fields.units_consumed_kwh = roundDecimal(num, 3);
      confidence.units_consumed_kwh = 0.92;
    }
  } else {
    const inlineKwh = /\b([\d,]+(?:\.\d+)?)\s*kWh\b/i.exec(text);
    if (inlineKwh) {
      const num = parseNumericToken(inlineKwh[1]);
      if (num !== null) {
        fields.units_consumed_kwh = roundDecimal(num, 3);
        confidence.units_consumed_kwh = 0.72;
      }
    }
  }

  // 5. Total amount & explicit currency
  const amountLineMatch =
    /(?:total\s*amount|amount\s*payable|net\s*payable|total\s*due|bill\s*amount|amount\s*due)\s*[:\-]?\s*([^\n]{1,40})/i.exec(
      text,
    );
  if (amountLineMatch) {
    const snippet = amountLineMatch[1];
    const numMatch = /([\d,]+(?:\.\d{1,2})?)/.exec(snippet);
    if (numMatch) {
      const amount = parseNumericToken(numMatch[1]);
      if (amount !== null) {
        fields.total_amount = roundDecimal(amount, 2);
        confidence.total_amount = 0.92;

        const detected = detectCurrencyCode(snippet);
        if (detected.currency) {
          fields.currency = detected.currency;
          confidence.currency = detected.confidence;
        }
      }
    }
  }

  if (!fields.currency) {
    const docCurrency = detectCurrencyCode(text);
    if (docCurrency.currency) {
      fields.currency = docCurrency.currency;
      confidence.currency = Math.min(docCurrency.confidence, 0.75);
    } else if (fields.total_amount !== null && defaultCurrency) {
      fields.currency = defaultCurrency;
      confidence.currency = 0.45;
      warnings.push(
        `Currency was not explicitly identified in text; pre-filled with your preference (${defaultCurrency}) for review.`,
      );
    }
  }

  // 6. Meter readings
  const prevMatch =
    /(?:previous|opening|old)\s*(?:meter\s*)?reading\s*[:\-]?\s*([\d,]+(?:\.\d+)?)/i.exec(
      text,
    );
  if (prevMatch) {
    const val = parseNumericToken(prevMatch[1]);
    if (val !== null) {
      fields.previous_meter_reading = roundDecimal(val, 3);
      confidence.previous_meter_reading = 0.85;
    }
  }

  const currMatch =
    /(?:current|closing|present|new)\s*(?:meter\s*)?reading\s*[:\-]?\s*([\d,]+(?:\.\d+)?)/i.exec(
      text,
    );
  if (currMatch) {
    const val = parseNumericToken(currMatch[1]);
    if (val !== null) {
      fields.current_meter_reading = roundDecimal(val, 3);
      confidence.current_meter_reading = 0.85;
    }
  }

  if (
    fields.previous_meter_reading !== null &&
    fields.current_meter_reading !== null &&
    fields.current_meter_reading < fields.previous_meter_reading
  ) {
    warnings.push(
      "Current meter reading was lower than previous reading; please verify readings.",
    );
    confidence.previous_meter_reading = 0.3;
    confidence.current_meter_reading = 0.3;
  }

  return {
    fields,
    confidence,
    overallConfidence: computeOverallConfidence(confidence),
    parserName: PARSER_NAME,
    parserVersion: PARSER_VERSION,
    warnings,
  };
}
