import type { HistogramBin } from './statistics';

export type ProbabilityDistribution =
  | { kind: 'normal'; mean: number; stdDev: number }
  | { kind: 'binomial'; trials: number; probability: number }
  | { kind: 'uniform'; min: number; max: number };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalStdDev(distribution: Extract<ProbabilityDistribution, { kind: 'normal' }>): number {
  return Math.max(1e-9, Math.abs(distribution.stdDev));
}

function binomialTrials(distribution: Extract<ProbabilityDistribution, { kind: 'binomial' }>): number {
  return Math.max(0, Math.round(distribution.trials));
}

function binomialProbability(distribution: Extract<ProbabilityDistribution, { kind: 'binomial' }>): number {
  return clamp(distribution.probability, 0, 1);
}

function combination(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const count = Math.min(k, n - k);
  let result = 1;
  for (let index = 1; index <= count; index += 1) {
    result = (result * (n - count + index)) / index;
  }
  return result;
}

/** Probability density (continuous) or probability mass (binomial). */
export function distributionPdf(distribution: ProbabilityDistribution, x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (distribution.kind === 'normal') {
    const sd = normalStdDev(distribution);
    const z = (x - distribution.mean) / sd;
    return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(Math.PI * 2));
  }
  if (distribution.kind === 'uniform') {
    const min = Math.min(distribution.min, distribution.max);
    const max = Math.max(distribution.min, distribution.max);
    if (max - min < 1e-12) return 0;
    return x >= min && x <= max ? 1 / (max - min) : 0;
  }
  const trials = binomialTrials(distribution);
  const probability = binomialProbability(distribution);
  if (!Number.isInteger(x) || x < 0 || x > trials) return 0;
  return combination(trials, x) * Math.pow(probability, x) * Math.pow(1 - probability, trials - x);
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const value = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * value);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-value * value));
}

/** Cumulative distribution function; for binomial, P(X ≤ x). */
export function distributionCdf(distribution: ProbabilityDistribution, x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (distribution.kind === 'normal') {
    const sd = normalStdDev(distribution);
    return 0.5 * (1 + erf((x - distribution.mean) / (sd * Math.SQRT2)));
  }
  if (distribution.kind === 'uniform') {
    const min = Math.min(distribution.min, distribution.max);
    const max = Math.max(distribution.min, distribution.max);
    if (max - min < 1e-12) return x >= min ? 1 : 0;
    return clamp((x - min) / (max - min), 0, 1);
  }
  const trials = binomialTrials(distribution);
  const limit = Math.min(trials, Math.floor(x));
  let total = 0;
  for (let index = 0; index <= limit; index += 1) {
    total += distributionPdf(distribution, index);
  }
  return clamp(total, 0, 1);
}

/** Probability mass expected inside a histogram bin. */
export function binProbability(
  distribution: ProbabilityDistribution,
  bin: HistogramBin,
  last: boolean,
): number {
  if (distribution.kind !== 'binomial') {
    return Math.max(0, distributionCdf(distribution, bin.to) - distributionCdf(distribution, bin.from));
  }
  const trials = binomialTrials(distribution);
  let total = 0;
  for (
    let value = Math.max(0, Math.ceil(bin.from));
    value <= Math.min(trials, Math.floor(bin.to));
    value += 1
  ) {
    if (value < bin.to - 1e-9 || (last && value <= bin.to + 1e-9)) {
      total += distributionPdf(distribution, value);
    }
  }
  return clamp(total, 0, 1);
}

export function expectedCounts(
  distribution: ProbabilityDistribution,
  bins: HistogramBin[],
  sampleCount: number,
): number[] {
  return bins.map((bin, index) => binProbability(distribution, bin, index === bins.length - 1) * sampleCount);
}

export function sampleDistribution(
  distribution: ProbabilityDistribution,
  count: number,
  rng: () => number = Math.random,
): number[] {
  const size = Math.max(0, Math.round(count));
  const result: number[] = [];
  if (distribution.kind === 'uniform') {
    const min = Math.min(distribution.min, distribution.max);
    const max = Math.max(distribution.min, distribution.max);
    for (let index = 0; index < size; index += 1) {
      result.push(min + (max - min) * rng());
    }
    return result;
  }
  if (distribution.kind === 'binomial') {
    const trials = binomialTrials(distribution);
    const probability = binomialProbability(distribution);
    for (let index = 0; index < size; index += 1) {
      let successes = 0;
      for (let trial = 0; trial < trials; trial += 1) {
        if (rng() < probability) successes += 1;
      }
      result.push(successes);
    }
    return result;
  }
  const sd = normalStdDev(distribution);
  for (let index = 0; index < size; index += 1) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    result.push(distribution.mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2));
  }
  return result;
}
