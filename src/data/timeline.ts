import { formatHumanDate, formatInr } from './format';
import type { CompanyDataset, NormalizedFiling } from './types';

export type TimelineCategory =
  | 'financials'
  | 'people_capital'
  | 'loans'
  | 'gap';

export type TimelineFilter =
  | 'all'
  | 'financials'
  | 'people_capital'
  | 'loans'
  | 'flagged';

export type TimelineSort = 'oldest' | 'newest';

export type TimelineIconKind =
  | 'incorporation'
  | 'accounts'
  | 'annual_return'
  | 'share_allotment'
  | 'director_left'
  | 'director_joined'
  | 'loan'
  | 'revised'
  | 'flagged'
  | 'gap';

export interface TimelineEntry {
  key: string;
  groupFy: string;
  filingId: string | null;
  category: TimelineCategory;
  icon: TimelineIconKind;
  title: string;
  detail: string;
  filedIso: string | null;
  filedLabel: string;
  /** Shown when a periodic filing was filed inside a different April-March window. */
  crossPeriodNote: string | null;
  badge: { label: string; tone: 'info' | 'warning' | 'muted' } | null;
  isFlagged: boolean;
  isSuperseded: boolean;
  isGap: boolean;
  sortOrderSameDay: number;
}

export interface TimelineYearGroup {
  financialYear: string;
  periodLabel: string;
  entries: TimelineEntry[];
}

const SHORT_MONTHS = ['Apr', 'Mar'];

export function formatFyPeriodRange(fy: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(fy);
  if (!match) return 'Filing date unavailable';
  const startYear = Number(match[1]);
  const endYear = startYear + 1;
  return `${SHORT_MONTHS[0]} ${startYear} – ${SHORT_MONTHS[1]} ${endYear}`;
}

