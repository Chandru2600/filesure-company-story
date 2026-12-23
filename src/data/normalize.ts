import type {
  AnomalyThresholds,
  CompanyDataset,
  DataIssue,
  DatasetCoverage,
  DirectorSummary,
  FinancialYearSummary,
  LoanRecordGroup,
  MonetaryValue,
  NormalizedFiling,
  ParsedDate,
  RawRecordEntry,
  ShareholderSnapshot,
  TransformationEntry,
  YearComparison,
} from './types';

export const DEFAULT_THRESHOLDS: AnomalyThresholds = {
  /**
   * Heuristic threshold — NOT proof of an incorrect filing.
   * Flags consecutive FY revenue swings of >= 25x (drop or rise) for human review,
   * catching 100x-scale unit mismatches (such as 71.60x) without flagging
   * ordinary 2x-5x early-stage scaling.
   */
  suspiciousUnitChangeFactor: 25,
  /**
   * Supporting diagnostic only: margin spread <= 5 percentage points when a
   * large factor swing occurs. Never modifies or infers reported figures.
   */
  similarMarginSpreadPctPoints: 5,
};

/** Power-of-10 shift for known INR reporting units (keeps exact decimal scaling). */
const UNIT_POWERS: Record<string, { canonical: string; power: number; multiplier: number }> = {
  rupee: { canonical: 'rupees', power: 0, multiplier: 1 },
  rupees: { canonical: 'rupees', power: 0, multiplier: 1 },
  inr: { canonical: 'rupees', power: 0, multiplier: 1 },
  thousand: { canonical: 'thousands', power: 3, multiplier: 1_000 },
  thousands: { canonical: 'thousands', power: 3, multiplier: 1_000 },
  lakh: { canonical: 'lakhs', power: 5, multiplier: 100_000 },
  lakhs: { canonical: 'lakhs', power: 5, multiplier: 100_000 },
  lac: { canonical: 'lakhs', power: 5, multiplier: 100_000 },
  lacs: { canonical: 'lakhs', power: 5, multiplier: 100_000 },
  crore: { canonical: 'crores', power: 7, multiplier: 10_000_000 },
  crores: { canonical: 'crores', power: 7, multiplier: 10_000_000 },
  cr: { canonical: 'crores', power: 7, multiplier: 10_000_000 },
};

const KNOWN_FORMS = new Set([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director left',
  'Director joined',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Validates real calendar dates (rejects 2021-02-30, month 13, day 32, etc.). */
function isRealCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function formatIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Indian financial year (April 1 – March 31) containing an ISO calendar date. */
export function getIndianFyFromIsoDate(iso: string | null): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function isValidFinancialYearLabel(fy: string | null): boolean {
  if (!fy) return false;
  const match = /^(\d{4})-(\d{2})$/.exec(fy);
  if (!match) return false;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  return endShort === (startYear + 1) % 100;
}

function parseFyStartYear(fy: string): number {
  return Number(fy.slice(0, 4));
}

function buildFyLabel(startYear: number): string {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function parseFilingDate(raw: unknown): ParsedDate {
  if (typeof raw !== 'string') {
    return { raw: raw === undefined ? null : String(raw), iso: null, format: 'invalid', fyWindow: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { raw: trimmed, iso: null, format: 'invalid', fyWindow: null };
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const [y, m, d] = [Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3])];
    if (isRealCalendarDate(y, m, d)) {
      const iso = formatIso(y, m, d);
      return { raw: trimmed, iso, format: 'iso', fyWindow: getIndianFyFromIsoDate(iso) };
    }
    return { raw: trimmed, iso: null, format: 'invalid', fyWindow: null };
  }

  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const [d, m, y] = [Number(dmyMatch[1]), Number(dmyMatch[2]), Number(dmyMatch[3])];
    if (isRealCalendarDate(y, m, d)) {
      const iso = formatIso(y, m, d);
      return { raw: trimmed, iso, format: 'dmy_slash', fyWindow: getIndianFyFromIsoDate(iso) };
    }
    return { raw: trimmed, iso: null, format: 'invalid', fyWindow: null };
  }

  return { raw: trimmed, iso: null, format: 'invalid', fyWindow: null };
}

/** Whole calendar days from isoA to isoB (isoB - isoA), UTC-safe against DST. */
function diffDays(isoA: string, isoB: string): number {
  const toUtcMs = (iso: string) =>
    Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((toUtcMs(isoB) - toUtcMs(isoA)) / 86_400_000);
}

/**
 * Expands a finite JS number (including scientific notation like 1.5e12 or 5e-7)
 * into sign + unsigned digit string + decimal fraction length without losing precision.
 */
function numberToDecimalParts(value: number): { negative: boolean; digits: string; fracLen: number } {
  const negative = value < 0;
  const raw = Math.abs(value).toString();
  const [mantissa, expPart] = raw.toLowerCase().split('e');
  const exponent = expPart ? Number(expPart) : 0;
  const [intStr, fracStr = ''] = mantissa.split('.');
  const digits = (intStr + fracStr).replace(/^0+/, '') || '0';
  const fracLen = fracStr.length - exponent;
  if (fracLen >= 0) {
    return { negative, digits, fracLen };
  }
  return { negative, digits: digits === '0' ? '0' : digits + '0'.repeat(-fracLen), fracLen: 0 };
}

/**
 * Scales a value by a known unit power of 10 using exact decimal string shifting
 * (no IEEE-754 drift such as 412.9 * 100000 = 41289999.99999999).
 */
export function scaleToInr(rawValue: unknown, rawUnit: string | null): MonetaryValue {
  const normalizedKey = rawUnit ? rawUnit.trim().toLowerCase() : '';
  const unitSpec = normalizedKey ? UNIT_POWERS[normalizedKey] : undefined;

  const base: MonetaryValue = {
    rawValue,
    rawUnit,
    normalizedUnit: unitSpec?.canonical ?? null,
    multiplier: unitSpec?.multiplier ?? null,
    inr: null,
    exactRupees: null,
    exceedsSafeInteger: false,
    hasSubRupeeFraction: false,
  };

  if (!unitSpec) return base;
  const num = asFiniteNumber(rawValue);
  if (num === null) return base;

  if (num === 0) {
    return { ...base, inr: 0, exactRupees: '0' };
  }

  const { negative, digits, fracLen } = numberToDecimalParts(num);
  const netFracLen = fracLen - unitSpec.power;
  const sign = negative ? '-' : '';

  let exactRupees: string;
  let hasSubRupeeFraction = false;
  if (netFracLen <= 0) {
    exactRupees = sign + digits + '0'.repeat(-netFracLen);
  } else {
    const padded = digits.padStart(netFracLen + 1, '0');
    const intPart = padded.slice(0, padded.length - netFracLen);
    const fracPart = padded.slice(padded.length - netFracLen).replace(/0+$/, '');
    hasSubRupeeFraction = fracPart.length > 0;
    exactRupees = sign + (fracPart ? `${intPart}.${fracPart}` : intPart);
  }

  if (!hasSubRupeeFraction) {
    const asBigInt = BigInt(exactRupees);
    const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);
    if (asBigInt <= maxSafe && asBigInt >= -maxSafe) {
      return { ...base, inr: Number(asBigInt), exactRupees, exceedsSafeInteger: false, hasSubRupeeFraction: false };
    }
    return { ...base, inr: null, exactRupees, exceedsSafeInteger: true, hasSubRupeeFraction: false };
  }

  const asFloat = Number(exactRupees);
  const safe = Number.isFinite(asFloat) && Math.abs(asFloat) <= Number.MAX_SAFE_INTEGER;
  return {
    ...base,
    inr: safe ? asFloat : null,
    exactRupees,
    exceedsSafeInteger: !safe,
    hasSubRupeeFraction: true,
  };
}

