import { describe, expect, it } from 'vitest';
import { distributionCdf, distributionPdf, expectedCounts, sampleDistribution } from './probability';

describe('probability distributions', () => {
  it('computes normal density and cumulative probabilities', () => {
    const normal = { kind: 'normal' as const, mean: 2, stdDev: 3 };
    expect(distributionPdf(normal, 2)).toBeCloseTo(1 / (3 * Math.sqrt(Math.PI * 2)));
    expect(distributionPdf(normal, 5)).toBeCloseTo(distributionPdf(normal, -1));
    expect(distributionCdf(normal, 2)).toBeCloseTo(0.5);
    expect(distributionCdf(normal, 5)).toBeGreaterThan(0.5);
    expect(distributionCdf(normal, -1)).toBeLessThan(0.5);
  });

  it('computes uniform density and cdf', () => {
    const uniform = { kind: 'uniform' as const, min: 0, max: 2 };
    expect(distributionPdf(uniform, 1)).toBeCloseTo(0.5);
    expect(distributionPdf(uniform, -1)).toBe(0);
    expect(distributionPdf(uniform, 3)).toBe(0);
    expect(distributionCdf(uniform, 0.5)).toBeCloseTo(0.25);
    expect(distributionCdf(uniform, 1.5)).toBeCloseTo(0.75);
  });

  it('computes binomial mass and sums to one', () => {
    const binomial = { kind: 'binomial' as const, trials: 4, probability: 0.5 };
    const masses = [0, 1, 2, 3, 4].map((value) => distributionPdf(binomial, value));
    expect(masses).toEqual([1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16]);
    expect(masses.reduce((total, value) => total + value, 0)).toBeCloseTo(1);
  });

  it('turns probability mass into expected histogram counts', () => {
    const normal = { kind: 'normal' as const, mean: 0, stdDev: 1 };
    const bins = [
      { from: -4, to: -2, count: 0 },
      { from: -2, to: 0, count: 0 },
      { from: 0, to: 2, count: 0 },
      { from: 2, to: 4, count: 0 },
    ];
    const expected = expectedCounts(normal, bins, 100);
    expect(expected.reduce((total, value) => total + value, 0)).toBeCloseTo(100, 1);
    expect(expected[0]).toBeLessThan(expected[1]!);

    const binomial = { kind: 'binomial' as const, trials: 4, probability: 0.5 };
    const discrete = [
      { from: -0.5, to: 2.5, count: 0 },
      { from: 2.5, to: 4.5, count: 0 },
    ];
    expect(expectedCounts(binomial, discrete, 20).reduce((total, value) => total + value, 0)).toBeCloseTo(20);
  });

  it('samples distributions with an injected random source', () => {
    const uniform = { kind: 'uniform' as const, min: 0, max: 2 };
    expect(sampleDistribution(uniform, 3, () => 0.25)).toEqual([0.5, 0.5, 0.5]);

    const normal = { kind: 'normal' as const, mean: 0, stdDev: 1 };
    const normalSamples = sampleDistribution(normal, 4, () => 0.5);
    expect(normalSamples).toHaveLength(4);
    expect(normalSamples.every((value) => Number.isFinite(value))).toBe(true);

    const binomial = { kind: 'binomial' as const, trials: 3, probability: 0.5 };
    expect(sampleDistribution(binomial, 3, () => 0.4)).toEqual([3, 3, 3]);
    expect(sampleDistribution(binomial, 0, () => 0.4)).toEqual([]);
  });
});
