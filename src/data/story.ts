import { formatHumanDate, formatInr } from './format';
import type { CompanyDataset } from './types';

function formatMonthYear(iso: string | null | undefined): string {
  const full = formatHumanDate(iso);
  if (full === '—') return '—';
  // Drop day number for milestone phrasing ("11 July 2016" -> "July 2016")
  const parts = full.split(' ');
  return parts.length === 3 ? `${parts[1]} ${parts[2]}` : full;
}

/**
 * Builds a concise, milestone-focused 60–80 word company story in simple English.
 * Highlights founding, losses/recovery, share capital, gaps, revisions, and flags
 * instead of listing many raw figures in a paragraph. Strictly factual.
 */
export function buildCompanyStory(dataset: CompanyDataset): string {
  if (dataset.rawCount === 0) {
    return 'No filings are present in this dataset yet, so there is no company history to summarize.';
  }

  const companyName = dataset.company ?? 'This company';
  const incorporation = dataset.chronologicalFilings.find(
    (f) => f.status !== 'invalid' && f.status !== 'duplicate_merged' && f.form === 'Incorporation',
  );
  const reportedYears = dataset.years.filter((y) => y.hasAccounts);
  const firstYear = reportedYears[0];
  const latestYear = dataset.latestReportedYear;
  const shareAllotment = dataset.shareEvents[0];
  const firstGapIdx = dataset.years.findIndex((y) => !y.hasAccounts);
  const preGapReported = firstGapIdx > 0 ? dataset.years.slice(0, firstGapIdx).filter((y) => y.hasAccounts) : [];
  const lastLossBeforeGap = [...preGapReported].reverse().find((y) => y.isLoss);
  const firstProfitYear = preGapReported.find((y) => y.profitInr !== null && y.profitInr > 0);

  const sentences: string[] = [];

  // 1. Founding + early loss-to-profit shift + share capital milestone.
  const startPhrase = incorporation?.filed.iso
    ? `${companyName} began in ${formatMonthYear(incorporation.filed.iso)}`
    : `${companyName} appears across ${dataset.uniqueIdCount} filing IDs`;

  const shareYear = shareAllotment?.filed.iso ? shareAllotment.filed.iso.slice(0, 4) : null;
  const shareClause = shareYear ? `, while raising fresh share capital in ${shareYear}` : '';

  if (firstYear?.isLoss && firstProfitYear) {
    sentences.push(
      `${startPhrase}, posted a first-year loss, and first became profitable in FY ${firstProfitYear.financialYear}${shareClause}.`,
    );
  } else {
    sentences.push(`${startPhrase}${shareClause}.`);
  }

  // 2. Return to loss before the missing-accounts gap.
  if (lastLossBeforeGap && firstYear && lastLossBeforeGap.financialYear !== firstYear.financialYear) {
    sentences.push(`It returned to a loss in FY ${lastLossBeforeGap.financialYear}.`);
  } else if (lastLossBeforeGap && firstYear && lastLossBeforeGap.financialYear === firstYear.financialYear) {
    sentences.push(`Its first reported year (FY ${firstYear.financialYear}) recorded a loss.`);
  }

  // 3. Missing FY financials with retained director events.
  if (firstGapIdx >= 0) {
    const gapYear = dataset.years[firstGapIdx];
    const directorCount = gapYear.eventsFiledInWindow.filter(
      (e) => e.form === 'Director left' || e.form === 'Director joined',
    ).length;
    const eventClause =
      directorCount > 0
        ? `, though ${directorCount === 2 ? 'two' : directorCount} director ${directorCount === 1 ? 'change was' : 'changes were'} recorded`
        : '';
    sentences.push(`Financial filings for FY ${gapYear.financialYear} are absent${eventClause}.`);
  }

  // 4. Recovery, revision, flagged drop, and latest headline figure.
  if (latestYear) {
    const postGapReported = firstGapIdx >= 0 ? dataset.years.slice(firstGapIdx + 1).filter((y) => y.hasAccounts) : reportedYears;
    const movedBackIntoProfit =
      Boolean(lastLossBeforeGap) && postGapReported.some((y) => y.profitInr !== null && y.profitInr > 0);
    const revisedYear = reportedYears.find((y) => y.isRevised);
    const flaggedYear = reportedYears.find((y) => y.isFlagged);

    const highlights: string[] = [];
    if (revisedYear) highlights.push(`a revised FY ${revisedYear.financialYear} filing`);
    if (flaggedYear) highlights.push(`a sharp flagged drop in FY ${flaggedYear.financialYear}`);

    const highlightClause =
      highlights.length > 0 ? `, including ${highlights.join(' and ')}` : '';
    const recoveryLead = movedBackIntoProfit
      ? 'Reported accounts later moved back into profit'
      : 'Subsequent filings continued';

    const latestMoney = formatInr(latestYear.revenueExactRupees ?? latestYear.revenueInr);
    sentences.push(
      `${recoveryLead}${highlightClause}, before reaching ${latestMoney} in revenue in FY ${latestYear.financialYear}.`,
    );
  }

  return sentences.join(' ');
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