function addIssue(
  issues: DataIssue[],
  filingByIndex: Map<number, NormalizedFiling>,
  issue: Omit<DataIssue, 'id'>,
): void {
  const id = `ISS-${String(issues.length + 1).padStart(2, '0')}`;
  issues.push({ id, ...issue });
  for (const idx of issue.sourceIndices) {
    const rec = filingByIndex.get(idx);
    if (rec && !rec.issueCodes.includes(issue.code)) {
      rec.issueCodes.push(issue.code);
    }
  }
}

function buildPayloadSignature(f: NormalizedFiling): string {
  return JSON.stringify({
    id: f.id,
    form: f.form,
    filedIso: f.filed.iso,
    reportedFy: f.reportedFy,
    unit: f.unit ? f.unit.trim().toLowerCase() : null,
    revenue: f.revenue?.exactRupees ?? f.revenue?.rawValue ?? null,
    profit: f.profit?.exactRupees ?? f.profit?.rawValue ?? null,
    shareholders: f.shareholders,
    directors: f.directors,
    capital: f.capital?.exactRupees ?? f.capital?.rawValue ?? null,
    personName: f.personName,
    shares: f.shares,
    raised: f.raised?.exactRupees ?? f.raised?.rawValue ?? null,
    lender: f.lender ? f.lender.toLowerCase() : null,
    loanAmount: f.loanAmount?.exactRupees ?? f.loanAmount?.rawValue ?? null,
    note: f.note,
  });
}

function computeComparison(
  prev: FinancialYearSummary | undefined,
  curr: FinancialYearSummary | undefined,
): YearComparison | null {
  if (!prev || !curr || !prev.hasAccounts || !curr.hasAccounts) return null;
  const pr = prev.revenueInr;
  const cr = curr.revenueInr;
  const pp = prev.profitInr;
  const cp = curr.profitInr;

  const revenueDiffInr = pr !== null && cr !== null ? cr - pr : null;
  const revenuePctChange = pr !== null && cr !== null && pr !== 0 ? ((cr - pr) / Math.abs(pr)) * 100 : null;
  const revenueDropFactor = pr !== null && cr !== null && pr > 0 && cr > 0 && cr < pr ? pr / cr : null;
  const revenueRiseFactor = pr !== null && cr !== null && pr > 0 && cr > 0 && cr > pr ? cr / pr : null;

  const profitDiffInr = pp !== null && cp !== null ? cp - pp : null;
  const profitPctChange = pp !== null && cp !== null && pp !== 0 ? ((cp - pp) / Math.abs(pp)) * 100 : null;
  const profitDropFactor =
    pp !== null && cp !== null && pp > 0 && cp > 0 && cp < pp ? pp / cp : null;
  const profitRiseFactor =
    pp !== null && cp !== null && pp > 0 && cp > 0 && cp > pp ? cp / pp : null;

  const marginSpreadPctPoints =
    prev.profitMarginPct !== null && curr.profitMarginPct !== null
      ? Math.abs(curr.profitMarginPct - prev.profitMarginPct)
      : null;

  return {
    previousFy: prev.financialYear,
    revenueDiffInr,
    revenuePctChange,
    revenueDropFactor,
    revenueRiseFactor,
    profitDiffInr,
    profitPctChange,
    profitDropFactor,
    profitRiseFactor,
    marginSpreadPctPoints,
  };
}

function formatRatio2(n: number | null): string {
  return n !== null && Number.isFinite(n) ? n.toFixed(2) : 'N/A';
}

