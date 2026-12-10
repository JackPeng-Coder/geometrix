import { describe, expect, it } from 'vitest';
import { analyzeMean, inverseNormal, normalCdf, studentTCdf, studentTQuantile } from './inference';

describe('mean inference', () => {
  it('matches standard normal and t critical values', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(inverseNormal(0.975)).toBeCloseTo(1.959964, 4);
    expect(studentTCdf(2.776445, 4)).toBeCloseTo(0.975, 4);
    expect(studentTQuantile(0.975, 4)).toBeCloseTo(2.776445, 3);
    expect(studentTQuantile(0.025, 4)).toBeCloseTo(-2.776445, 3);
  });

  it('runs a one-sample z test and confidence interval', () => {
    const result = analyzeMean([1, 2, 3, 4, 5], {
      test: 'z',
      knownStdDev: 2,
      nullMean: 3,
      confidence: 0.95,
      alpha: 0.05,
    });
    expect(result).toMatchObject({ count: 5, mean: 3, statistic: 0, pValue: 1, reject: false });
    expect(result?.interval.lower).toBeCloseTo(1.2472, 3);
    expect(result?.interval.upper).toBeCloseTo(4.7528, 3);
  });

  it('runs a one-sample t test with the sample standard deviation', () => {
    const result = analyzeMean([1, 2, 3, 4, 5], {
      test: 't',
      nullMean: 0,
      confidence: 0.95,
      alpha: 0.05,
    });
    expect(result?.df).toBe(4);
    expect(result?.statistic).toBeCloseTo(4.24264, 4);
    expect(result?.pValue).toBeCloseTo(0.01324, 4);
    expect(result?.interval.lower).toBeCloseTo(1.03676, 3);
    expect(result?.interval.upper).toBeCloseTo(4.96324, 3);
    expect(result?.reject).toBe(true);
  });

  it('retains the null when alpha is smaller than the p-value', () => {
    const result = analyzeMean([1, 2, 3, 4, 5], {
      test: 't',
      nullMean: 0,
      alpha: 0.01,
    });
    expect(result?.pValue).toBeGreaterThan(0.01);
    expect(result?.reject).toBe(false);
  });

  it('rejects insufficient samples and invalid known sigma', () => {
    expect(analyzeMean([1], { test: 't', nullMean: 0 })).toBeNull();
    expect(analyzeMean([1, 2, 3], { test: 'z', knownStdDev: 0, nullMean: 0 })).toBeNull();
  });
});
