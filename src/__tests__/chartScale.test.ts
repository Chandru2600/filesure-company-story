import { describe, expect, it } from 'vitest';
import rawData from '../../filings.json';
import { computeBarRect, computeLinearScale, valueToY } from '../data/chartScale';
import { processCompanyFilings } from '../data/normalize';

describe('Dynamic linear chart scales', () => {
  it('computes clean zero-based Revenue ticks for the real dataset', () => {
    const dataset = processCompanyFilings(rawData);
    const revs = dataset.years.map((y) => (y.hasAccounts ? y.revenueInr : null));
    const scale = computeLinearScale(revs, 4);

    expect(scale.min).toBe(0);
    expect(scale.max).toBe(120_000_000);
    expect(scale.ticks).toEqual([0, 30_000_000, 60_000_000, 90_000_000, 120_000_000]);
    expect(scale.hasNegative).toBe(false);
  });

  it('computes diverging Profit/Loss ticks anchored at ₹0 for the real dataset', () => {
    const dataset = processCompanyFilings(rawData);
    const profits = dataset.years.map((y) => (y.hasAccounts ? y.profitInr : null));
    const scale = computeLinearScale(profits, 5);

    expect(scale.min).toBe(-2_500_000);
    expect(scale.max).toBe(12_500_000);
    expect(scale.ticks).toEqual([
      -2_500_000,
      0,
      2_500_000,
      5_000_000,
      7_500_000,
      10_000_000,
      12_500_000,
    ]);
    expect(scale.hasNegative).toBe(true);
  });

  it('keeps FY 2023-24 bar height strictly proportional without exaggeration', () => {
    const dataset = processCompanyFilings(rawData);
    const revScale = computeLinearScale(dataset.years.map((y) => y.revenueInr), 4);
    const fy2324 = dataset.years.find((y) => y.financialYear === '2023-24')!;
    const fy2425 = dataset.years.find((y) => y.financialYear === '2024-25')!;

    const bar2324 = computeBarRect(fy2324.revenueInr!, revScale, 20, 200);
    const bar2425 = computeBarRect(fy2425.revenueInr!, revScale, 20, 200);

    expect(bar2324.height / bar2425.height).toBeCloseTo(fy2324.revenueInr! / fy2425.revenueInr!, 6);
    expect(bar2324.height).toBeLessThan(2); // ~1.485px on 200px plot height
  });

  it('places negative profits below the ₹0 baseline', () => {
    const scale = computeLinearScale([-2_260_000, 10_230_000], 5);
    const zeroY = valueToY(0, scale, 20, 200);
    const lossBar = computeBarRect(-2_260_000, scale, 20, 200);
    const profitBar = computeBarRect(10_230_000, scale, 20, 200);

    expect(lossBar.isNegative).toBe(true);
    expect(lossBar.y).toBeCloseTo(zeroY, 6);
    expect(lossBar.y + lossBar.height).toBeGreaterThan(zeroY);

    expect(profitBar.isNegative).toBe(false);
    expect(profitBar.y).toBeLessThan(zeroY);
    expect(profitBar.y + profitBar.height).toBeCloseTo(zeroY, 6);
  });

  it('handles empty, all-null, zero-only, and all-negative datasets safely', () => {
    const empty = computeLinearScale([]);
    expect(empty.isEmpty).toBe(true);
    expect(empty.ticks).toEqual([0, 1]);

    const nullsOnly = computeLinearScale([null, undefined, null]);
    expect(nullsOnly.isEmpty).toBe(true);

    const zeros = computeLinearScale([0, 0, null]);
    expect(zeros.isZeroOnly).toBe(true);
    expect(zeros.ticks).toContain(0);
    expect(computeBarRect(0, zeros, 0, 100).height).toBe(0);

    const allNeg = computeLinearScale([-500_000, -1_200_000]);
    expect(allNeg.max).toBe(0);
    expect(allNeg.min).toBeLessThan(0);
    expect(allNeg.ticks).toContain(0);
  });

  it('handles extremely large safe numbers cleanly without NaN or Infinity', () => {
    const hugeScale = computeLinearScale([0, 50_000_000_000_000]);
    expect(hugeScale.max).toBeGreaterThanOrEqual(50_000_000_000_000);
    expect(Number.isFinite(hugeScale.step)).toBe(true);
    expect(hugeScale.ticks.every((t) => Number.isFinite(t))).toBe(true);

    // Beyond Number.MAX_SAFE_INTEGER: normalize sets inr=null and preserves exactRupees
    const hugeDataset = processCompanyFilings({
      company: 'Mega Co',
      filings: [
        {
          id: 'M1',
          form: 'Accounts',
          filed: '2025-10-01',
          financial_year: '2024-25',
          unit: 'crores',
          revenue: 9_999_999_999,
          profit: -100,
        },
      ],
    });
    expect(hugeDataset.years[0].revenueInr).toBeNull();
    expect(hugeDataset.years[0].revenueExactRupees).toBe('99999999990000000');
  });

  it('keeps missing years in contiguous FY order without filling zeros', () => {
    const gapDataset = processCompanyFilings({
      company: 'Gap Co',
      filings: [
        { id: 'G1', form: 'Accounts', filed: '2021-10-01', financial_year: '2020-21', unit: 'lakhs', revenue: 50, profit: 5 },
        { id: 'G2', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 80, profit: 10 },
      ],
    });
    expect(gapDataset.years.map((y) => y.financialYear)).toEqual(['2020-21', '2021-22', '2022-23']);
    expect(gapDataset.years[1].hasAccounts).toBe(false);
    expect(gapDataset.years[1].revenueInr).toBeNull();
    expect(gapDataset.years[2].vsPrevious).toBeNull();
  });
});
