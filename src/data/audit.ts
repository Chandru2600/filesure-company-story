import { formatFactor, formatInr } from './format';
import type {
  AnomalyThresholds,
  CompanyDataset,
  DataIssue,
  NormalizedFiling,
  TransformationEntry,
} from './types';

export type DataNoteGroupKey =
  | 'unverified'
  | 'duplicates'
  | 'processing'
  | 'missing'
  | 'revisions';

export interface DataNoteExplanation {
  issue: DataIssue;
  group: DataNoteGroupKey;
  whatFound: string;
  whyItMatters: string;
  howHandled: string;
  whatRemainsUncertain: string;
}

export interface RelatedFilingLink {
  filing: NormalizedFiling;
  confidence: 'confirmed' | 'inferred';
  relationLabel: string;
  explanation: string;
}

export const DATA_NOTE_GROUPS: Array<{
  key: DataNoteGroupKey;
  label: string;
  description: string;
}> = [
  {
    key: 'unverified',
    label: 'Unverified anomalies',
    description: 'Items flagged for human checking. Original reported values remain unchanged.',
  },
  {
    key: 'duplicates',
    label: 'Confirmed duplicates & record errors',
    description: 'Objective issues verified directly inside the supplied file.',
  },
  {
    key: 'processing',
    label: 'Processing issues',
    description: 'Formatting or ordering differences handled safely during parsing.',
  },
  {
    key: 'missing',
    label: 'Missing data (dataset gaps)',
    description: 'Years or filings not present in this dataset. Absence does not imply non-compliance.',
  },
  {
    key: 'revisions',
    label: 'Valid revisions & variations',
    description: 'Normal real-world filing variations kept traceable rather than treated as errors.',
  },
];

