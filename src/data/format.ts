const MINUS = '\u2212'; // typographic minus sign for financial alignment

/**
 * Formats an integer decimal string (e.g. "-112460000" or "12345678901234567890")
 * using Indian digit grouping (last 3 digits, then pairs of 2).
 */
export function groupIndianDigits(raw: string): string {
  const trimmed = raw.trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return trimmed;

  const isNegative = trimmed.startsWith('-');
  const unsigned = trimmed.replace(/^[+-]/, '');
  const [intPart, fracPart] = unsigned.split('.');

  let grouped = intPart;
  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${lastThree}`;
  }

  const body = fracPart ? `${grouped}.${fracPart}` : grouped;
  return isNegative ? `${MINUS}${body}` : body;
}

/**
 * Formats a rupee amount with ₹ prefix and Indian grouping.
 * Accepts exact decimal strings too so values beyond MAX_SAFE_INTEGER never lose digits.
 */
export function formatInr(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '—';

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return '—';
    const isNeg = trimmed.startsWith('-');
    const grouped = groupIndianDigits(isNeg ? trimmed.slice(1) : trimmed);
    return `${isNeg ? MINUS : ''}₹${grouped}`;
  }

  if (!Number.isFinite(value)) return '—';
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: Number.isInteger(abs) ? 0 : 2,
  }).format(abs);
  return `${isNeg ? MINUS : ''}₹${formatted}`;
}

export function formatPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const isNeg = value < 0;
  const body = Math.abs(value).toFixed(digits);
  return `${isNeg ? MINUS : ''}${body}%`;
}

export function formatFactor(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(digits)}×`;
}

/**
 * Short INR label strictly for chart axes and tight SVG markers.
 * Never replaces exact INR figures in tables or drawers.
 */
export function formatCompactInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const prefix = `${isNeg ? MINUS : ''}₹`;

  if (abs === 0) return '₹0';
  if (abs >= 10_000_000) {
    const cr = abs / 10_000_000;
    const text = Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/\.?0+$/, '');
    return `${prefix}${text} Cr`;
  }
  if (abs >= 100_000) {
    const lk = abs / 100_000;
    const text = Number.isInteger(lk) ? lk.toFixed(0) : lk.toFixed(2).replace(/\.?0+$/, '');
    return `${prefix}${text} L`;
  }
  return `${prefix}${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(abs)}`;
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Formats an ISO YYYY-MM-DD date into natural human-readable English
 * (e.g. "11 July 2016" or "30 Oct 2025") without timezone drift.
 */
export function formatHumanDate(
  iso: string | null | undefined,
  style: 'long' | 'short' = 'long',
): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const year = Number(iso.slice(0, 4));
  const monthIdx = Number(iso.slice(5, 7)) - 1;
  const day = Number(iso.slice(8, 10));
  const monthName = (style === 'short' ? MONTHS_SHORT : MONTHS_LONG)[monthIdx];
  if (!monthName || day < 1 || day > 31) return '—';
  const check = new Date(Date.UTC(year, monthIdx, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIdx ||
    check.getUTCDate() !== day
  ) {
    return '—';
  }
  return `${day} ${monthName} ${year}`;
}
