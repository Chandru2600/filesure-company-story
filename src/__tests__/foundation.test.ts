import { describe, expect, it } from 'vitest';
import rawData from '../../filings.json';

describe('Dataset foundation', () => {
  it('loads root filings.json as the single source of truth', () => {
    expect(rawData.company).toBe('Tarangini Packaging Private Limited');
    expect(rawData.note).toBe('This company and every figure are made up.');
    expect(rawData.filings).toHaveLength(19);
    expect(new Set(rawData.filings.map((filing) => filing.id)).size).toBe(18);
  });
});