export function explainIssue(
  issue: DataIssue,
  thresholds: AnomalyThresholds,
): DataNoteExplanation {
  switch (issue.code) {
    case 'possible_unit_mismatch': {
      const fy = typeof issue.details?.financialYear === 'string' ? `FY ${issue.details.financialYear}` : 'this year';
      const unit = typeof issue.details?.reportedUnit === 'string' ? issue.details.reportedUnit : 'the stated unit';
      const drop = typeof issue.details?.revenueDropFactor === 'number' ? formatFactor(issue.details.revenueDropFactor) : null;
      const pDrop = typeof issue.details?.profitDropFactor === 'number' ? formatFactor(issue.details.profitDropFactor) : null;
      const rebound = typeof issue.details?.nextRevenueRiseFactor === 'number' ? formatFactor(issue.details.nextRevenueRiseFactor) : null;
      const factors = [
        drop ? `revenue fell ${drop}` : null,
        pDrop ? `profit fell ${pDrop}` : null,
        rebound ? `next year rose ${rebound}` : null,
      ]
        .filter(Boolean)
        .join(', ');
      return {
        issue,
        group: 'unverified',
        whatFound: `${fy} was reported in "${unit}" and triggered the ${thresholds.suspiciousUnitChangeFactor}× swing check${factors ? ` (${factors})` : ''}.`,
        whyItMatters: 'If a unit label were accidentally entered as lakhs instead of crores (or vice versa), year-to-year charts would look dramatically different.',
        howHandled: 'Reported figures are preserved exactly as filed. The year is highlighted on charts, tables, and the timeline with no hypothetical or altered values added.',
        whatRemainsUncertain: 'Without the original signed filing, we cannot confirm whether the unit label is mistaken or whether a real sharp drop occurred.',
      };
    }

    case 'unverified_loan_chronology': {
      const days = typeof issue.details?.daysBefore === 'number' ? issue.details.daysBefore : null;
      return {
        issue,
        group: 'unverified',
        whatFound: `A loan repayment filing is dated ${days !== null ? `${days} days` : 'earlier'} before a matching lender-and-amount registration filing.`,
        whyItMatters: 'Showing a single loan status ("Active" or "Paid off") or calculating a balance could mislead readers if the two records are unrelated or misdated.',
        howHandled: 'Both filings are displayed separately in the timeline and loan table, flagged as unverified, with no combined balance calculated.',
        whatRemainsUncertain: 'There is no unique loan ID linking the records, and filing dates can differ from actual transaction dates.',
      };
    }

    case 'large_magnitude':
      return {
        issue,
        group: 'unverified',
        whatFound: issue.title,
        whyItMatters: 'Numbers beyond standard JavaScript safe-integer precision can silently lose trailing digits.',
        howHandled: 'All digits are preserved verbatim as exact text and excluded from approximate chart bars.',
        whatRemainsUncertain: 'Whether the unusually large value matches the original statutory filing.',
      };

    case 'duplicate_record':
      return {
        issue,
        group: 'duplicates',
        whatFound: issue.message,
        whyItMatters: 'Counting the same filing twice would overstate that year’s figures and duplicate events in the timeline.',
        howHandled: 'The identical ISO-dated record is kept active; the duplicate is marked merged and excluded from aggregates while both original entries remain in Source Records.',
        whatRemainsUncertain: 'Why the source export contained the same filing twice.',
      };

    case 'conflicting_duplicate_id':
      return {
        issue,
        group: 'duplicates',
        whatFound: issue.message,
        whyItMatters: 'Merging records that share an ID but hold different values could hide real financial discrepancies.',
        howHandled: 'None of the conflicting entries were merged automatically; all remain visible for review.',
        whatRemainsUncertain: 'Which entry reflects the authoritative filing.',
      };

    case 'non_iso_date':
      return {
        issue,
        group: 'processing',
        whatFound: issue.message,
        whyItMatters: 'Mixed text date formats (DD/MM/YYYY vs YYYY-MM-DD) break chronological sorting and comparison if parsed inconsistently.',
        howHandled: 'Parsed explicitly into standard ISO YYYY-MM-DD for sorting while keeping the original text string unchanged in Source Records and the Transformation Log.',
        whatRemainsUncertain: 'None — the day and month values unambiguously represent a single calendar date.',
      };

    case 'array_out_of_order':
      return {
        issue,
        group: 'processing',
        whatFound: issue.message,
        whyItMatters: 'Trusting raw file order instead of filing dates would place events in the wrong sequence on the timeline.',
        howHandled: 'Sorted explicitly by normalised filing date (and separated from reported financial year) without altering the original array order shown in Source Records.',
        whatRemainsUncertain: 'None for ordering; raw array index order is preserved.',
      };

    case 'missing_financial_year': {
      const fy = typeof issue.details?.financialYear === 'string' ? `FY ${issue.details.financialYear}` : 'this financial year';
      return {
        issue,
        group: 'missing',
        whatFound: `No Accounts filing for ${fy} is present in this dataset.`,
        whyItMatters: 'Drawing a line across the gap or plotting ₹0 would misrepresent missing records as zero revenue or smooth growth.',
        howHandled: `Left blank as "No data" in both charts and the financial table, with non-financial events filed during ${fy} retained on the timeline.`,
        whatRemainsUncertain: 'Whether the filing exists outside this export or was filed differently.',
      };
    }

    case 'missing_annual_return':
      return {
        issue,
        group: 'missing',
        whatFound: issue.message,
        whyItMatters: 'Shareholder counts are only known for years that contain an Annual return in this dataset.',
        howHandled: 'Shareholder counts are displayed solely for available years without guessing intermediate counts.',
        whatRemainsUncertain: 'When shareholder changes happened between the available Annual return snapshots.',
      };

    case 'revision_pair': {
      const fy = typeof issue.details?.financialYear === 'string' ? `FY ${issue.details.financialYear}` : 'this year';
      const rDiff = typeof issue.details?.revenueDiffInr === 'number' ? issue.details.revenueDiffInr : null;
      const pDiff = typeof issue.details?.profitDiffInr === 'number' ? issue.details.profitDiffInr : null;
      const deltaText = [
        rDiff !== null ? `${rDiff >= 0 ? '+' : ''}${formatInr(rDiff)} revenue` : null,
        pDiff !== null ? `${pDiff >= 0 ? '+' : ''}${formatInr(pDiff)} profit` : null,
      ]
        .filter(Boolean)
        .join(', ');
      return {
        issue,
        group: 'revisions',
        whatFound: `Two Accounts filings exist for ${fy} with different values${deltaText ? ` (${deltaText})` : ''}.`,
        whyItMatters: 'Revisions are normal corrections; summing both would double-count the year, while hiding the original removes audit history.',
        howHandled: 'The later filing is shown in charts and the table; the earlier filing remains visible on the timeline and Source Records as "Superseded".',
        whatRemainsUncertain: 'The source JSON has no explicit "revises" link, so the relationship is inferred from matching form, financial year, later filing date, and revision note.',
      };
    }

    default:
      return {
        issue,
        group:
          issue.category === 'unverified'
            ? 'unverified'
            : issue.category === 'processing_issue'
              ? 'processing'
              : issue.category === 'dataset_gap'
                ? 'missing'
                : issue.category === 'valid_variation'
                  ? 'revisions'
                  : 'duplicates',
        whatFound: issue.message,
        whyItMatters: 'Preserved transparently so reviewers can verify the underlying record.',
        howHandled: 'Retained verbatim in Source Records without guessing missing or invalid fields.',
        whatRemainsUncertain: 'Requires original source filing confirmation if relied on formally.',
      };
  }
}

