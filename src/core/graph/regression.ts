import { formatNumber } from '../math/format';
import type { RegressionModel } from '../document/types';

type XY = { x: number; y: number };
import type { RegressionResult } from './types';

function solveLinearSystem(matrix: number[][], vector: number[]): number[] | null {
  const size = vector.length;
  const a = matrix.map((row, index) => [...row, vector[index] ?? 0]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(a[row]?.[column] ?? 0) > Math.abs(a[pivot]?.[column] ?? 0)) pivot = row;
    }
    const pivotValue = a[pivot]?.[column] ?? 0;
    if (Math.abs(pivotValue) < 1e-12) return null;
    [a[column], a[pivot]] = [a[pivot]!, a[column]!];
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = (a[row]?.[column] ?? 0) / (a[column]?.[column] ?? 1);
      if (factor === 0) continue;
      for (let k = column; k <= size; k += 1) {
        a[row]![k] = (a[row]?.[k] ?? 0) - factor * (a[column]?.[k] ?? 0);
      }
    }
  }
  return a.map((row, index) => (row?.[size] ?? 0) / (row?.[index] ?? 1));
}

function rSquared(points: XY[], predict: (x: number) => number): number {
  const mean = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let residual = 0;
  let total = 0;
  for (const point of points) {
    const prediction = predict(point.x);
    residual += (point.y - prediction) ** 2;
    total += (point.y - mean) ** 2;
  }
  if (total < 1e-14) return residual < 1e-14 ? 1 : 0;
  return Math.max(0, Math.min(1, 1 - residual / total));
}

function formatTerm(coefficient: number, suffix: string, first: boolean): string {
  const absolute = Math.abs(coefficient);
  const number = suffix && Math.abs(absolute - 1) < 1e-12 ? '' : formatNumber(absolute, 6);
  const body = `${number}${suffix}`;
  if (first) return coefficient < 0 ? `-${body}` : body;
  return coefficient < 0 ? ` - ${body}` : ` + ${body}`;
}

function polynomialExpression(coefficients: number[]): string {
  const parts: string[] = [];
  for (let degree = coefficients.length - 1; degree >= 0; degree -= 1) {
    const coefficient = coefficients[degree] ?? 0;
    if (Math.abs(coefficient) < 1e-12) continue;
    const suffix = degree === 0 ? '' : degree === 1 ? 'x' : `x^${degree}`;
    parts.push(formatTerm(coefficient, suffix, parts.length === 0));
  }
  return parts.length ? parts.join('') : '0';
}

function polynomialFit(points: XY[], degree: number): RegressionResult | null {
  if (points.length < degree + 1) return null;
  const size = degree + 1;
  const matrix: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const vector = new Array<number>(size).fill(0);
  for (const point of points) {
    for (let row = 0; row < size; row += 1) {
      vector[row] = (vector[row] ?? 0) + point.y * point.x ** row;
      for (let column = 0; column < size; column += 1) {
        matrix[row]![column] = (matrix[row]?.[column] ?? 0) + point.x ** (row + column);
      }
    }
  }
  const coefficients = solveLinearSystem(matrix, vector);
  if (!coefficients) return null;
  const predict = (x: number) => coefficients.reduce((sum, coefficient, index) => sum + coefficient * x ** index, 0);
  return {
    ok: true,
    model: ['linear', 'quadratic', 'cubic'][degree] ?? `degree-${degree}`,
    expression: polynomialExpression(coefficients),
    coefficients,
    r2: rSquared(points, predict),
    predict,
  };
}

