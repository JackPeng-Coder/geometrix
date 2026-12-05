import type { ViewportState } from '../document/types';
import type { AnalysisPoint, AnalysisResult, DetectedExpression } from './types';
import { evaluateCompiled } from './sample';

interface AnalyzeOptions {
  samples?: number;
}

function makeEvaluator(detected: DetectedExpression, params: Record<string, number>) {
  return (x: number): number => {
    if (detected.kind !== 'explicit' || !detected.compiled) return Number.NaN;
    const env = { ...params, x };
    if (detected.domain && evaluateCompiled(detected.domain, env) === 0) return Number.NaN;
    return evaluateCompiled(detected.compiled, env);
  };
}

function uniquePoints(points: AnalysisPoint[], tolerance: number): AnalysisPoint[] {
  const result: AnalysisPoint[] = [];
  for (const point of points) {
    if (result.every((existing) => Math.abs(existing.x - point.x) > tolerance)) {
      result.push(point);
    }
  }
  return result;
}

function bisect(
  fn: (x: number) => number,
  left: number,
  right: number,
  iterations = 60,
): number | null {
  let a = left;
  let b = right;
  let fa = fn(a);
  let fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb) || fa === 0) return fa === 0 ? a : null;
  if (fb === 0) return b;
  if (fa * fb > 0) return null;
  for (let index = 0; index < iterations; index += 1) {
    const mid = (a + b) / 2;
    const fm = fn(mid);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < 1e-12) return mid;
    if (fa * fm < 0) {
      b = mid;
      fb = fm;
    } else {
      a = mid;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

function refineExtremum(
  fn: (x: number) => number,
  left: number,
  right: number,
  mode: 'min' | 'max',
): { x: number; y: number } | null {
  let a = left;
  let b = right;
  const ratio = (Math.sqrt(5) - 1) / 2;
  for (let index = 0; index < 48 && b - a > 1e-9; index += 1) {
    const c = b - (b - a) * ratio;
    const d = a + (b - a) * ratio;
    const fc = fn(c);
    const fd = fn(d);
    if (!Number.isFinite(fc) || !Number.isFinite(fd)) return null;
    if (mode === 'min' ? fc < fd : fc > fd) b = d;
    else a = c;
  }
  const x = (a + b) / 2;
  const y = fn(x);
  return Number.isFinite(y) ? { x, y } : null;
}

export function analyzeExpression(
  detected: DetectedExpression,
  viewport: ViewportState,
  params: Record<string, number> = {},
  options: AnalyzeOptions = {},
): AnalysisResult {
  if (detected.kind !== 'explicit' || !detected.compiled) {
    return { roots: [], extrema: [], yIntercept: null };
  }
  const fn = makeEvaluator(detected, params);
  const samples = Math.max(300, options.samples ?? 1400);
  const xs: number[] = [];
  const ys: number[] = [];

  for (let index = 0; index < samples; index += 1) {
    const x = viewport.xMin + ((viewport.xMax - viewport.xMin) * index) / (samples - 1);
    xs.push(x);
    ys.push(fn(x));
  }

  const roots: AnalysisPoint[] = [];
  for (let index = 0; index < samples - 1; index += 1) {
    const y1 = ys[index] ?? Number.NaN;
    const y2 = ys[index + 1] ?? Number.NaN;
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) continue;
    if (Math.abs(y1) < 1e-8) {
      roots.push({ x: xs[index] ?? 0, y: 0, kind: 'root', expressionIds: [] });
      continue;
    }
    if (y1 * y2 < 0) {
      const root = bisect(fn, xs[index] ?? 0, xs[index + 1] ?? 0);
      if (root !== null) {
        const value = fn(root);
        if (Number.isFinite(value) && Math.abs(value) < 1e-4) {
          roots.push({ x: root, y: 0, kind: 'root', expressionIds: [] });
        }
      }
    }
  }

  const extrema: AnalysisPoint[] = [];
  const slopes: number[] = [];
  for (let index = 0; index < samples - 1; index += 1) {
    const a = ys[index] ?? Number.NaN;
    const b = ys[index + 1] ?? Number.NaN;
    slopes.push(Number.isFinite(a) && Number.isFinite(b) ? b - a : Number.NaN);
  }
  for (let index = 1; index < slopes.length; index += 1) {
    const previousSlope = slopes[index - 1] ?? Number.NaN;
    const slope = slopes[index] ?? Number.NaN;
    if (!Number.isFinite(previousSlope) || !Number.isFinite(slope)) continue;
    const isMin = previousSlope < 0 && slope >= 0;
    const isMax = previousSlope > 0 && slope <= 0;
    if (!isMin && !isMax) continue;
    const refined = refineExtremum(
      fn,
      xs[Math.max(0, index - 1)] ?? 0,
      xs[Math.min(samples - 1, index + 1)] ?? 0,
      isMax ? 'max' : 'min',
    );
    if (refined) {
      extrema.push({
        x: refined.x,
        y: refined.y,
        kind: 'extremum',
        expressionIds: [],
        label: isMax ? 'max' : 'min',
      });
    }
    if (extrema.length >= 40) break;
  }

  let yIntercept: AnalysisPoint | null = null;
  if (viewport.xMin <= 0 && viewport.xMax >= 0) {
    const value = fn(0);
    if (Number.isFinite(value)) {
      yIntercept = { x: 0, y: value, kind: 'y-intercept', expressionIds: [] };
    }
  }

  const tolerance = Math.max(1e-6, (viewport.xMax - viewport.xMin) / samples / 4);
  return {
    roots: uniquePoints(roots, tolerance).slice(0, 100),
    extrema: uniquePoints(extrema, tolerance).slice(0, 40),
    yIntercept,
  };
}

export function findIntersections(
  first: DetectedExpression,
  second: DetectedExpression,
  viewport: ViewportState,
  params: Record<string, number> = {},
  options: AnalyzeOptions = {},
): AnalysisPoint[] {
  if (first.kind !== 'explicit' || second.kind !== 'explicit') return [];
  const f = makeEvaluator(first, params);
  const g = makeEvaluator(second, params);
  const difference = (x: number): number => f(x) - g(x);
  const samples = Math.max(300, options.samples ?? 1200);
  const points: AnalysisPoint[] = [];

  let previousX = viewport.xMin;
  let previousDiff = difference(previousX);
  for (let index = 1; index < samples; index += 1) {
    const x = viewport.xMin + ((viewport.xMax - viewport.xMin) * index) / (samples - 1);
    const currentDiff = difference(x);
    if (
      Number.isFinite(previousDiff) &&
      Number.isFinite(currentDiff) &&
      previousDiff * currentDiff < 0
    ) {
      const root = bisect(difference, previousX, x);
      if (root !== null) {
        const y = f(root);
        if (Number.isFinite(y) && Math.abs(difference(root)) < 1e-4) {
          points.push({
            x: root,
            y,
            kind: 'intersection',
            expressionIds: [],
          });
        }
      }
    }
    previousX = x;
    previousDiff = currentDiff;
  }

  const tolerance = Math.max(1e-6, (viewport.xMax - viewport.xMin) / samples / 4);
  return uniquePoints(points, tolerance).slice(0, 80);
}
