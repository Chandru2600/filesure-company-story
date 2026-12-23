import { describe, expect, it } from 'vitest';
import { explainIssue, getRelatedFilings } from '../data/audit';
import { computeLinearScale } from '../data/chartScale';
import { formatHumanDate, formatInr } from '../data/format';
import { parseFilingDate, processCompanyFilings } from '../data/normalize';
import { buildCompanyStory } from '../data/story';
import { buildTimelineGroups, filterAndSortTimeline } from '../data/timeline';

describe('Synthetic edge-case & resilience suite', () => {
  it('handles null, array, and non-object root inputs safely', () => {
    for (const root of [null, undefined, 'bad', 42, [], { company: 'No Array' }]) {
      const ds = processCompanyFilings(root);
      expect(ds.rawCount).toBe(0);
      expect(ds.years).toEqual([]);
      expect(ds.latestReportedYear).toBeNull();
      expect(buildTimelineGroups(ds)).toEqual([]);
      expect(buildCompanyStory(ds)).toContain('No filings are present');
    }
  });

  it('handles missing fields, invalid calendar dates, and malformed rows end-to-end', () => {
    expect(parseFilingDate('31/02/2021').iso).toBeNull();
    expect(parseFilingDate('2020-00-10').iso).toBeNull();
    expect(formatHumanDate('2020-02-30')).toBe('—');

    const ds = processCompanyFilings({
      company: 'Sparse Synthetic Ltd',
      filings: [
        null,
        { id: 'SP1', form: 'Incorporation', filed: '2020-04-01' },
        { id: 'SP2', form: 'Accounts', filed: '31/02/2021', financial_year: '2019-20', unit: 'lakhs', revenue: 25 },
        { id: 'SP3', form: 'Director joined', filed: 'not-a-date', name: null },
        { id: 'SP4', form: 'Loan registered', filed: '2021-05-01', lender: null, amount_inr: null },
      ],
    });

    expect(ds.invalidRecordCount).toBe(1);
    expect(ds.issues.some((i) => i.code === 'invalid_date')).toBe(true);
    expect(ds.issues.some((i) => i.code === 'invalid_numeric')).toBe(true);

    const timeline = buildTimelineGroups(ds);
    expect(timeline.some((g) => g.financialYear === 'Undated')).toBe(true);
    for (const issue of ds.issues) {
      const exp = explainIssue(issue, ds.thresholds);
      expect(exp.howHandled.length).toBeGreaterThan(5);
    }
    const loan = ds.filings.find((f) => f.id === 'SP4')!;
    expect(Array.isArray(getRelatedFilings(ds, loan))).toBe(true);
  });

  it('handles extremely long company and director names without dropping text', () => {
    const longCompany =
      'Shri Venkatasubramanian Consolidated Precision Industrial Packaging & Corrugated Logistics Solutions Private Limited International Holdings';
    const longDirector =
      'Dr. Padmanabhan Krishnamurthy-Subramanian Venkataramanan Narayanaswamy Chattopadhyay Bandyopadhyay III';

    const ds = processCompanyFilings({
      company: longCompany,
      filings: [
        {
          id: 'LN1',
          form: 'Incorporation',
          filed: '2021-04-15',
          capital_inr: 500_000,
          directors: [longDirector],
        },
        {
          id: 'LN2',
          form: 'Director joined',
          filed: '2022-06-01',
          name: longDirector,
        },
      ],
    });

    expect(ds.company).toBe(longCompany);
    expect(ds.directors.latestRecorded).toContain(longDirector);
    expect(buildCompanyStory(ds)).toContain(longCompany);
    const groups = buildTimelineGroups(ds);
    expect(groups.flatMap((g) => g.entries.map((e) => e.detail)).some((d) => d.includes(longDirector))).toBe(true);
  });

  it('preserves extremely large figures verbatim and excludes unsafe numbers from chart math', () => {
    const ds = processCompanyFilings({
      company: 'Giant Corp',
      filings: [
        {
          id: 'BIG1',
          form: 'Accounts',
          filed: '2024-10-01',
          financial_year: '2023-24',
          unit: 'crores',
          revenue: 999_999_999_999,
          profit: -123_456_789_012,
        },
      ],
    });

    const y = ds.years[0];
    expect(y.revenueInr).toBeNull();
    expect(y.revenueExactRupees).toBe('9999999999990000000');
    expect(formatInr(y.revenueExactRupees)).toBe('₹99,99,99,99,99,99,00,00,000');
    expect(y.profitInr).toBeNull();
    expect(y.isLoss).toBe(true);
    expect(ds.issues.some((i) => i.code === 'large_magnitude')).toBe(true);

    const scale = computeLinearScale([y.revenueInr]);
    expect(scale.isEmpty).toBe(true);
  });

  it('handles zero revenue, negative profits, conflicting duplicates, multi-year gaps, revisions, and unknown units together', () => {
    const ds = processCompanyFilings({
      company: 'Mixed Edge Pvt Ltd',
      filings: [
        { id: 'MX1', form: 'Accounts', filed: '2019-10-01', financial_year: '2018-19', unit: 'rupees', revenue: 0, profit: -120_000 },
        // Multi-year gap: 2019-20 and 2020-21 absent
        { id: 'MX2', form: 'Accounts', filed: '2022-09-01', financial_year: '2021-22', unit: 'lakhs', revenue: 100, profit: -10 },
        { id: 'MX2R', form: 'Accounts', filed: '2022-11-15', financial_year: '2021-22', unit: 'lakhs', revenue: 115, profit: 5, note: 'revised' },
        // Conflicting duplicate ID
        { id: 'MX3', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 140, profit: 12 },
        { id: 'MX3', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 210, profit: 18 },
        // Unknown unit
        { id: 'MX4', form: 'Accounts', filed: '2024-10-01', financial_year: '2023-24', unit: 'usd', revenue: 500_000, profit: 40_000 },
      ],
    });

    expect(ds.years.map((y) => y.financialYear)).toEqual([
      '2018-19', '2019-20', '2020-21', '2021-22', '2022-23', '2023-24',
    ]);
    expect(ds.years[0].isZeroRevenue).toBe(true);
    expect(ds.years[0].profitMarginPct).toBeNull();
    expect(ds.years[1].hasAccounts).toBe(false);
    expect(ds.years[2].hasAccounts).toBe(false);
    expect(ds.years[3].isRevised).toBe(true);
    expect(ds.years[3].activeAccount?.id).toBe('MX2R');
    expect(ds.years[3].vsPrevious).toBeNull();
    expect(ds.issues.some((i) => i.code === 'conflicting_duplicate_id')).toBe(true);
    expect(ds.filings.filter((f) => f.id === 'MX3').every((f) => f.status !== 'duplicate_merged')).toBe(true);
    expect(ds.issues.some((i) => i.code === 'unknown_unit')).toBe(true);
    expect(ds.years[5].revenueInr).toBeNull();

    const groups = buildTimelineGroups(ds);
    expect(filterAndSortTimeline(groups, 'financials', 'newest')[0].financialYear).toBe('2023-24');
  });
});