function linearFit(points: XY[], accessor: (point: XY) => number): [number, number] | null {
  const n = points.length;
  if (n < 2) return null;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / n;
  const meanY = points.reduce((sum, point) => sum + accessor(point), 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (const point of points) {
    const dx = point.x - meanX;
    numerator += dx * (accessor(point) - meanY);
    denominator += dx * dx;
  }
  if (Math.abs(denominator) < 1e-14) return null;
  const slope = numerator / denominator;
  return [meanY - slope * meanX, slope];
}

function sinusoidalFit(points: XY[]): RegressionResult | null {
  if (points.length < 5) return null;
  const xs = points.map((p) => p.x);
  const span = Math.max(...xs) - Math.min(...xs);
  if (!(span > 0)) return null;
  const minFrequency = 0.05;
  const maxFrequency = Math.max(12, (Math.PI * 8) / span);

  const fitAt = (frequency: number): { coefficients: [number, number, number]; ssr: number } | null => {
    const matrix: number[][] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const vector = [0, 0, 0];
    for (const point of points) {
      const basis = [Math.sin(frequency * point.x), Math.cos(frequency * point.x), 1];
      for (let row = 0; row < 3; row += 1) {
        vector[row] = (vector[row] ?? 0) + point.y * (basis[row] ?? 0);
        for (let column = 0; column < 3; column += 1) {
          matrix[row]![column] = (matrix[row]?.[column] ?? 0) + (basis[row] ?? 0) * (basis[column] ?? 0);
        }
      }
    }
    const coefficients = solveLinearSystem(matrix, vector);
    if (!coefficients) return null;
    let ssr = 0;
    for (const point of points) {
      const prediction =
        (coefficients[0] ?? 0) * Math.sin(frequency * point.x) +
        (coefficients[1] ?? 0) * Math.cos(frequency * point.x) +
        (coefficients[2] ?? 0);
      ssr += (point.y - prediction) ** 2;
    }
    return {
      coefficients: [coefficients[0] ?? 0, coefficients[1] ?? 0, coefficients[2] ?? 0],
      ssr,
    };
  };

  let bestFrequency = 1;
  let bestFit = fitAt(1);
  const steps = 240;
  for (let index = 0; index <= steps; index += 1) {
    const frequency = minFrequency + ((maxFrequency - minFrequency) * index) / steps;
    const fit = fitAt(frequency);
    if (fit && (!bestFit || fit.ssr < bestFit.ssr)) {
      bestFit = fit;
      bestFrequency = frequency;
    }
  }
  if (!bestFit) return null;

  let left = Math.max(0.001, bestFrequency - (maxFrequency - minFrequency) / steps);
  let right = bestFrequency + (maxFrequency - minFrequency) / steps;
  for (let pass = 0; pass < 3; pass += 1) {
    for (let index = 0; index <= 20; index += 1) {
      const frequency = left + ((right - left) * index) / 20;
      const fit = fitAt(frequency);
      if (fit && fit.ssr < bestFit.ssr) {
        bestFit = fit;
        bestFrequency = frequency;
      }
    }
    const spanStep = (right - left) / 4;
    left = Math.max(0.001, bestFrequency - spanStep);
    right = bestFrequency + spanStep;
  }

  const [sine, cosine, offset] = bestFit.coefficients;
  const amplitude = Math.hypot(sine, cosine);
  let phase = Math.atan2(cosine, sine);
  if (amplitude < 1e-12) phase = 0;
  const predict = (x: number) => amplitude * Math.sin(bestFrequency * x + phase) + offset;
  return {
    ok: true,
    model: 'sinusoidal',
    expression: `${formatNumber(amplitude, 6)} sin(${formatNumber(bestFrequency, 6)} x + ${formatNumber(phase, 6)}) + ${formatNumber(offset, 6)}`,
    coefficients: [amplitude, bestFrequency, phase, offset],
    r2: rSquared(points, predict),
    predict,
  };
}

export function regress(points: XY[], model: RegressionModel): RegressionResult {
  const clean = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const fail = (error: string): RegressionResult => ({
    ok: false,
    model,
    expression: '',
    coefficients: [],
    r2: 0,
    predict: () => Number.NaN,
    error,
  });

  if (clean.length < 2) return fail('Add at least two data points.');

  if (model === 'linear' || model === 'quadratic' || model === 'cubic') {
    const degree = model === 'linear' ? 1 : model === 'quadratic' ? 2 : 3;
    const result = polynomialFit(clean, degree);
    return result ?? fail('The data cannot be fitted with this model.');
  }

  if (model === 'exponential') {
    if (clean.some((point) => point.y <= 0)) return fail('Exponential regression needs positive y values.');
    const fit = linearFit(clean, (point) => Math.log(point.y));
    if (!fit) return fail('The data cannot be fitted with this model.');
    const [intercept, slope] = fit;
    const a = Math.exp(intercept);
    const predict = (x: number) => a * Math.exp(slope * x);
    return {
      ok: true,
      model,
      expression: `${formatNumber(a, 6)} e^(${formatNumber(slope, 6)} x)`,
      coefficients: [a, slope],
      r2: rSquared(clean, predict),
      predict,
    };
  }

  if (model === 'logarithmic') {
    if (clean.some((point) => point.x <= 0)) return fail('Logarithmic regression needs positive x values.');
    const transformed = clean.map((point) => ({ x: Math.log(point.x), y: point.y }));
    const fit = linearFit(transformed, (point) => point.y);
    if (!fit) return fail('The data cannot be fitted with this model.');
    const [a, b] = fit;
    const predict = (x: number) => a + b * Math.log(x);
    return {
      ok: true,
      model,
      expression: `${formatNumber(a, 6)} + ${formatNumber(b, 6)} ln(x)`,
      coefficients: [a, b],
      r2: rSquared(clean, predict),
      predict,
    };
  }

  if (model === 'power') {
    if (clean.some((point) => point.x <= 0 || point.y <= 0)) {
      return fail('Power regression needs positive x and y values.');
    }
    const transformed = clean.map((point) => ({ x: Math.log(point.x), y: Math.log(point.y) }));
    const fit = linearFit(transformed, (point) => point.y);
    if (!fit) return fail('The data cannot be fitted with this model.');
    const [intercept, exponent] = fit;
    const a = Math.exp(intercept);
    const predict = (x: number) => a * x ** exponent;
    return {
      ok: true,
      model,
      expression: `${formatNumber(a, 6)} x^${formatNumber(exponent, 6)}`,
      coefficients: [a, exponent],
      r2: rSquared(clean, predict),
      predict,
    };
  }

  const sinusoidal = sinusoidalFit(clean);
  return sinusoidal ?? fail('The data cannot be fitted with this model.');
}
