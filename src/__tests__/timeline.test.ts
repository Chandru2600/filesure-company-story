import { describe, expect, it } from 'vitest';
import rawData from '../../filings.json';
import { processCompanyFilings } from '../data/normalize';
import { buildTimelineGroups, filterAndSortTimeline } from '../data/timeline';

describe('Timeline builder, filters, and sorting', () => {
  it('groups filings cleanly by FY, retains FY 2020-21 director events, and separates S1129 filing date', () => {
    const dataset = processCompanyFilings(rawData);
    const groups = buildTimelineGroups(dataset);

    expect(groups.map((g) => g.financialYear)).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);

    const fy1920 = groups.find((g) => g.financialYear === '2019-20')!;
    const s1129 = fy1920.entries.find((e) => e.filingId === 'S1129')!;
    expect(s1129).toBeDefined();
    expect(s1129.crossPeriodNote).toBe('Filed in FY 2020-21');

    // Loan repayment S1190 (2019-06-30) precedes registration S1102 (2020-01-20) inside FY 2019-20
    const s1190 = fy1920.entries.find((e) => e.filingId === 'S1190')!;
    expect(s1190.isFlagged).toBe(true);
    expect(s1190.detail).toContain('204 days before S1102');

    // FY 2020-21 keeps the absent-accounts notice AND retains both director changes
    const fy2021 = groups.find((g) => g.financialYear === '2020-21')!;
    expect(fy2021.entries.some((e) => e.isGap)).toBe(true);
    expect(fy2021.entries.filter((e) => e.category === 'people_capital').map((e) => e.filingId)).toEqual([
      'S1130',
      'S1131',
    ]);

    // Revised pair S1166 + S1171 both preserved; duplicate S1081 appears only once
    const fy2122 = groups.find((g) => g.financialYear === '2021-22')!;
    expect(fy2122.entries.map((e) => e.filingId)).toEqual(['S1166', 'S1171']);
    expect(fy2122.entries[0].isSuperseded).toBe(true);
    expect(fy2122.entries[1].badge?.label).toBe('Revised');

    const fy1819 = groups.find((g) => g.financialYear === '2018-19')!;
    expect(fy1819.entries.filter((e) => e.filingId === 'S1081')).toHaveLength(1);
  });

  it('filters correctly across all categories and supports oldest/newest sorting', () => {
    const dataset = processCompanyFilings(rawData);
    const groups = buildTimelineGroups(dataset);

    const people = filterAndSortTimeline(groups, 'people_capital', 'oldest');
    const peopleIds = people.flatMap((g) => g.entries.map((e) => e.filingId));
    expect(peopleIds).toEqual(['S1001', 'S1077', 'S1130', 'S1131']);

    const loans = filterAndSortTimeline(groups, 'loans', 'oldest');
    const loanIds = loans.flatMap((g) => g.entries.map((e) => e.filingId));
    expect(loanIds).toEqual(['S1190', 'S1102']);

    const flagged = filterAndSortTimeline(groups, 'flagged', 'oldest');
    const flaggedIds = flagged.flatMap((g) => g.entries.map((e) => e.filingId));
    expect(flaggedIds).toEqual(['S1190', 'S1102', 'S1239']);

    const newest = filterAndSortTimeline(groups, 'all', 'newest');
    expect(newest[0].financialYear).toBe('2024-25');
    expect(newest[newest.length - 1].financialYear).toBe('2016-17');
  });

  it('handles empty datasets, missing fields, invalid dates, and long names cleanly', () => {
    const empty = processCompanyFilings({ company: 'Empty', filings: [] });
    expect(buildTimelineGroups(empty)).toEqual([]);

    const edge = processCompanyFilings({
      company: 'Very Long Company Name Private Limited',
      filings: [
        {
          id: 'E1',
          form: 'Director joined',
          filed: 'invalid-date',
          financial_year: null,
          name: 'Dr. Venkataraman Subramanian Krishnan Iyer-Chattopadhyay III',
        },
        {
          id: 'E2',
          form: 'Loan registered',
          filed: '2023-05-10',
          financial_year: null,
          lender: null,
          amount_inr: 500_000,
        },
      ],
    });
    const groups = buildTimelineGroups(edge);
    const undated = groups.find((g) => g.financialYear === 'Undated');
    expect(undated).toBeDefined();
    expect(undated!.entries[0].detail).toContain('Venkataraman');

    const emptyFlagged = filterAndSortTimeline(groups, 'flagged', 'oldest');
    expect(emptyFlagged).toEqual([]);
  });
});
