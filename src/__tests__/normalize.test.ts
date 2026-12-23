import { describe, expect, it } from 'vitest';
import rawData from '../../filings.json';
import { formatCompactInr, formatFactor, formatHumanDate, formatInr, formatPct } from '../data/format';
import {
  DEFAULT_THRESHOLDS,
  getIndianFyFromIsoDate,
  parseFilingDate,
  processCompanyFilings,
  scaleToInr,
} from '../data/normalize';
import { buildCompanyStory, countWords } from '../data/story';

describe('Real filings.json processing', () => {
  it('preserves the original dataset unchanged and keeps all 19 raw records', () => {
    const before = JSON.stringify(rawData);
    const dataset = processCompanyFilings(rawData);
    const after = JSON.stringify(rawData);

    expect(after).toBe(before);
    expect(dataset.company).toBe('Tarangini Packaging Private Limited');
    expect(dataset.disclaimer).toBe('This company and every figure are made up.');
    expect(dataset.rawCount).toBe(19);
    expect(dataset.rawRecords).toHaveLength(19);
    expect(dataset.uniqueIdCount).toBe(18);
    expect(dataset.invalidRecordCount).toBe(0);
    expect(dataset.thresholds).toEqual(DEFAULT_THRESHOLDS);
  });

  it('produces exact INR revenue, profit, and margins for every reported FY', () => {
    const dataset = processCompanyFilings(rawData);
    const summary = dataset.years.map((y) => ({
      fy: y.financialYear,
      hasAccounts: y.hasAccounts,
      rev: y.revenueInr,
      prof: y.profitInr,
      margin: y.profitMarginPct !== null ? Number(y.profitMarginPct.toFixed(2)) : null,
      revised: y.isRevised,
      flagged: y.isFlagged,
    }));

    expect(summary).toEqual([
      { fy: '2016-17', hasAccounts: true, rev: 1_840_000, prof: -310_000, margin: -16.85, revised: false, flagged: false },
      { fy: '2017-18', hasAccounts: true, rev: 9_640_000, prof: 410_000, margin: 4.25, revised: false, flagged: false },
      { fy: '2018-19', hasAccounts: true, rev: 21_470_000, prof: 1_820_000, margin: 8.48, revised: false, flagged: false },
      { fy: '2019-20', hasAccounts: true, rev: 19_830_000, prof: -2_260_000, margin: -11.4, revised: false, flagged: false },
      { fy: '2020-21', hasAccounts: false, prof: null, rev: null, margin: null, revised: false, flagged: false },
      { fy: '2021-22', hasAccounts: true, rev: 41_290_000, prof: 2_980_000, margin: 7.22, revised: true, flagged: false },
      { fy: '2022-23', hasAccounts: true, rev: 63_800_000, prof: 5_400_000, margin: 8.46, revised: false, flagged: false },
      { fy: '2023-24', hasAccounts: true, rev: 891_000, prof: 77_000, margin: 8.64, revised: false, flagged: true },
      { fy: '2024-25', hasAccounts: true, rev: 112_460_000, prof: 10_230_000, margin: 9.1, revised: false, flagged: false },
    ]);

    expect(dataset.latestReportedYear?.financialYear).toBe('2024-25');
    expect(dataset.latestReportedYear?.activeAccount?.id).toBe('S1266');
  });

  it('normalizes the DD/MM/YYYY date and deduplicates identical S1081 records with full traceability', () => {
    const dataset = processCompanyFilings(rawData);
    const s1081Records = dataset.filings.filter((f) => f.id === 'S1081');

    expect(s1081Records).toHaveLength(2);
    const nonIso = s1081Records.find((r) => r.sourceIndex === 6)!;
    const iso = s1081Records.find((r) => r.sourceIndex === 7)!;

    expect(nonIso.filed.raw).toBe('29/10/2019');
    expect(nonIso.filed.iso).toBe('2019-10-29');
    expect(nonIso.filed.format).toBe('dmy_slash');
    expect(nonIso.status).toBe('duplicate_merged');
    expect(nonIso.mergedIntoSourceIndex).toBe(7);

    expect(iso.status).toBe('active');

    expect(dataset.issues.some((i) => i.code === 'non_iso_date' && i.category === 'processing_issue')).toBe(true);
    expect(dataset.issues.some((i) => i.code === 'duplicate_record' && i.category === 'confirmed_error')).toBe(true);
    expect(dataset.transformations.some((t) => t.action === 'date_normalized' && t.before === '29/10/2019' && t.after === '2019-10-29')).toBe(true);
    expect(dataset.transformations.some((t) => t.action === 'duplicate_merged' && t.sourceIndex === 6)).toBe(true);
  });

  it('selects revised Accounts S1171 over S1166 and records exact revision deltas', () => {
    const dataset = processCompanyFilings(rawData);
    const fy2122 = dataset.years.find((y) => y.financialYear === '2021-22')!;

    expect(fy2122.isRevised).toBe(true);
    expect(fy2122.activeAccount?.id).toBe('S1171');
    expect(fy2122.supersededAccounts.map((r) => r.id)).toEqual(['S1166']);
    expect(fy2122.revisionDelta).toEqual({
      revenueDiffInr: 1_000_000,
      profitDiffInr: -170_000,
      previousFilingId: 'S1166',
    });

    const issue = dataset.issues.find((i) => i.code === 'revision_pair')!;
    expect(issue.category).toBe('valid_variation');
    expect(issue.filingIds).toEqual(['S1166', 'S1171']);
  });

  it('flags FY 2023-24 dynamically with exact drop/rebound factors and zero hypothetical figures', () => {
    const dataset = processCompanyFilings(rawData);
    const fy2324 = dataset.years.find((y) => y.financialYear === '2023-24')!;

    expect(fy2324.isFlagged).toBe(true);
    expect(fy2324.revenueInr).toBe(891_000);
    expect(fy2324.profitInr).toBe(77_000);
    expect(fy2324.vsPrevious?.revenueDropFactor).toBeCloseTo(71.6049, 3);
    expect(fy2324.vsPrevious?.profitDropFactor).toBeCloseTo(70.1299, 3);
    expect(fy2324.vsNext?.revenueRiseFactor).toBeCloseTo(126.2177, 3);
    expect(fy2324.vsNext?.profitRiseFactor).toBeCloseTo(132.8571, 3);

    const issue = dataset.issues.find((i) => i.code === 'possible_unit_mismatch')!;
    expect(issue.category).toBe('unverified');
    expect(issue.message).toContain('heuristic');
    expect(issue.message).toContain('not proof of an incorrect filing');
    expect(issue.message).toContain('71.60');
    expect(issue.message).toContain('70.13');
    expect(issue.message).toContain('126.22');
    expect(issue.message).not.toMatch(/8\.91\s*cr|8,91,00,000|hypothetical/i);
  });

  it('marks loan chronology S1102 / S1190 as unverified rather than a confirmed error', () => {
    const dataset = processCompanyFilings(rawData);
    const loanIssue = dataset.issues.find((i) => i.code === 'unverified_loan_chronology')!;

    expect(loanIssue.category).toBe('unverified');
    expect(loanIssue.filingIds).toEqual(['S1102', 'S1190']);
    expect(loanIssue.details?.daysBefore).toBe(204);
    expect(dataset.loanGroups).toHaveLength(1);
    expect(dataset.loanGroups[0].hasUnverifiedChronology).toBe(true);
    expect(dataset.loanGroups[0].registrations).toHaveLength(1);
    expect(dataset.loanGroups[0].repayments).toHaveLength(1);
  });

  it('separates reported FY from filing date and retains FY 2020-21 director events', () => {
    const dataset = processCompanyFilings(rawData);
    const fy2021 = dataset.years.find((y) => y.financialYear === '2020-21')!;
    const fy1920 = dataset.years.find((y) => y.financialYear === '2019-20')!;

    expect(fy2021.hasAccounts).toBe(false);
    expect(fy2021.hasAnnualReturn).toBe(false);
    expect(fy2021.eventsFiledInWindow.map((e) => e.id)).toEqual(['S1130', 'S1131']);
    expect(fy2021.crossPeriodFilings.map((e) => e.id)).toEqual(['S1129']);
    expect(fy1920.activeAccount?.id).toBe('S1129');
    expect(fy2021.vsPrevious).toBeNull();

    // FY 2021-22 has no immediate previous Accounts row because 2020-21 is absent.
    const fy2122 = dataset.years.find((y) => y.financialYear === '2021-22')!;
    expect(fy2122.vsPrevious).toBeNull();

    expect(dataset.coverage.totalSpanYears).toBe(9);
    expect(dataset.coverage.accountsYearsCount).toBe(8);
    expect(dataset.coverage.annualReturnYearsCount).toBe(3);
    expect(dataset.coverage.missingAccountYears).toEqual(['2020-21']);
    expect(dataset.coverage.missingAnnualReturnYears).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);

    expect(dataset.directors.latestRecorded).toEqual(['Meera Joshi', 'Farah Khan']);
    expect(dataset.directors.formerRecorded).toEqual(['Arvind Rao']);
    expect(dataset.shareholderSnapshots.map((s) => `${s.financialYear}:${s.count}`)).toEqual([
      '2016-17:2',
      '2017-18:2',
      '2022-23:5',
    ]);
  });

  it('detects out-of-order array transitions dynamically without hardcoding IDs', () => {
    const dataset = processCompanyFilings(rawData);
    const outOfOrder = dataset.issues.filter((i) => i.code === 'array_out_of_order');

    expect(outOfOrder).toHaveLength(2);
    expect(outOfOrder.every((i) => i.category === 'processing_issue')).toBe(true);
    expect(outOfOrder[0].filingIds).toEqual(['S1129', 'S1130']);
    expect(outOfOrder[1].filingIds).toEqual(['S1171', 'S1190']);

    const unverified = dataset.issues.filter((i) => i.category === 'unverified');
    expect(unverified).toHaveLength(2);
  });

  it('builds a factual 60–80 word milestone-focused company story from processed data', () => {
    const dataset = processCompanyFilings(rawData);
    const story = buildCompanyStory(dataset);
    const words = countWords(story);

    expect(words).toBeGreaterThanOrEqual(60);
    expect(words).toBeLessThanOrEqual(80);
    expect(story).toContain('July 2016');
    expect(story).toContain('first became profitable in FY 2017-18');
    expect(story).toContain('FY 2019-20');
    expect(story).toContain('FY 2020-21');
    expect(story).toContain('FY 2021-22');
    expect(story).toContain('FY 2023-24');
    expect(story).toContain('₹11,24,60,000');
    // Keep it milestone-focused: avoid stuffing many raw rupee amounts into one paragraph
    expect((story.match(/₹/g) ?? []).length).toBeLessThanOrEqual(2);
    expect(story).not.toMatch(/8\.91\s*cr|8,91,00,000|non-compliant|overdue/i);
  });
});