export function getRelatedFilings(
  dataset: CompanyDataset,
  target: NormalizedFiling,
): RelatedFilingLink[] {
  const links: RelatedFilingLink[] = [];
  const seen = new Set<number>();

  const push = (
    filing: NormalizedFiling | undefined,
    confidence: 'confirmed' | 'inferred',
    relationLabel: string,
    explanation: string,
  ) => {
    if (!filing || filing.sourceIndex === target.sourceIndex || seen.has(filing.sourceIndex)) return;
    seen.add(filing.sourceIndex);
    links.push({ filing, confidence, relationLabel, explanation });
  };

  // 1. Confirmed duplicate pair (same ID + identical normalised payload)
  if (target.mergedIntoSourceIndex !== null) {
    const canonical = dataset.filings.find((f) => f.sourceIndex === target.mergedIntoSourceIndex);
    push(
      canonical,
      'confirmed',
      'Canonical record',
      'Identical filing ID, form, normalised date, financial year, and values; only date text format differed.',
    );
  }
  for (const f of dataset.filings) {
    if (f.mergedIntoSourceIndex === target.sourceIndex) {
      push(
        f,
        'confirmed',
        'Merged duplicate',
        'Identical filing ID, form, normalised date, financial year, and values; kept verbatim in Source Records.',
      );
    }
  }

  // 2. Inferred revision pair (same form + same reported FY, no explicit revises ID in JSON)
  if (target.supersededBySourceIndex !== null) {
    const winner = dataset.filings.find((f) => f.sourceIndex === target.supersededBySourceIndex);
    push(
      winner,
      'inferred',
      'Revised filing',
      'Inferred from matching form, financial year, later filing date, and revision note (no explicit link field in JSON).',
    );
  }
  for (const f of dataset.filings) {
    if (f.supersededBySourceIndex === target.sourceIndex) {
      push(
        f,
        'inferred',
        'Superseded filing',
        'Inferred from matching form, financial year, earlier filing date, and revision note (no explicit link field in JSON).',
      );
    }
  }

  // 3. Inferred / unverified loan pair (matching lender & amount, no unique loan ID)
  if (target.form === 'Loan registered' || target.form === 'Loan repaid') {
    for (const group of dataset.loanGroups) {
      const members = [...group.registrations, ...group.repayments];
      if (!members.some((m) => m.sourceIndex === target.sourceIndex)) continue;
      for (const other of members) {
        if (other.sourceIndex === target.sourceIndex) continue;
        push(
          other,
          'inferred',
          other.form === 'Loan repaid' ? 'Matching repayment amount/lender' : 'Matching registration amount/lender',
          group.hasUnverifiedChronology
            ? 'Unverified: no unique loan ID links these filings, and repayment is dated before registration.'
            : 'Inferred from matching lender and amount; no unique loan ID exists in the JSON.',
        );
      }
    }
  }

  // 4. Same-FY periodic filings (confirmed matching financial_year field)
  if (target.reportedFy && (target.form === 'Accounts' || target.form === 'Annual return')) {
    for (const other of dataset.filings) {
      if (other.status === 'duplicate_merged' || other.status === 'invalid') continue;
      if (other.reportedFy === target.reportedFy && other.form !== target.form && (other.form === 'Accounts' || other.form === 'Annual return')) {
        push(
          other,
          'confirmed',
          `Same FY ${target.reportedFy}`,
          'Both filings explicitly declare the same financial_year value.',
        );
      }
    }
  }

  // 5. Same-day director transition (inferred from shared filing date)
  if ((target.form === 'Director left' || target.form === 'Director joined') && target.filed.iso) {
    for (const other of dataset.filings) {
      if (other.status === 'duplicate_merged' || other.status === 'invalid') continue;
      if (
        (other.form === 'Director left' || other.form === 'Director joined') &&
        other.form !== target.form &&
        other.filed.iso === target.filed.iso
      ) {
        push(
          other,
          'inferred',
          'Same-day director filing',
          'Both director filings share the same filing date; no linking ID exists in the JSON.',
        );
      }
    }
  }

  return links;
}

export function getTransformationsForSource(
  transformations: TransformationEntry[],
  sourceIndex: number,
): TransformationEntry[] {
  return transformations.filter((t) => t.sourceIndex === sourceIndex);
}

export function formatActionLabel(action: TransformationEntry['action']): string {
  switch (action) {
    case 'date_normalized':
      return 'Date normalised';
    case 'duplicate_merged':
      return 'Duplicate merged';
    case 'unit_converted':
      return 'Unit converted';
    case 'revision_selected':
      return 'Revision selected';
    case 'record_rejected':
      return 'Record rejected';
  }
}

export function formatFilingStatusLabel(status: NormalizedFiling['status']): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'duplicate_merged':
      return 'Duplicate merged';
    case 'superseded':
      return 'Superseded';
    case 'revised':
      return 'Revised';
    case 'invalid':
      return 'Invalid';
  }
}