function buildEntryFromFiling(
  rec: NormalizedFiling,
  groupFy: string,
  dataset: CompanyDataset,
): TimelineEntry | null {
  if (rec.status === 'invalid' || rec.status === 'duplicate_merged') return null;

  const fySummary = rec.reportedFy
    ? dataset.years.find((y) => y.financialYear === rec.reportedFy)
    : undefined;

  // Show cross-period note only when unusual: filed in a year with absent Accounts (e.g. S1129 -> FY 2020-21)
  // or outside the routine next-FY filing window (fyDiff !== 1). Avoids repeating obvious next-year notes.
  const filedWindowSummary = rec.filed.fyWindow
    ? dataset.years.find((y) => y.financialYear === rec.filed.fyWindow)
    : undefined;
  const fyDiff =
    rec.reportedFy && rec.filed.fyWindow
      ? Number(rec.filed.fyWindow.slice(0, 4)) - Number(rec.reportedFy.slice(0, 4))
      : null;
  const crossPeriodNote =
    rec.reportedFy &&
    rec.filed.fyWindow &&
    rec.reportedFy !== rec.filed.fyWindow &&
    (fyDiff !== 1 || (filedWindowSummary !== undefined && !filedWindowSummary.hasAccounts))
      ? `Filed in FY ${rec.filed.fyWindow}`
      : null;

  const filedLabel = rec.filed.iso ? `Filed ${formatHumanDate(rec.filed.iso, 'short')}` : 'Date unavailable';

  if (rec.form === 'Incorporation') {
    const cap = rec.capital?.exactRupees
      ? `Initial capital ${formatInr(rec.capital.exactRupees)}`
      : 'Initial capital not specified';
    const founders =
      rec.directors && rec.directors.length > 0
        ? `Directors: ${rec.directors.join(', ')}`
        : 'No directors listed';
    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'people_capital',
      icon: 'incorporation',
      title: 'Company incorporated',
      detail: `${cap} · ${founders}`,
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote: null,
      badge: null,
      isFlagged: false,
      isSuperseded: false,
      isGap: false,
      sortOrderSameDay: 0,
    };
  }

  if (rec.form === 'Accounts') {
    const isSuperseded = rec.status === 'superseded';
    const isRevised = rec.status === 'revised';
    const isFlagged = !isSuperseded && Boolean(fySummary?.isFlagged);
    const revStr = formatInr(rec.revenue?.exactRupees ?? rec.revenue?.inr);
    const isLoss = Boolean(rec.profit?.exactRupees?.startsWith('-'));
    const unsignedProfit = rec.profit?.exactRupees
      ? rec.profit.exactRupees.replace(/^[+-]/, '')
      : rec.profit?.inr !== null && rec.profit?.inr !== undefined
        ? Math.abs(rec.profit.inr)
        : null;
    const profStr = isLoss ? formatInr(unsignedProfit) : formatInr(rec.profit?.exactRupees ?? rec.profit?.inr);

    const detailParts = [`Revenue ${revStr}`, `${isLoss ? 'Loss' : 'Profit'} ${profStr}`];
    if (isRevised && fySummary?.revisionDelta?.previousFilingId) {
      const rDiff = fySummary.revisionDelta.revenueDiffInr;
      const pDiff = fySummary.revisionDelta.profitDiffInr;
      const changes: string[] = [];
      if (rDiff !== null) changes.push(`${rDiff >= 0 ? '+' : ''}${formatInr(rDiff)} revenue`);
      if (pDiff !== null) changes.push(`${pDiff >= 0 ? '+' : ''}${formatInr(pDiff)} profit`);
      if (changes.length > 0) {
        detailParts.push(`Updated vs ${fySummary.revisionDelta.previousFilingId}: ${changes.join(', ')}`);
      }
    }
    if (isFlagged) {
      detailParts.push('Possible unit mismatch — reported figures preserved');
    }
    if (isSuperseded && rec.supersededById) {
      detailParts.push(`Superseded by ${rec.supersededById}`);
    }

    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'financials',
      icon: isFlagged ? 'flagged' : isRevised ? 'revised' : 'accounts',
      title: isRevised
        ? 'Revised annual accounts'
        : isSuperseded
          ? 'Initial annual accounts'
          : 'Annual accounts',
      detail: detailParts.join(' · '),
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote,
      badge: isFlagged
        ? { label: 'Possible unit mismatch', tone: 'warning' }
        : isRevised
          ? { label: 'Revised', tone: 'info' }
          : isSuperseded
            ? { label: 'Superseded', tone: 'muted' }
            : null,
      isFlagged,
      isSuperseded,
      isGap: false,
      sortOrderSameDay: isSuperseded ? 1 : 2,
    };
  }

  if (rec.form === 'Annual return') {
    const countText =
      rec.shareholders !== null
        ? `${rec.shareholders} shareholder${rec.shareholders === 1 ? '' : 's'} recorded`
        : 'Shareholder count not specified';
    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'financials',
      icon: 'annual_return',
      title: 'Annual return',
      detail: countText,
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote,
      badge: null,
      isFlagged: false,
      isSuperseded: false,
      isGap: false,
      sortOrderSameDay: 3,
    };
  }

  if (rec.form === 'Share allotment') {
    const sharesPart = rec.shares !== null ? `${new Intl.NumberFormat('en-IN').format(rec.shares)} shares` : 'Share count unavailable';
    const raisedPart = rec.raised?.exactRupees ? `${formatInr(rec.raised.exactRupees)} raised` : 'Amount unavailable';
    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'people_capital',
      icon: 'share_allotment',
      title: 'Share allotment',
      detail: `${sharesPart} · ${raisedPart}`,
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote: null,
      badge: null,
      isFlagged: false,
      isSuperseded: false,
      isGap: false,
      sortOrderSameDay: 2,
    };
  }

  if (rec.form === 'Director left' || rec.form === 'Director joined') {
    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'people_capital',
      icon: rec.form === 'Director left' ? 'director_left' : 'director_joined',
      title: rec.form,
      detail: rec.personName ?? 'Name not specified',
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote: null,
      badge: null,
      isFlagged: false,
      isSuperseded: false,
      isGap: false,
      sortOrderSameDay: rec.form === 'Director left' ? 1 : 2,
    };
  }

  if (rec.form === 'Loan registered' || rec.form === 'Loan repaid') {
    const loanIssue = dataset.issues.find(
      (i) =>
        i.code === 'unverified_loan_chronology' &&
        rec.id !== null &&
        i.filingIds.includes(rec.id),
    );
    const isFlagged = Boolean(loanIssue);
    const lender = rec.lender ?? 'Lender not specified';
    const amount = formatInr(rec.loanAmount?.exactRupees ?? rec.loanAmount?.inr);
    const detailParts = [lender, amount];

    if (loanIssue && rec.form === 'Loan repaid') {
      const days = typeof loanIssue.details?.daysBefore === 'number' ? loanIssue.details.daysBefore : null;
      const regId = loanIssue.filingIds.find((id) => id !== rec.id);
      if (days !== null && regId) {
        detailParts.push(`Filed ${days} days before ${regId} (no unique loan ID)`);
      }
    } else if (loanIssue && rec.form === 'Loan registered') {
      detailParts.push('Listed separately; not linked by a unique loan ID');
    }

    return {
      key: `rec-${rec.sourceIndex}`,
      groupFy,
      filingId: rec.id,
      category: 'loans',
      icon: isFlagged ? 'flagged' : 'loan',
      title: rec.form,
      detail: detailParts.join(' · '),
      filedIso: rec.filed.iso,
      filedLabel,
      crossPeriodNote: null,
      badge: isFlagged ? { label: 'Unverified order', tone: 'warning' } : null,
      isFlagged,
      isSuperseded: false,
      isGap: false,
      sortOrderSameDay: 2,
    };
  }

  // Fallback for unknown custom form types
  return {
    key: `rec-${rec.sourceIndex}`,
    groupFy,
    filingId: rec.id,
    category: 'financials',
    icon: 'accounts',
    title: rec.form ?? 'Other filing',
    detail: rec.note ?? 'Preserved from source record.',
    filedIso: rec.filed.iso,
    filedLabel,
    crossPeriodNote,
    badge: null,
    isFlagged: false,
    isSuperseded: false,
    isGap: false,
    sortOrderSameDay: 4,
  };
}

