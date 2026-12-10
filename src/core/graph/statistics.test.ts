import { describe, expect, it } from 'vitest';
import { histogram, summarize } from './statistics';

describe('statistics', () => {
  it('summarizes even samples with sample standard deviation and Tukey quartiles', () => {
    const result = summarize([4, 1, 3, 2]);
    expect(result).toMatchObject({
      count: 4,
      mean: 2.5,
      median: 2.5,
      q1: 1.5,
      q3: 3.5,
      min: 1,
      max: 4,
    });
    expect(result?.stdDev).toBeCloseTo(Math.sqrt(5 / 3));
  });

  it('summarizes odd samples without counting the median twice', () => {
    const result = summarize([5, 1, 3, 2, 4]);
    expect(result).toMatchObject({
      count: 5,
      mean: 3,
      median: 3,
      q1: 1.5,
      q3: 4.5,
      min: 1,
      max: 5,
    });
  });

  it('handles constant samples and rejects empty or non-finite input', () => {
    expect(summarize([2, 2, 2])).toMatchObject({
      count: 3,
      mean: 2,
      median: 2,
      stdDev: 0,
      q1: 2,
      q3: 2,
    });
    expect(summarize([])).toBeNull();
    expect(summarize([Number.NaN, Number.POSITIVE_INFINITY])).toBeNull();
    expect(summarize([1, Number.NaN, 3])?.count).toBe(2);
  });

  it('builds histograms with the requested bin count and includes the maximum', () => {
    const bins = histogram([1, 2, 3, 4], 2);
    expect(bins).toHaveLength(2);
    expect(bins[0]?.count).toBe(2);
    expect(bins[1]?.count).toBe(2);
    expect(bins.reduce((total, bin) => total + bin.count, 0)).toBe(4);
    expect(bins[1]?.to).toBeCloseTo(4);
  });

  it('expands degenerate histograms around a constant value', () => {
    const bins = histogram([5, 5, 5], 4);
    expect(bins).toHaveLength(4);
    expect(bins.reduce((total, bin) => total + bin.count, 0)).toBe(3);
    expect(bins[0]!.from).toBeLessThan(5);
    expect(bins[bins.length - 1]!.to).toBeGreaterThan(5);
  });
});
