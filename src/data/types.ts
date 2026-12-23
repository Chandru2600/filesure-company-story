export type FilingStatus =
  | 'active'
  | 'duplicate_merged'
  | 'superseded'
  | 'revised'
  | 'invalid';

export type IssueCategory =
  | 'confirmed_error'
  | 'processing_issue'
  | 'unverified'
  | 'dataset_gap'
  | 'valid_variation';

export type IssueCode =
  | 'malformed_record'
  | 'invalid_date'
  | 'non_iso_date'
  | 'invalid_financial_year'
  | 'unknown_unit'
  | 'invalid_numeric'
  | 'large_magnitude'
  | 'duplicate_record'
  | 'conflicting_duplicate_id'
  | 'array_out_of_order'
  | 'revision_pair'
  | 'possible_unit_mismatch'
  | 'unverified_loan_chronology'
  | 'missing_financial_year'
  | 'missing_annual_return'
  | 'unknown_form';

export type DateFormatKind = 'iso' | 'dmy_slash' | 'invalid';

export interface AnomalyThresholds {
  /**
   * Heuristic threshold — NOT proof of an incorrect filing.
   * Flags consecutive FY revenue swings of >= 25x (drop or rise) for human review.
   * Defaults to 25 (catches 100x-scale unit mismatches like 71.60x while avoiding
   * false positives on ordinary multi-fold early growth).
   */
  suspiciousUnitChangeFactor: number;
  /**
   * Margin spread (in percentage points) used purely as supporting diagnostic
   * context when describing a flagged jump/drop. Never alters values.
   */
  similarMarginSpreadPctPoints: number;
}

export interface RawRecordEntry {
  sourceIndex: number;
  raw: unknown;
}

export interface MonetaryValue {
  rawValue: unknown;
  rawUnit: string | null;
  normalizedUnit: string | null;
  multiplier: number | null;
  /** Safe JS number in integer rupees when within Number.MAX_SAFE_INTEGER. */
  inr: number | null;
  /** Exact rupee decimal string (BigInt-scaled) for zero-precision-loss display & huge values. */
  exactRupees: string | null;
  /** True when scaled value exceeds Number.MAX_SAFE_INTEGER. */
  exceedsSafeInteger: boolean;
  /** True when decimal digits remained below 1 rupee (preserved in exactRupees). */
  hasSubRupeeFraction: boolean;
}

export interface ParsedDate {
  raw: string | null;
  iso: string | null;
  format: DateFormatKind;
  /** Indian April-March FY window containing this calendar date (separate from reported financial_year). */
  fyWindow: string | null;
}

export interface DataIssue {
  id: string;
  code: IssueCode;
  category: IssueCategory;
  title: string;
  message: string;
  filingIds: string[];
  sourceIndices: number[];
  details?: Record<string, string | number | boolean | null | string[]>;
}

export interface TransformationEntry {
  sourceIndex: number;
  filingId: string | null;
  action:
    | 'date_normalized'
    | 'duplicate_merged'
    | 'unit_converted'
    | 'revision_selected'
    | 'record_rejected';
  field: string;
  before: string;
  after: string;
  reason: string;
}

export interface NormalizedFiling {
  sourceIndex: number;
  raw: unknown;
  id: string | null;
  form: string | null;
  filed: ParsedDate;
  /** Reported financial_year field from the filing (kept separate from filed.fyWindow). */
  reportedFy: string | null;
  reportedFyValid: boolean;
  status: FilingStatus;
  mergedIntoSourceIndex: number | null;
  supersededById: string | null;
  supersededBySourceIndex: number | null;
  note: string | null;
  issueCodes: IssueCode[];

  // Accounts fields
  unit: string | null;
  revenue: MonetaryValue | null;
  profit: MonetaryValue | null;

  // Annual return fields
  shareholders: number | null;

  // Incorporation fields
  directors: string[] | null;
  capital: MonetaryValue | null;