describe('Synthetic edge cases (separate from filings.json)', () => {
  it('handles empty datasets safely', () => {
    const empty = processCompanyFilings({ company: 'Empty Co', filings: [] });
    expect(empty.rawCount).toBe(0);
    expect(empty.years).toEqual([]);
    expect(empty.latestReportedYear).toBeNull();
    expect(empty.issues).toEqual([]);
    expect(empty.transformations).toEqual([]);
  });

  it('preserves malformed records and unknown form types without crashing', () => {
    const fixture = {
      company: 'Edge Co',
      filings: [
        null,
        'not-an-object',
        { id: '', form: 'Accounts', filed: '2023-05-01', financial_year: '2022-23' },
        { id: 'X1', form: 'Custom Notice', filed: '2023-05-02', financial_year: null },
      ],
    };
    const dataset = processCompanyFilings(fixture);

    expect(dataset.rawCount).toBe(4);
    expect(dataset.invalidRecordCount).toBe(3);
    expect(dataset.issues.filter((i) => i.code === 'malformed_record')).toHaveLength(3);
    expect(dataset.issues.filter((i) => i.code === 'unknown_form')).toHaveLength(1);
  });

  it('rejects invalid dates, invalid FY labels, and unknown currency units', () => {
    expect(parseFilingDate('2021-02-30').format).toBe('invalid');
    expect(parseFilingDate('2021-13-01').format).toBe('invalid');
    expect(parseFilingDate('32/01/2020').format).toBe('invalid');
    expect(parseFilingDate('').format).toBe('invalid');
    expect(parseFilingDate(null).format).toBe('invalid');

    expect(getIndianFyFromIsoDate('2020-03-31')).toBe('2019-20');
    expect(getIndianFyFromIsoDate('2020-04-01')).toBe('2020-21');

    const fixture = {
      company: 'Bad Data Co',
      filings: [
        {
          id: 'B1',
          form: 'Accounts',
          filed: '2021-02-30',
          financial_year: '2020-22',
          unit: 'usd',
          revenue: 500,
          profit: 'not-a-number',
        },
        {
          id: 'B2',
          form: 'Accounts',
          filed: '2023-10-01',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: Infinity,
          profit: null,
        },
      ],
    };
    const dataset = processCompanyFilings(fixture);

    expect(dataset.issues.some((i) => i.code === 'invalid_date')).toBe(true);
    expect(dataset.issues.some((i) => i.code === 'invalid_financial_year')).toBe(true);
    expect(dataset.issues.some((i) => i.code === 'unknown_unit')).toBe(true);
    expect(dataset.issues.filter((i) => i.code === 'invalid_numeric')).toHaveLength(2);
    expect(dataset.filings[0].revenue?.inr).toBeNull();
  });

  it('does NOT merge conflicting records that share the same filing ID', () => {
    const fixture = {
      company: 'Conflict Co',
      filings: [
        { id: 'C1', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'lakhs', revenue: 100, profit: 10 },
        { id: 'C1', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'lakhs', revenue: 200, profit: 20 },
      ],
    };
    const dataset = processCompanyFilings(fixture);

    expect(dataset.issues.some((i) => i.code === 'conflicting_duplicate_id')).toBe(true);
    expect(dataset.filings.every((f) => f.status !== 'duplicate_merged')).toBe(true);
  });

  it('handles zero revenue, negative profit, and division-by-zero comparisons safely', () => {
    const fixture = {
      company: 'Zero Rev Co',
      filings: [
        { id: 'Z1', form: 'Accounts', filed: '2022-10-10', financial_year: '2021-22', unit: 'rupees', revenue: 0, profit: -50_000 },
        { id: 'Z2', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'rupees', revenue: 1_000_000, profit: 100_000 },
      ],
    };
    const dataset = processCompanyFilings(fixture);
    const y1 = dataset.years[0];
    const y2 = dataset.years[1];

    expect(y1.isZeroRevenue).toBe(true);
    expect(y1.isLoss).toBe(true);
    expect(y1.profitMarginPct).toBeNull();
    expect(y2.vsPrevious?.revenuePctChange).toBeNull();
    expect(y2.vsPrevious?.revenueRiseFactor).toBeNull();
    expect(y2.vsPrevious?.profitRiseFactor).toBeNull();
  });

  it('scales decimal lakhs/crores cleanly and preserves values above MAX_SAFE_INTEGER', () => {
    expect(scaleToInr(412.9, 'lakhs').inr).toBe(41_290_000);
    expect(scaleToInr(0.77, 'lakhs').inr).toBe(77_000);
    expect(scaleToInr(6.38, 'crores').inr).toBe(63_800_000);

    const huge = scaleToInr(9_999_999_999, 'crores');
    expect(huge.exceedsSafeInteger).toBe(true);
    expect(huge.inr).toBeNull();
    expect(huge.exactRupees).toBe('99999999990000000');
    expect(formatInr(huge.exactRupees)).toBe('₹99,99,99,99,99,00,00,000');

    const dataset = processCompanyFilings({
      company: 'Huge Co',
      filings: [
        { id: 'H1', form: 'Accounts', filed: '2024-10-01', financial_year: '2023-24', unit: 'crores', revenue: 9_999_999_999, profit: -9_999_999_999 },
      ],
    });
    expect(dataset.issues.some((i) => i.code === 'large_magnitude')).toBe(true);
    expect(dataset.years[0].isLoss).toBe(true);
  });

  it('does NOT flag a legitimate unit switch when real INR growth stays normal', () => {
    const fixture = {
      company: 'Scale Co',
      filings: [
        { id: 'U1', form: 'Accounts', filed: '2022-10-10', financial_year: '2021-22', unit: 'lakhs', revenue: 500, profit: 40 },
        { id: 'U2', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', unit: 'crores', revenue: 7.5, profit: 0.6 },
      ],
    };
    const dataset = processCompanyFilings(fixture);
    expect(dataset.issues.some((i) => i.code === 'possible_unit_mismatch')).toBe(false);
    expect(dataset.years[1].vsPrevious?.revenueRiseFactor).toBeCloseTo(1.5, 4);
  });

  it('formats Indian currency, percentages, factors, and compact ticks cleanly', () => {
    expect(formatInr(112_460_000)).toBe('₹11,24,60,000');
    expect(formatInr(-310_000)).toBe('\u2212₹3,10,000');
    expect(formatInr(null)).toBe('—');
    expect(formatPct(-16.8478)).toBe('\u221216.85%');
    expect(formatPct(null)).toBe('—');
    expect(formatFactor(71.6049)).toBe('71.60×');
    expect(formatCompactInr(120_000_000)).toBe('₹12 Cr');
    expect(formatCompactInr(-3_000_000)).toBe('\u2212₹30 L');
    expect(formatCompactInr(0)).toBe('₹0');
    expect(formatHumanDate('2016-07-11')).toBe('11 July 2016');
    expect(formatHumanDate('2025-10-30', 'short')).toBe('30 Oct 2025');
    expect(formatHumanDate(null)).toBe('—');
  });
});
