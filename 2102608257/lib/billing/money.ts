/**
 * Decimal-safe arithmetic and formatting helpers for energy (kWh) and money values.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Rounds a finite numeric value to a fixed number of decimal places using integer scaling
 * to avoid binary floating-point drift on common currency/kWh precision.
 */
export function roundDecimal(value: number, decimals: number): number {
  if (!Number.isFinite(value)) {
    throw new Error("Expected finite number");
  }
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Parses a numeric value from database numeric/string representations safely.
 */
export function toFiniteNumber(value: number | string): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error("Expected finite numeric value");
  }
  return parsed;
}

/**
 * Converts a decimal currency amount into integer minor units (e.g. paise/cents).
 */
export function toMinorUnits(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100);
}

/**
 * Formats an amount with its explicit 3-letter currency code.
 */
export function formatCurrency(amount: number, currency: string): string {
  const safeAmount = roundDecimal(amount, 2);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toFixed(2)}`;
  }
}

/**
 * Formats an energy value in kWh.
 */
export function formatKwh(kwh: number): string {
  const safe = roundDecimal(kwh, 3);
  return `${safe.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })} kWh`;
}

/**
 * Computes inclusive billing period length in days from YYYY-MM-DD dates.
 * Returns at least 1 when start === end.
 */
export function calculateBillingDays(startDate: string, endDate: string): number {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    throw new Error("Invalid billing period dates");
  }
  return Math.round((endMs - startMs) / DAY_MS) + 1;
}

/**
 * Calculates daily average kWh over an inclusive billing period.
 */
export function calculateDailyAverageKwh(
  unitsKwh: number,
  startDate: string,
  endDate: string,
): number {
  const days = calculateBillingDays(startDate, endDate);
  return roundDecimal(unitsKwh / days, 2);
}