/**
 * Builds FY-grouped timeline entries dynamically from processed data.
 * Periodic filings stay in their reported financial year (with cross-period notes),
 * while event filings stay in the April-March window of their filing date.
 */
export function buildTimelineGroups(dataset: CompanyDataset): TimelineYearGroup[] {
  const groups = new Map<string, TimelineYearGroup>();

  const ensureGroup = (fy: string) => {
    let g = groups.get(fy);
    if (!g) {
      g = { financialYear: fy, periodLabel: formatFyPeriodRange(fy), entries: [] };
      groups.set(fy, g);
    }
    return g;
  };

  // Seed contiguous FY bands and explicit missing-Accounts notices.
  for (const year of dataset.years) {
    const group = ensureGroup(year.financialYear);
    if (!year.hasAccounts) {
      const hasDirectors = year.eventsFiledInWindow.some(
        (e) => e.form === 'Director left' || e.form === 'Director joined',
      );
      const crossNote =
        year.crossPeriodFilings.length > 0
          ? year.crossPeriodFilings
              .map(
                (f) =>
                  `${f.id ?? 'Filing'} (FY ${f.reportedFy} ${f.form}) was filed during this window on ${formatHumanDate(f.filed.iso, 'short')}.`,
              )
              .join(' ')
          : null;

      group.entries.push({
        key: `gap-${year.financialYear}`,
        groupFy: year.financialYear,
        filingId: null,
        category: 'gap',
        icon: 'gap',
        title: 'No annual accounts in this dataset',
        detail: [
          hasDirectors
            ? 'Director filings recorded during this period are shown below.'
            : 'No Accounts filing is present for this year.',
          crossNote,
        ]
          .filter(Boolean)
          .join(' '),
        filedIso: null,
        filedLabel: '',
        crossPeriodNote: null,
        badge: { label: 'No data', tone: 'muted' },
        isFlagged: false,
        isSuperseded: false,
        isGap: true,
        sortOrderSameDay: -1,
      });
    }
  }

  // Place every valid non-duplicate filing in its reported FY (periodic) or filed FY window (event).
  for (const rec of dataset.chronologicalFilings) {
    if (rec.status === 'invalid' || rec.status === 'duplicate_merged') continue;
    const groupFy =
      rec.reportedFy && rec.reportedFyValid
        ? rec.reportedFy
        : rec.filed.fyWindow ?? 'Undated';
    const entry = buildEntryFromFiling(rec, groupFy, dataset);
    if (entry) ensureGroup(groupFy).entries.push(entry);
  }

  return [...groups.values()].sort((a, b) => {
    if (a.financialYear === 'Undated') return 1;
    if (b.financialYear === 'Undated') return -1;
    return a.financialYear.localeCompare(b.financialYear);
  });
}

export function filterAndSortTimeline(
  groups: TimelineYearGroup[],
  filter: TimelineFilter,
  sort: TimelineSort,
): TimelineYearGroup[] {
  const matches = (entry: TimelineEntry): boolean => {
    if (filter === 'all') return true;
    if (filter === 'financials') return entry.category === 'financials' || entry.category === 'gap';
    if (filter === 'people_capital') return entry.category === 'people_capital';
    if (filter === 'loans') return entry.category === 'loans';
    if (filter === 'flagged') return entry.isFlagged;
    return true;
  };

  const sortedGroups = groups
    .map((group) => {
      const kept = group.entries.filter(matches);
      kept.sort((a, b) => {
        // Keep missing-accounts notice cleanly at top of its FY band in both directions.
        if (a.isGap !== b.isGap) return a.isGap ? -1 : 1;
        if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
          return sort === 'oldest'
            ? a.filedIso.localeCompare(b.filedIso)
            : b.filedIso.localeCompare(a.filedIso);
        }
        return a.sortOrderSameDay - b.sortOrderSameDay;
      });
      return { ...group, entries: kept };
    })
    .filter((group) => group.entries.length > 0);

  if (sort === 'newest') {
    return [...sortedGroups].sort((a, b) => {
      if (a.financialYear === 'Undated') return 1;
      if (b.financialYear === 'Undated') return -1;
      return b.financialYear.localeCompare(a.financialYear);
    });
  }

  return sortedGroups;
}