  // Director change fields
  personName: string | null;

  // Share allotment fields
  shares: number | null;
  raised: MonetaryValue | null;

  // Loan fields
  lender: string | null;
  loanAmount: MonetaryValue | null;
}

export interface YearComparison {
  previousFy: string;
  revenueDiffInr: number | null;
  revenuePctChange: number | null;
  /** prev / curr when curr < prev, otherwise null. */
  revenueDropFactor: number | null;
  /** curr / prev when curr > prev, otherwise null. */
  revenueRiseFactor: number | null;
  profitDiffInr: number | null;
  /** (curr - prev) / |prev| * 100; null if prev is 0 or missing. */
  profitPctChange: number | null;
  profitDropFactor: number | null;
  profitRiseFactor: number | null;
  marginSpreadPctPoints: number | null;
}

export interface FinancialYearSummary {
  financialYear: string;
  hasAccounts: boolean;
  hasAnnualReturn: boolean;
  isFlagged: boolean;
  flagReasons: string[];
  isRevised: boolean;
  isZeroRevenue: boolean;
  isLoss: boolean;
  activeAccount: NormalizedFiling | null;
  supersededAccounts: NormalizedFiling[];
  revisionDelta: {
    revenueDiffInr: number | null;
    profitDiffInr: number | null;
    previousFilingId: string | null;
  } | null;
  annualReturn: NormalizedFiling | null;
  revenueInr: number | null;
  revenueExactRupees: string | null;
  profitInr: number | null;
  profitExactRupees: string | null;
  profitMarginPct: number | null;
  /** Events with financial_year: null whose filed date falls in this FY's April-March window. */
  eventsFiledInWindow: NormalizedFiling[];
  /** Periodic filings filed in this FY window that belong to a different reported financial_year. */
  crossPeriodFilings: NormalizedFiling[];
  /** Comparison against the immediately preceding contiguous FY (null if absent or unavailable). */
  vsPrevious: YearComparison | null;
  /** Comparison against the immediately following contiguous FY (used for drop/rebound flags). */
  vsNext: YearComparison | null;
}

export interface DirectorSummary {
  latestRecorded: string[];
  formerRecorded: string[];
  events: Array<{
    filingId: string | null;
    sourceIndex: number;
    form: string;
    name: string;
    filedIso: string | null;
  }>;
}

export interface ShareholderSnapshot {
  financialYear: string;
  count: number;
  filingId: string | null;
  filedIso: string | null;
  sourceIndex: number;
}

export interface LoanRecordGroup {
  lender: string;
  amountInr: number | null;
  amountExactRupees: string | null;
  registrations: NormalizedFiling[];
  repayments: NormalizedFiling[];
  /** Always kept unverified if repayment precedes registration; never infers live loan status. */
  hasUnverifiedChronology: boolean;
}

export interface DatasetCoverage {
  totalSpanYears: number;
  accountsYearsCount: number;
  annualReturnYearsCount: number;
  missingAccountYears: string[];
  missingAnnualReturnYears: string[];
  earliestFiledIso: string | null;
  latestFiledIso: string | null;
}

export interface CompanyDataset {
  company: string | null;
  disclaimer: string | null;
  rawRecords: RawRecordEntry[];
  filings: NormalizedFiling[];
  chronologicalFilings: NormalizedFiling[];
  rawCount: number;
  uniqueIdCount: number;
  invalidRecordCount: number;
  years: FinancialYearSummary[];
  latestReportedYear: FinancialYearSummary | null;
  coverage: DatasetCoverage;
  directors: DirectorSummary;
  shareholderSnapshots: ShareholderSnapshot[];
  shareEvents: NormalizedFiling[];
  loanFilings: NormalizedFiling[];
  loanGroups: LoanRecordGroup[];
  issues: DataIssue[];
  transformations: TransformationEntry[];
  thresholds: AnomalyThresholds;
}
