import { summarize } from './statistics';

export type MeanTestKind = 'z' | 't';

export interface MeanInferenceOptions {
  test: MeanTestKind;
  nullMean: number;
  knownStdDev?: number;
  confidence?: number;
  alpha?: number;
}

export interface MeanInference {
  test: MeanTestKind;
  count: number;
  mean: number;
  sampleStdDev: number;
  standardError: number;
  statistic: number;
  df?: number;
  pValue: number;
  confidence: number;
  alpha: number;
  interval: { lower: number; upper: number };
  reject: boolean;
}

function logGamma(value: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (value < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * value)) - logGamma(1 - value);
  }
  let x = 0.99999999999980993;
  const z = value - 1;
  for (let index = 0; index < coefficients.length; index += 1) {
    x += coefficients[index]! / (z + index + 1);
  }
  const t = z + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 200;
  const epsilon = 3e-14;
  const tiny = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const m2 = 2 * iteration;
    let aa = (iteration * (b - iteration) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + iteration) * (qab + iteration) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return h;
}

function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const factor = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (factor * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (factor * betaContinuedFraction(b, a, 1 - x)) / b;
}

export function studentTCdf(value: number, df: number): number {
  if (!Number.isFinite(value) || df <= 0) return Number.NaN;
  if (value === 0) return 0.5;
  const x = df / (df + value * value);
  const tail = 0.5 * regularizedIncompleteBeta(df / 2, 0.5, x);
  return value > 0 ? 1 - tail : tail;
}

function erf(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return sign * (1 - poly * Math.exp(-x * x));
}

export function normalCdf(value: number): number {
  return 0.5 * (1 + erf(value / Math.SQRT2));
}

/** Acklam's inverse normal CDF approximation. */
export function inverseNormal(probability: number): number {
  const p = Math.min(1 - 1e-15, Math.max(1e-15, probability));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
  }
  if (p > 1 - 0.02425) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
  }
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
    (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
  );
}

export function studentTQuantile(probability: number, df: number): number {
  if (df <= 0) return Number.NaN;
  if (probability <= 0) return Number.NEGATIVE_INFINITY;
  if (probability >= 1) return Number.POSITIVE_INFINITY;
  if (probability === 0.5) return 0;
  if (probability < 0.5) return -studentTQuantile(1 - probability, df);
  let low = 0;
  let high = 1;
  while (studentTCdf(high, df) < probability && high < 1e6) high *= 2;
  for (let iteration = 0; iteration < 90; iteration += 1) {
    const middle = (low + high) / 2;
    if (studentTCdf(middle, df) < probability) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function analyzeMean(values: number[], options: MeanInferenceOptions): MeanInference | null {
  const summary = summarize(values);
  if (!summary || summary.count < 2) return null;
  const confidence = Math.min(0.999, Math.max(0.5, options.confidence ?? 0.95));
  const alpha = Math.min(0.5, Math.max(1e-6, options.alpha ?? 0.05));
  const nullMean = Number.isFinite(options.nullMean) ? options.nullMean : 0;
  const sampleStdDev = summary.stdDev;
  const useKnown = options.test === 'z';
  const knownStdDev =
    typeof options.knownStdDev === 'number' && Number.isFinite(options.knownStdDev)
      ? Math.abs(options.knownStdDev)
      : 0;
  if (useKnown && knownStdDev < 1e-12) return null;
  const standardDeviation = useKnown ? knownStdDev : sampleStdDev;
  const standardError = standardDeviation / Math.sqrt(summary.count);
  const df = summary.count - 1;

  let statistic: number;
  let pValue: number;
  let critical: number;
  if (standardError < 1e-12) {
    statistic = Math.abs(summary.mean - nullMean) < 1e-12 ? 0 : Number.POSITIVE_INFINITY;
    pValue = statistic === 0 ? 1 : 0;
    critical = useKnown
      ? inverseNormal(1 - (1 - confidence) / 2)
      : studentTQuantile(1 - (1 - confidence) / 2, df);
  } else {
    statistic = (summary.mean - nullMean) / standardError;
    if (Math.abs(statistic) < 1e-12) {
      pValue = 1;
    } else if (useKnown) {
      pValue = 2 * (1 - normalCdf(Math.abs(statistic)));
    } else {
      pValue = 2 * (1 - studentTCdf(Math.abs(statistic), df));
    }
    critical = useKnown
      ? inverseNormal(1 - (1 - confidence) / 2)
      : studentTQuantile(1 - (1 - confidence) / 2, df);
  }
  const margin = critical * standardError;
  return {
    test: options.test,
    count: summary.count,
    mean: summary.mean,
    sampleStdDev,
    standardError,
    statistic,
    ...(useKnown ? {} : { df }),
    pValue: Math.min(1, Math.max(0, pValue)),
    confidence,
    alpha,
    interval: {
      lower: summary.mean - margin,
      upper: summary.mean + margin,
    },
    reject: pValue < alpha,
  };
}