function checkMonetaryIssues(
  money: MonetaryValue,
  fieldLabel: string,
  filing: NormalizedFiling,
  issues: DataIssue[],
  filingByIndex: Map<number, NormalizedFiling>,
  transformations: TransformationEntry[],
): void {
  if (!money.normalizedUnit) {
    addIssue(issues, filingByIndex, {
      code: 'unknown_unit',
      category: 'confirmed_error',
      title: `Unknown or missing unit on ${filing.id ?? 'filing'}`,
      message: `${fieldLabel} unit "${money.rawUnit ?? ''}" is not recognised; INR conversion skipped without guessing.`,
      filingIds: filing.id ? [filing.id] : [],
      sourceIndices: [filing.sourceIndex],
      details: { field: fieldLabel, rawUnit: money.rawUnit },
    });
    return;
  }

  if (money.exactRupees === null) {
    addIssue(issues, filingByIndex, {
      code: 'invalid_numeric',
      category: 'confirmed_error',
      title: `Invalid ${fieldLabel} value on ${filing.id ?? 'filing'}`,
      message: `${fieldLabel} value "${String(money.rawValue)}" is not a valid finite number; excluded from totals and ratios.`,
      filingIds: filing.id ? [filing.id] : [],
      sourceIndices: [filing.sourceIndex],
      details: { field: fieldLabel },
    });
    return;
  }

  if (money.exceedsSafeInteger) {
    addIssue(issues, filingByIndex, {
      code: 'large_magnitude',
      category: 'unverified',
      title: `Extremely large ${fieldLabel} value on ${filing.id ?? 'filing'}`,
      message: `${fieldLabel} exceeds JS safe integer precision; exact rupee digits are preserved as text (${money.exactRupees}).`,
      filingIds: filing.id ? [filing.id] : [],
      sourceIndices: [filing.sourceIndex],
      details: { field: fieldLabel, exactRupees: money.exactRupees },
    });
  }

  if (money.multiplier !== null && money.multiplier !== 1) {
    transformations.push({
      sourceIndex: filing.sourceIndex,
      filingId: filing.id,
      action: 'unit_converted',
      field: fieldLabel,
      before: `${String(money.rawValue)} ${money.rawUnit ?? money.normalizedUnit}`,
      after: `${money.exactRupees} INR`,
      reason: `Exact decimal scaling by ${money.multiplier.toLocaleString('en-IN')} (${money.normalizedUnit} to rupees).`,
    });
  }
}

/**
 * Pure, immutable processor for a company filings JSON object.
 * Never mutates input; preserves all raw records and logs every transformation.
 */
