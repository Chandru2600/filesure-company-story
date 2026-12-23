import { describe, expect, it } from 'vitest';
import rawData from '../../filings.json';
import {
  DATA_NOTE_GROUPS,
  explainIssue,
  getRelatedFilings,
  getTransformationsForSource,
} from '../data/audit';
import { processCompanyFilings } from '../data/normalize';
import { buildTimelineGroups } from '../data/timeline';

describe('Traceability, audit notes, and relationships', () => {
  it('preserves all 19 original source records verbatim including duplicates and revisions', () => {
    const dataset = processCompanyFilings(rawData);
    expect(dataset.rawRecords).toHaveLength(19);
    expect(dataset.filings).toHaveLength(19);

    // Every raw entry equals the original root filings.json element verbatim
    for (let i = 0; i < rawData.filings.length; i += 1) {
      expect(dataset.rawRecords[i].sourceIndex).toBe(i);
      expect(dataset.rawRecords[i].raw).toEqual(rawData.filings[i]);
      expect(dataset.filings[i].raw).toEqual(rawData.filings[i]);
    }

    // Both S1081 records keep their exact original date text
    expect(dataset.filings[6].filed.raw).toBe('29/10/2019');
    expect(dataset.filings[7].filed.raw).toBe('2019-10-29');

    // Original revision S1166 and revised S1171 both preserved
    expect(dataset.filings.some((f) => f.id === 'S1166' && f.status === 'superseded')).toBe(true);
    expect(dataset.filings.some((f) => f.id === 'S1171' && f.status === 'revised')).toBe(true);
  });

  it('traces every displayed FY revenue and profit back to its exact source record', () => {
    const dataset = processCompanyFilings(rawData);
    const multipliers: Record<string, number> = {
      rupees: 1,
      lakhs: 100_000,
      crores: 10_000_000,
    };

    for (const year of dataset.years) {
      if (!year.hasAccounts) continue;
      const acct = year.activeAccount!;
      const source = rawData.filings[acct.sourceIndex] as {
        id: string;
        unit: string;
        revenue: number;
        profit: number;
      };

      expect(source.id).toBe(acct.id);
      const mult = multipliers[source.unit];
      expect(year.revenueInr).toBe(Math.round(source.revenue * mult));
      expect(year.profitInr).toBe(Math.round(source.profit * mult));
    }
  });

  it('classifies related filing links honestly as confirmed vs inferred', () => {
    const dataset = processCompanyFilings(rawData);

    // Duplicate S1081 #6 <-> #7: confirmed
    const dup6 = dataset.filings[6];
    const dupLinks = getRelatedFilings(dataset, dup6);
    expect(dupLinks.some((l) => l.filing.sourceIndex === 7 && l.confidence === 'confirmed')).toBe(true);

    // Revision pair S1166 <-> S1171: inferred (no revises field in JSON)
    const s1166 = dataset.filings.find((f) => f.id === 'S1166')!;
    const revLinks = getRelatedFilings(dataset, s1166);
    expect(revLinks.some((l) => l.filing.id === 'S1171' && l.confidence === 'inferred')).toBe(true);

    // Loan pair S1102 <-> S1190: inferred / unverified (no loan ID)
    const s1102 = dataset.filings.find((f) => f.id === 'S1102')!;
    const loanLinks = getRelatedFilings(dataset, s1102);
    expect(loanLinks.some((l) => l.filing.id === 'S1190' && l.confidence === 'inferred')).toBe(true);

    // Same-FY Accounts <-> Annual return (S1014 <-> S1015): confirmed
    const s1014 = dataset.filings.find((f) => f.id === 'S1014')!;
    const fyLinks = getRelatedFilings(dataset, s1014);
    expect(fyLinks.some((l) => l.filing.id === 'S1015' && l.confidence === 'confirmed')).toBe(true);
  });

  it('produces complete plain-English Data Notes and matches Transformation Log entries', () => {
    const dataset = processCompanyFilings(rawData);
    const validGroupKeys = new Set(DATA_NOTE_GROUPS.map((g) => g.key));

    for (const issue of dataset.issues) {
      const exp = explainIssue(issue, dataset.thresholds);
      expect(validGroupKeys.has(exp.group)).toBe(true);
      expect(exp.whatFound.length).toBeGreaterThan(5);
      expect(exp.whyItMatters.length).toBeGreaterThan(5);
      expect(exp.howHandled.length).toBeGreaterThan(5);
      expect(exp.whatRemainsUncertain.length).toBeGreaterThan(3);
    }

    // Transformation log ties accurately to source index 6 (non-ISO date + duplicate merged)
    const s1081DupTx = getTransformationsForSource(dataset.transformations, 6);
    expect(s1081DupTx.map((t) => t.action)).toEqual(['date_normalized', 'duplicate_merged']);
    expect(dataset.transformations).toHaveLength(19);
  });

  it('distinguishes 2 unverified concerns from 3 affected filing IDs', () => {
    const dataset = processCompanyFilings(rawData);
    const unverified = dataset.issues.filter((i) => i.category === 'unverified');
    const uniqueAffectedIds = new Set(unverified.flatMap((i) => i.filingIds));

    expect(unverified).toHaveLength(2);
    expect([...uniqueAffectedIds].sort()).toEqual(['S1102', 'S1190', 'S1239']);
  });

  it('avoids redundant negative signs after "Loss " in timeline narratives', () => {
    const dataset = processCompanyFilings(rawData);
    const groups = buildTimelineGroups(dataset);
    const allDetails = groups.flatMap((g) => g.entries.map((e) => e.detail));

    for (const text of allDetails) {
      expect(text).not.toMatch(/Loss\s+[−-]/);
    }
    expect(allDetails.some((d) => d.includes('Loss ₹3,10,000'))).toBe(true);
    expect(allDetails.some((d) => d.includes('Loss ₹22,60,000'))).toBe(true);
  });
});