export function processCompanyFilings(
  input: unknown,
  customThresholds: Partial<AnomalyThresholds> = {},
): CompanyDataset {
  const thresholds: AnomalyThresholds = { ...DEFAULT_THRESHOLDS, ...customThresholds };
  const issues: DataIssue[] = [];
  const transformations: TransformationEntry[] = [];
  const filingByIndex = new Map<number, NormalizedFiling>();

  const root = isPlainObject(input) ? input : {};
  const company = asNonEmptyString(root.company);
  const disclaimer = asNonEmptyString(root.note);
  const rawArray = Array.isArray(root.filings) ? root.filings : [];

  const rawRecords: RawRecordEntry[] = rawArray.map((raw, sourceIndex) => ({
    sourceIndex,
    raw,
  }));

  // 1. Parse every raw entry without dropping or mutating anything.
  const filings: NormalizedFiling[] = rawRecords.map(({ sourceIndex, raw }) => {
    if (!isPlainObject(raw)) {
      const invalid: NormalizedFiling = {
        sourceIndex,
        raw,
        id: null,
        form: null,
        filed: { raw: null, iso: null, format: 'invalid', fyWindow: null },
        reportedFy: null,
        reportedFyValid: false,
        status: 'invalid',
        mergedIntoSourceIndex: null,
        supersededById: null,
        supersededBySourceIndex: null,
        note: null,
        issueCodes: [],
        unit: null,
        revenue: null,
        profit: null,
        shareholders: null,
        directors: null,
        capital: null,
        personName: null,
        shares: null,
        raised: null,
        lender: null,
        loanAmount: null,
      };
      filingByIndex.set(sourceIndex, invalid);
      addIssue(issues, filingByIndex, {
        code: 'malformed_record',
        category: 'confirmed_error',
        title: `Malformed record at source index ${sourceIndex}`,
        message: 'Entry is not a valid JSON object; preserved in raw records and skipped from calculations.',
        filingIds: [],
        sourceIndices: [sourceIndex],
      });
      transformations.push({
        sourceIndex,
        filingId: null,
        action: 'record_rejected',
        field: 'record',
        before: typeof raw,
        after: 'invalid',
        reason: 'Non-object array element cannot be normalized.',
      });
      return invalid;
    }

    const id = asNonEmptyString(raw.id);
    const form = asNonEmptyString(raw.form);
    const filed = parseFilingDate(raw.filed);
    const rawFy = raw.financial_year;
    const reportedFy = asNonEmptyString(rawFy);
    const reportedFyValid = reportedFy === null ? rawFy === null || rawFy === undefined : isValidFinancialYearLabel(reportedFy);
    const note = asNonEmptyString(raw.note);

    const isInvalidHeader = !id || !form;
    const unit = asNonEmptyString(raw.unit);

    const normalized: NormalizedFiling = {
      sourceIndex,
      raw,
      id,
      form,
      filed,
      reportedFy,
      reportedFyValid,
      status: isInvalidHeader ? 'invalid' : 'active',
      mergedIntoSourceIndex: null,
      supersededById: null,
      supersededBySourceIndex: null,
      note,
      issueCodes: [],
      unit,
      revenue: form === 'Accounts' ? scaleToInr(raw.revenue, unit) : null,
      profit: form === 'Accounts' ? scaleToInr(raw.profit, unit) : null,
      shareholders: form === 'Annual return' ? asFiniteNumber(raw.shareholders) : null,
      directors:
        form === 'Incorporation' && Array.isArray(raw.directors)
          ? raw.directors.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).map((d) => d.trim())
          : null,
      capital: form === 'Incorporation' && 'capital_inr' in raw ? scaleToInr(raw.capital_inr, 'rupees') : null,
      personName: form === 'Director left' || form === 'Director joined' ? asNonEmptyString(raw.name) : null,
      shares: form === 'Share allotment' ? asFiniteNumber(raw.shares) : null,
      raised: form === 'Share allotment' && 'raised_inr' in raw ? scaleToInr(raw.raised_inr, 'rupees') : null,
      lender: form === 'Loan registered' || form === 'Loan repaid' ? asNonEmptyString(raw.lender) : null,
      loanAmount:
        (form === 'Loan registered' || form === 'Loan repaid') && 'amount_inr' in raw
          ? scaleToInr(raw.amount_inr, 'rupees')
          : null,
    };

    filingByIndex.set(sourceIndex, normalized);

    if (isInvalidHeader) {
      addIssue(issues, filingByIndex, {
        code: 'malformed_record',
        category: 'confirmed_error',
        title: `Missing required id or form at source index ${sourceIndex}`,
        message: 'Record is missing a valid id or form field; preserved verbatim and excluded from aggregates.',
        filingIds: id ? [id] : [],
        sourceIndices: [sourceIndex],
      });
      transformations.push({
        sourceIndex,
        filingId: id,
        action: 'record_rejected',
        field: !id ? 'id' : 'form',
        before: String(!id ? raw.id : raw.form),
        after: 'invalid',
        reason: 'Required identifier or form type is missing or empty.',
      });
    } else if (form && !KNOWN_FORMS.has(form)) {
      addIssue(issues, filingByIndex, {
        code: 'unknown_form',
        category: 'valid_variation',
        title: `Unrecognised form type "${form}" (${id})`,
        message: `Form "${form}" is preserved in the timeline and raw records without custom parsing.`,
        filingIds: [id],
        sourceIndices: [sourceIndex],
      });
    }

    if (filed.format === 'dmy_slash' && filed.iso) {
      addIssue(issues, filingByIndex, {
        code: 'non_iso_date',
        category: 'processing_issue',
        title: `Non-ISO date format on ${id ?? `index ${sourceIndex}`}`,
        message: `Date "${filed.raw}" uses DD/MM/YYYY instead of YYYY-MM-DD; normalized to ${filed.iso}.`,
        filingIds: id ? [id] : [],
        sourceIndices: [sourceIndex],
        details: { rawDate: filed.raw, normalizedDate: filed.iso },
      });
      transformations.push({
        sourceIndex,
        filingId: id,
        action: 'date_normalized',
        field: 'filed',
        before: filed.raw ?? '',
        after: filed.iso,
        reason: 'Converted DD/MM/YYYY date text to ISO YYYY-MM-DD.',
      });
    } else if (filed.format === 'invalid') {
      addIssue(issues, filingByIndex, {
        code: 'invalid_date',
        category: 'confirmed_error',
        title: `Invalid filing date on ${id ?? `index ${sourceIndex}`}`,
        message: `Date "${filed.raw ?? ''}" could not be parsed as a valid calendar date.`,
        filingIds: id ? [id] : [],
        sourceIndices: [sourceIndex],
        details: { rawDate: filed.raw },
      });
    }

    if (reportedFy !== null && !reportedFyValid) {
      addIssue(issues, filingByIndex, {
        code: 'invalid_financial_year',
        category: 'confirmed_error',
        title: `Invalid financial year "${reportedFy}" (${id ?? `index ${sourceIndex}`})`,
        message: `Financial year "${reportedFy}" does not match consecutive April-March YYYY-YY format.`,
        filingIds: id ? [id] : [],
        sourceIndices: [sourceIndex],
      });
    }

    return normalized;
  });

  // 2. Dynamic array-order check (on raw sequence order, before deduplication/sorting).
  let prevDated: NormalizedFiling | null = null;
  for (const rec of filings) {
    if (!rec.filed.iso) continue;
    if (prevDated && prevDated.filed.iso && prevDated.filed.iso > rec.filed.iso) {
      addIssue(issues, filingByIndex, {
        code: 'array_out_of_order',
        category: 'processing_issue',
        title: `Source array out of filing-date order (${prevDated.id ?? prevDated.sourceIndex} before ${rec.id ?? rec.sourceIndex})`,
        message: `${prevDated.id ?? `Index ${prevDated.sourceIndex}`} (${prevDated.filed.iso}) appears before ${rec.id ?? `index ${rec.sourceIndex}`} (${rec.filed.iso}) in the raw array.`,
        filingIds: [prevDated.id, rec.id].filter((x): x is string => x !== null),
        sourceIndices: [prevDated.sourceIndex, rec.sourceIndex],
      });
    }
    prevDated = rec;
  }

  // 3. Dynamic duplicate detection by filing id + normalized payload.
  const byId = new Map<string, NormalizedFiling[]>();
  for (const rec of filings) {
    if (rec.status === 'invalid' || !rec.id) continue;
    const list = byId.get(rec.id) ?? [];
    list.push(rec);
    byId.set(rec.id, list);
  }

  for (const [id, group] of byId.entries()) {
    if (group.length <= 1) continue;
    const signatures = new Set(group.map(buildPayloadSignature));
    if (signatures.size === 1) {
      // Identical payload: keep ISO-formatted record as canonical (else earliest source index).
      const canonical = group.find((r) => r.filed.format === 'iso') ?? group[0];
      const mergedIndices: number[] = [];
      for (const rec of group) {
        if (rec.sourceIndex === canonical.sourceIndex) continue;
        rec.status = 'duplicate_merged';
        rec.mergedIntoSourceIndex = canonical.sourceIndex;
        mergedIndices.push(rec.sourceIndex);
        transformations.push({
          sourceIndex: rec.sourceIndex,
          filingId: rec.id,
          action: 'duplicate_merged',
          field: 'record',
          before: `sourceIndex ${rec.sourceIndex} (filed "${rec.filed.raw ?? ''}")`,
          after: `merged into sourceIndex ${canonical.sourceIndex} (filed "${canonical.filed.raw ?? ''}")`,
          reason: 'Identical filing ID, form, normalized date, financial year, and values.',
        });
      }
      addIssue(issues, filingByIndex, {
        code: 'duplicate_record',
        category: 'confirmed_error',
        title: `Duplicate record merged for ${id}`,
        message: `${group.length} identical records share ID ${id} (source indices ${group.map((r) => r.sourceIndex).join(', ')}); counted once while preserving all raw entries.`,
        filingIds: [id],
        sourceIndices: group.map((r) => r.sourceIndex),
        details: { canonicalSourceIndex: canonical.sourceIndex, mergedSourceIndices: mergedIndices.map(String) },
      });
    } else {
      addIssue(issues, filingByIndex, {
        code: 'conflicting_duplicate_id',
        category: 'confirmed_error',
        title: `Conflicting records share filing ID ${id}`,
        message: `${group.length} records share ID ${id} with different values; none were merged automatically.`,
        filingIds: [id],
        sourceIndices: group.map((r) => r.sourceIndex),
      });
    }
  }

  // 4. Unit conversion checks & logs for active records (run after duplicate merge so logs match active/canonical data cleanly).
  for (const rec of filings) {
    if (rec.status !== 'active') continue;
    if (rec.form === 'Accounts') {
      if (rec.revenue) checkMonetaryIssues(rec.revenue, 'revenue', rec, issues, filingByIndex, transformations);
      if (rec.profit) checkMonetaryIssues(rec.profit, 'profit', rec, issues, filingByIndex, transformations);
    } else if (rec.form === 'Incorporation' && rec.capital) {
      checkMonetaryIssues(rec.capital, 'capital_inr', rec, issues, filingByIndex, transformations);
    } else if (rec.form === 'Share allotment' && rec.raised) {
      checkMonetaryIssues(rec.raised, 'raised_inr', rec, issues, filingByIndex, transformations);
    } else if ((rec.form === 'Loan registered' || rec.form === 'Loan repaid') && rec.loanAmount) {
      checkMonetaryIssues(rec.loanAmount, 'amount_inr', rec, issues, filingByIndex, transformations);
    }
  }

  // 5. Dynamic revision detection for Accounts sharing the same valid reported financial_year.
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  for (const rec of filings) {
    if (rec.status !== 'active' || rec.form !== 'Accounts' || !rec.reportedFy || !rec.reportedFyValid) continue;
    const list = accountsByFy.get(rec.reportedFy) ?? [];
    list.push(rec);
    accountsByFy.set(rec.reportedFy, list);
  }

  for (const [fy, group] of accountsByFy.entries()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => {
      if (a.filed.iso && b.filed.iso && a.filed.iso !== b.filed.iso) {
        return a.filed.iso.localeCompare(b.filed.iso);
      }
      const aRev = a.note?.toLowerCase().includes('revis') ? 1 : 0;
      const bRev = b.note?.toLowerCase().includes('revis') ? 1 : 0;
      if (aRev !== bRev) return aRev - bRev;
      return a.sourceIndex - b.sourceIndex;
    });

    const winner = sorted[sorted.length - 1];
    winner.status = 'revised';
    const earlier = sorted.slice(0, -1);

    for (const oldRec of earlier) {
      oldRec.status = 'superseded';
      oldRec.supersededById = winner.id;
      oldRec.supersededBySourceIndex = winner.sourceIndex;
      transformations.push({
        sourceIndex: oldRec.sourceIndex,
        filingId: oldRec.id,
        action: 'revision_selected',
        field: `Accounts (${fy})`,
        before: `${oldRec.id ?? `index ${oldRec.sourceIndex}`} (filed ${oldRec.filed.iso ?? 'unknown'})`,
        after: `${winner.id ?? `index ${winner.sourceIndex}`} (filed ${winner.filed.iso ?? 'unknown'})`,
        reason: 'Selected later Accounts filing for the same financial_year (inferred from matching form, financial_year, filing date, and revision note when present).',
      });
    }

    const prev = earlier[earlier.length - 1];
    const revDelta =
      winner.revenue?.inr !== null &&
      winner.revenue?.inr !== undefined &&
      prev.revenue?.inr !== null &&
      prev.revenue?.inr !== undefined
        ? winner.revenue.inr - prev.revenue.inr
        : null;
    const profDelta =
      winner.profit?.inr !== null &&
      winner.profit?.inr !== undefined &&
      prev.profit?.inr !== null &&
      prev.profit?.inr !== undefined
        ? winner.profit.inr - prev.profit.inr
        : null;

    addIssue(issues, filingByIndex, {
      code: 'revision_pair',
      category: 'valid_variation',
      title: `Revised Accounts for FY ${fy} (${winner.id ?? winner.sourceIndex})`,
      message: `${winner.id ?? `index ${winner.sourceIndex}`} supersedes ${earlier.map((r) => r.id ?? `index ${r.sourceIndex}`).join(', ')} for FY ${fy}; earlier filing is kept for history and not double-counted.`,
      filingIds: [...earlier, winner].map((r) => r.id).filter((x): x is string => x !== null),
      sourceIndices: [...earlier, winner].map((r) => r.sourceIndex),
      details: {
        financialYear: fy,
        revenueDiffInr: revDelta,
        profitDiffInr: profDelta,
      },
    });
  }

  // 6. Chronological view (normalized filed date ascending, invalid dates last).
  const chronologicalFilings = [...filings].sort((a, b) => {
    if (a.filed.iso && b.filed.iso) {
      if (a.filed.iso !== b.filed.iso) return a.filed.iso.localeCompare(b.filed.iso);
      // Tie-break on same day: Director left before Director joined for clean handover reading.
      const order = (f: NormalizedFiling) => (f.form === 'Director left' ? 0 : f.form === 'Director joined' ? 1 : 2);
      if (order(a) !== order(b)) return order(a) - order(b);
      return a.sourceIndex - b.sourceIndex;
    }
    if (a.filed.iso) return -1;
    if (b.filed.iso) return 1;
    return a.sourceIndex - b.sourceIndex;
  });

  // 7. Determine contiguous Indian FY span dynamically from valid reported FYs & incorporation date.
  const fyStartYears: number[] = [];
  for (const rec of filings) {
    if (rec.status === 'invalid' || rec.status === 'duplicate_merged') continue;
    if (rec.reportedFy && rec.reportedFyValid) fyStartYears.push(parseFyStartYear(rec.reportedFy));
    if (rec.form === 'Incorporation' && rec.filed.fyWindow) fyStartYears.push(parseFyStartYear(rec.filed.fyWindow));
  }

  const years: FinancialYearSummary[] = [];
  if (fyStartYears.length > 0) {
    const minStart = Math.min(...fyStartYears);
    const maxStart = Math.max(...fyStartYears);
    for (let y = minStart; y <= maxStart; y += 1) {
      const fy = buildFyLabel(y);
      const acctCandidates = filings.filter(
        (r) =>
          (r.status === 'active' || r.status === 'revised') &&
          r.form === 'Accounts' &&
          r.reportedFy === fy,
      );
      const activeAccount = acctCandidates[acctCandidates.length - 1] ?? null;
      const supersededAccounts = filings.filter(
        (r) => r.status === 'superseded' && r.form === 'Accounts' && r.reportedFy === fy,
      );
      const annualReturn =
        filings.find(
          (r) =>
            r.status === 'active' &&
            r.form === 'Annual return' &&
            r.reportedFy === fy,
        ) ?? null;

      const revenueInr = activeAccount?.revenue?.inr ?? null;
      const profitInr = activeAccount?.profit?.inr ?? null;
      const revenueExactRupees = activeAccount?.revenue?.exactRupees ?? null;
      const profitExactRupees = activeAccount?.profit?.exactRupees ?? null;

      const isZeroRevenue = revenueExactRupees === '0';
      const profitMarginPct =
        revenueInr !== null && profitInr !== null && revenueInr !== 0
          ? (profitInr / revenueInr) * 100
          : null;

      const lastSuperseded = supersededAccounts[supersededAccounts.length - 1] ?? null;
      const revisionDelta =
        activeAccount && lastSuperseded
          ? {
              revenueDiffInr:
                revenueInr !== null &&
                lastSuperseded.revenue?.inr !== null &&
                lastSuperseded.revenue?.inr !== undefined
                  ? revenueInr - lastSuperseded.revenue.inr
                  : null,
              profitDiffInr:
                profitInr !== null &&
                lastSuperseded.profit?.inr !== null &&
                lastSuperseded.profit?.inr !== undefined
                  ? profitInr - lastSuperseded.profit.inr
                  : null,
              previousFilingId: lastSuperseded.id,
            }
          : null;

      const eventsFiledInWindow = chronologicalFilings.filter(
        (r) =>
          r.status !== 'invalid' &&
          r.status !== 'duplicate_merged' &&
          r.reportedFy === null &&
          r.filed.fyWindow === fy,
      );

      const crossPeriodFilings = chronologicalFilings.filter(
        (r) =>
          r.status !== 'invalid' &&
          r.status !== 'duplicate_merged' &&
          r.reportedFy !== null &&
          r.reportedFy !== fy &&
          r.filed.fyWindow === fy,
      );

      years.push({
        financialYear: fy,
        hasAccounts: activeAccount !== null,
        hasAnnualReturn: annualReturn !== null,
        isFlagged: false,
        flagReasons: [],
        isRevised: activeAccount?.status === 'revised',
        isZeroRevenue,
        isLoss: profitExactRupees !== null && profitExactRupees.startsWith('-'),
        activeAccount,
        supersededAccounts,
        revisionDelta,
        annualReturn,
        revenueInr,
        revenueExactRupees,
        profitInr,
        profitExactRupees,
        profitMarginPct,
        eventsFiledInWindow,
        crossPeriodFilings,
        vsPrevious: null,
        vsNext: null,
      });
    }
  }

  // 8. Compute adjacent FY comparisons & dynamic unit-mismatch anomaly detection.
  for (let i = 0; i < years.length; i += 1) {
    years[i].vsPrevious = i > 0 ? computeComparison(years[i - 1], years[i]) : null;
    years[i].vsNext = i < years.length - 1 ? computeComparison(years[i], years[i + 1]) : null;
  }

  const flaggedFySet = new Set<string>();
  for (let i = 0; i < years.length; i += 1) {
    const row = years[i];
    if (!row.hasAccounts || !row.activeAccount) continue;
    const prev = i > 0 ? years[i - 1] : undefined;
    const next = i < years.length - 1 ? years[i + 1] : undefined;

    const dropVsPrev = row.vsPrevious?.revenueDropFactor ?? null;
    const reboundVsNext = row.vsNext?.revenueRiseFactor ?? null;

    // A sharp drop vs. previous FY (>= threshold), optionally reinforced by a sharp rebound next FY.
    const isSharpDrop = dropVsPrev !== null && dropVsPrev >= thresholds.suspiciousUnitChangeFactor;
    // A sharp rise vs. previous FY when there is NO sharp drop next FY (prevents double-flagging the recovery year after a suspected drop).
    const isIsolatedSharpRise =
      !isSharpDrop &&
      (row.vsPrevious?.revenueRiseFactor ?? 0) >= thresholds.suspiciousUnitChangeFactor &&
      !(prev?.vsPrevious?.revenueDropFactor !== null &&
        prev?.vsPrevious?.revenueDropFactor !== undefined &&
        prev.vsPrevious.revenueDropFactor >= thresholds.suspiciousUnitChangeFactor);
    // Catch an anomaly in the very first reported year if it jumps by >= threshold into year 2.
    const isFirstYearAnomalousLow =
      i === 0 &&
      (row.vsNext?.revenueRiseFactor ?? 0) >= thresholds.suspiciousUnitChangeFactor;

    if (isSharpDrop || isIsolatedSharpRise || isFirstYearAnomalousLow) {
      flaggedFySet.add(row.financialYear);
      const unitChangedFromPrev =
        prev?.activeAccount?.unit &&
        row.activeAccount.unit &&
        prev.activeAccount.unit.trim().toLowerCase() !== row.activeAccount.unit.trim().toLowerCase();

      const parts: string[] = [];
      if (isSharpDrop && prev) {
        parts.push(
          `Revenue fell by a factor of ${formatRatio2(dropVsPrev)} vs. FY ${prev.financialYear}`,
        );
        if (row.vsPrevious?.profitDropFactor !== null && row.vsPrevious?.profitDropFactor !== undefined) {
          parts.push(`profit fell by a factor of ${formatRatio2(row.vsPrevious.profitDropFactor)}`);
        }
      }
      if (reboundVsNext !== null && reboundVsNext >= thresholds.suspiciousUnitChangeFactor && next) {
        parts.push(
          `next year (FY ${next.financialYear}) rose by a factor of ${formatRatio2(reboundVsNext)}`,
        );
      }
      if (isIsolatedSharpRise && prev) {
        parts.push(
          `Revenue rose by a factor of ${formatRatio2(row.vsPrevious?.revenueRiseFactor ?? null)} vs. FY ${prev.financialYear}`,
        );
      }
      if (isFirstYearAnomalousLow && next) {
        parts.push(
          `next year (FY ${next.financialYear}) rose by a factor of ${formatRatio2(row.vsNext?.revenueRiseFactor ?? null)}`,
        );
      }
      if (unitChangedFromPrev) {
        parts.push(`unit changed from "${prev?.activeAccount?.unit}" to "${row.activeAccount.unit}"`);
      }

      const marginNote =
        row.vsPrevious?.marginSpreadPctPoints !== null &&
        row.vsPrevious?.marginSpreadPctPoints !== undefined &&
        row.vsPrevious.marginSpreadPctPoints <= thresholds.similarMarginSpreadPctPoints
          ? ` (margin stayed within ${row.vsPrevious.marginSpreadPctPoints.toFixed(2)} pp)`
          : '';

      const reason = `Possible unit mismatch (unverified — heuristic ${thresholds.suspiciousUnitChangeFactor}× swing check, not proof of an incorrect filing): ${parts.join('; ')}${marginNote}. Reported figure preserved unchanged.`;
      row.isFlagged = true;
      row.flagReasons.push(reason);

      addIssue(issues, filingByIndex, {
        code: 'possible_unit_mismatch',
        category: 'unverified',
        title: `Possible unit mismatch in FY ${row.financialYear} (${row.activeAccount.id ?? `index ${row.activeAccount.sourceIndex}`})`,
        message: reason,
        filingIds: row.activeAccount.id ? [row.activeAccount.id] : [],
        sourceIndices: [row.activeAccount.sourceIndex],
        details: {
          financialYear: row.financialYear,
          reportedUnit: row.activeAccount.unit,
          revenueDropFactor: dropVsPrev !== null ? Number(dropVsPrev.toFixed(4)) : null,
          profitDropFactor:
            row.vsPrevious?.profitDropFactor !== null && row.vsPrevious?.profitDropFactor !== undefined
              ? Number(row.vsPrevious.profitDropFactor.toFixed(4))
              : null,
          nextRevenueRiseFactor:
            reboundVsNext !== null ? Number(reboundVsNext.toFixed(4)) : null,
          nextProfitRiseFactor:
            row.vsNext?.profitRiseFactor !== null && row.vsNext?.profitRiseFactor !== undefined
              ? Number(row.vsNext.profitRiseFactor.toFixed(4))
              : null,
          thresholdFactor: thresholds.suspiciousUnitChangeFactor,
          marginSpreadPctPoints:
            row.vsPrevious?.marginSpreadPctPoints !== null &&
            row.vsPrevious?.marginSpreadPctPoints !== undefined
              ? Number(row.vsPrevious.marginSpreadPctPoints.toFixed(2))
              : null,
        },
      });
    }
  }

  // 9. Dataset coverage gaps (neutral wording — no compliance assumptions).
  const missingAccountYears = years.filter((y) => !y.hasAccounts).map((y) => y.financialYear);
  const missingAnnualReturnYears = years.filter((y) => !y.hasAnnualReturn).map((y) => y.financialYear);

  for (const fy of missingAccountYears) {
    addIssue(issues, filingByIndex, {
      code: 'missing_financial_year',
      category: 'dataset_gap',
      title: `No Accounts present for FY ${fy}`,
      message: `No Accounts filing for FY ${fy} is present in this dataset (does not imply non-compliance). Any non-financial events filed during that window are retained.`,
      filingIds: [],
      sourceIndices: [],
      details: { financialYear: fy },
    });
  }

  if (missingAnnualReturnYears.length > 0) {
    addIssue(issues, filingByIndex, {
      code: 'missing_annual_return',
      category: 'dataset_gap',
      title: `Annual return not present for ${missingAnnualReturnYears.length} financial year${missingAnnualReturnYears.length === 1 ? '' : 's'}`,
      message: `No Annual return filing is present in this dataset for: ${missingAnnualReturnYears.join(', ')} (does not imply non-compliance).`,
      filingIds: [],
      sourceIndices: [],
      details: { financialYears: missingAnnualReturnYears },
    });
  }

  // 10. Director & shareholder summaries derived dynamically.
  const directorSet = new Set<string>();
  const formerSet = new Set<string>();
  const directorEvents: DirectorSummary['events'] = [];

  for (const rec of chronologicalFilings) {
    if (rec.status === 'invalid' || rec.status === 'duplicate_merged') continue;
    if (rec.form === 'Incorporation' && rec.directors) {
      for (const name of rec.directors) {
        directorSet.add(name);
        directorEvents.push({
          filingId: rec.id,
          sourceIndex: rec.sourceIndex,
          form: rec.form,
          name,
          filedIso: rec.filed.iso,
        });
      }
    } else if (rec.form === 'Director joined' && rec.personName) {
      formerSet.delete(rec.personName);
      directorSet.add(rec.personName);
      directorEvents.push({
        filingId: rec.id,
        sourceIndex: rec.sourceIndex,
        form: rec.form,
        name: rec.personName,
        filedIso: rec.filed.iso,
      });
    } else if (rec.form === 'Director left' && rec.personName) {
      directorSet.delete(rec.personName);
      formerSet.add(rec.personName);
      directorEvents.push({
        filingId: rec.id,
        sourceIndex: rec.sourceIndex,
        form: rec.form,
        name: rec.personName,
        filedIso: rec.filed.iso,
      });
    }
  }

  const shareholderSnapshots: ShareholderSnapshot[] = years
    .filter((y) => y.annualReturn && y.annualReturn.shareholders !== null)
    .map((y) => ({
      financialYear: y.financialYear,
      count: y.annualReturn!.shareholders!,
      filingId: y.annualReturn!.id,
      filedIso: y.annualReturn!.filed.iso,
      sourceIndex: y.annualReturn!.sourceIndex,
    }));

  // 11. Share & loan records + dynamic unverified loan chronology check.
  const shareEvents = chronologicalFilings.filter(
    (r) => r.status === 'active' && r.form === 'Share allotment',
  );
  const loanFilings = chronologicalFilings.filter(
    (r) => r.status === 'active' && (r.form === 'Loan registered' || r.form === 'Loan repaid'),
  );

  const loanGroupMap = new Map<string, LoanRecordGroup>();
  for (const rec of loanFilings) {
    const key = `${(rec.lender ?? 'unknown').trim().toLowerCase()}|${rec.loanAmount?.exactRupees ?? 'unknown'}`;
    let group = loanGroupMap.get(key);
    if (!group) {
      group = {
        lender: rec.lender ?? 'Unknown lender',
        amountInr: rec.loanAmount?.inr ?? null,
        amountExactRupees: rec.loanAmount?.exactRupees ?? null,
        registrations: [],
        repayments: [],
        hasUnverifiedChronology: false,
      };
      loanGroupMap.set(key, group);
    }
    if (rec.form === 'Loan registered') group.registrations.push(rec);
    if (rec.form === 'Loan repaid') group.repayments.push(rec);
  }

  const loanGroups = [...loanGroupMap.values()];
  for (const group of loanGroups) {
    for (const rep of group.repayments) {
      if (!rep.filed.iso) continue;
      for (const reg of group.registrations) {
        if (!reg.filed.iso) continue;
        if (rep.filed.iso < reg.filed.iso) {
          group.hasUnverifiedChronology = true;
          const daysBefore = diffDays(rep.filed.iso, reg.filed.iso);
          addIssue(issues, filingByIndex, {
            code: 'unverified_loan_chronology',
            category: 'unverified',
            title: `Unverified loan chronology (${reg.id ?? reg.sourceIndex} / ${rep.id ?? rep.sourceIndex})`,
            message: `Repayment filing ${rep.id ?? `index ${rep.sourceIndex}`} (${rep.filed.iso}) is dated ${daysBefore} days before registration filing ${reg.id ?? `index ${reg.sourceIndex}`} (${reg.filed.iso}) for ${group.lender}. No unique loan ID links these records, and filing dates may differ from transaction dates.`,
            filingIds: [reg.id, rep.id].filter((x): x is string => x !== null),
            sourceIndices: [reg.sourceIndex, rep.sourceIndex],
            details: {
              lender: group.lender,
              amountExactRupees: group.amountExactRupees,
              daysBefore,
              registrationDate: reg.filed.iso,
              repaymentDate: rep.filed.iso,
            },
          });
        }
      }
    }
  }

  const validDates = chronologicalFilings.map((r) => r.filed.iso).filter((d): d is string => d !== null);
  const coverage: DatasetCoverage = {
    totalSpanYears: years.length,
    accountsYearsCount: years.filter((y) => y.hasAccounts).length,
    annualReturnYearsCount: years.filter((y) => y.hasAnnualReturn).length,
    missingAccountYears,
    missingAnnualReturnYears,
    earliestFiledIso: validDates[0] ?? null,
    latestFiledIso: validDates[validDates.length - 1] ?? null,
  };

  const latestReportedYear = [...years].reverse().find((y) => y.hasAccounts) ?? null;
  const uniqueIdCount = new Set(filings.map((f) => f.id).filter((id): id is string => id !== null)).size;
  const invalidRecordCount = filings.filter((f) => f.status === 'invalid').length;

  return {
    company,
    disclaimer,
    rawRecords,
    filings,
    chronologicalFilings,
    rawCount: rawRecords.length,
    uniqueIdCount,
    invalidRecordCount,
    years,
    latestReportedYear,
    coverage,
    directors: {
      latestRecorded: [...directorSet],
      formerRecorded: [...formerSet],
      events: directorEvents,
    },
    shareholderSnapshots,
    shareEvents,
    loanFilings,
    loanGroups,
    issues,
    transformations,
    thresholds,
  };
}
