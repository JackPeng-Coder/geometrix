import type { CompiledExpression } from '../math/ast';
import type { ViewportState } from '../document/types';
import type {
  DetectedExpression,
  ImplicitResult,
  Point,
  Rect,
  SampleOptions,
  SampledPlot,
  Segment,
} from './types';

export function evaluateCompiled(
  compiled: CompiledExpression,
  env: Record<string, number>,
): number {
  return compiled.evaluate(compiled.variables.map((name) => env[name] ?? Number.NaN));
}

function domainAllows(
  domain: CompiledExpression | undefined,
  env: Record<string, number>,
): boolean {
  if (!domain) return true;
  return evaluateCompiled(domain, env) !== 0;
}

function createBuffer() {
  const segments: Segment[] = [];
  let current: Point[] = [];

  return {
    add(x: number, y: number) {
      current.push({ x, y });
    },
    cut() {
      if (current.length > 1) segments.push({ points: current });
      current = [];
    },
    finish(): Segment[] {
      this.cut();
      return segments;
    },
    get currentLength() {
      return current.length;
    },
    get last() {
      return current[current.length - 1];
    },
  };
}

function sampleExplicit(
  detected: DetectedExpression,
  viewport: ViewportState,
  options: SampleOptions,
): SampledPlot {
  if (!detected.compiled) return { curves: { segments: [] }, points: [] };
  const params = options.params ?? {};
  const width = options.width ?? 900;
  const count = Math.max(600, Math.min(2400, Math.round(width * 1.6)));
  const buffer = createBuffer();
  const height = viewport.yMax - viewport.yMin;
  let previousY: number | null = null;

  for (let index = 0; index < count; index += 1) {
    const x = viewport.xMin + ((viewport.xMax - viewport.xMin) * index) / (count - 1);
    const env = { ...params, x };
    const y = evaluateCompiled(detected.compiled, env);
    if (!Number.isFinite(y) || !domainAllows(detected.domain, env) || Math.abs(y) > 1e7) {
      buffer.cut();
      previousY = null;
      continue;
    }
    if (previousY !== null) {
      const jumpedAcross = (previousY < viewport.yMin && y > viewport.yMax) || (previousY > viewport.yMax && y < viewport.yMin);
      const hugeJump = Math.abs(y - previousY) > height * 30;
      if (jumpedAcross || hugeJump) {
        buffer.cut();
      }
    }
    buffer.add(x, y);
    previousY = y;
  }

  return { curves: { segments: buffer.finish() }, points: [] };
}

function sampleVertical(
  detected: DetectedExpression,
  viewport: ViewportState,
  options: SampleOptions,
): SampledPlot {
  if (!detected.compiled) return { curves: { segments: [] }, points: [] };
  const params = options.params ?? {};
  const height = options.height ?? 600;
  const count = Math.max(600, Math.min(2400, Math.round(height * 1.6)));
  const buffer = createBuffer();
  const width = viewport.xMax - viewport.xMin;
  let previousX: number | null = null;

  for (let index = 0; index < count; index += 1) {
    const y = viewport.yMin + ((viewport.yMax - viewport.yMin) * index) / (count - 1);
    const env = { ...params, y };
    const x = evaluateCompiled(detected.compiled, env);
    if (!Number.isFinite(x) || !domainAllows(detected.domain, env) || Math.abs(x) > 1e7) {
      buffer.cut();
      previousX = null;
      continue;
    }
    if (previousX !== null && (Math.abs(x - previousX) > width * 30)) buffer.cut();
    buffer.add(x, y);
    previousX = x;
  }

  return { curves: { segments: buffer.finish() }, points: [] };
}

function samplePolar(
  detected: DetectedExpression,
  _viewport: ViewportState,
  options: SampleOptions,
): SampledPlot {
  if (!detected.compiled) return { curves: { segments: [] }, points: [] };
  const params = options.params ?? {};
  const degree = options.angleMode === 'deg';
  const maxTheta = degree ? 360 : Math.PI * 2;
  const count = 1440;
  const buffer = createBuffer();

  for (let index = 0; index <= count; index += 1) {
    const theta = (maxTheta * index) / count;
    const env = { ...params, theta };
    const radius = evaluateCompiled(detected.compiled, env);
    if (!Number.isFinite(radius) || !domainAllows(detected.domain, env) || Math.abs(radius) > 1e7) {
      buffer.cut();
      continue;
    }
    const radians = degree ? (theta * Math.PI) / 180 : theta;
    buffer.add(radius * Math.cos(radians), radius * Math.sin(radians));
  }

  return { curves: { segments: buffer.finish() }, points: [] };
}

function sampleParametric(
  detected: DetectedExpression,
  _viewport: ViewportState,
  options: SampleOptions,
): SampledPlot {
  const parametric = detected.parametric;
  if (!parametric) return { curves: { segments: [] }, points: [] };
  const params = options.params ?? {};
  const count = 1600;
  const buffer = createBuffer();

  for (let index = 0; index <= count; index += 1) {
    const t = parametric.tMin + ((parametric.tMax - parametric.tMin) * index) / count;
    const env = { ...params, t };
    if (!domainAllows(detected.domain, env)) {
      buffer.cut();
      continue;
    }
    const x = evaluateCompiled(parametric.x, env);
    const y = evaluateCompiled(parametric.y, env);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e7 || Math.abs(y) > 1e7) {
      buffer.cut();
      continue;
    }
    buffer.add(x, y);
  }

  return { curves: { segments: buffer.finish() }, points: [] };
}

function samplePoint(
  detected: DetectedExpression,
  options: SampleOptions,
): SampledPlot {
  if (!detected.point) return { curves: { segments: [] }, points: [] };
  const params = options.params ?? {};
  const x = evaluateCompiled(detected.point.x, params);
  const y = evaluateCompiled(detected.point.y, params);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { curves: { segments: [] }, points: [] };
  const env = { ...params, x, y };
  if (!domainAllows(detected.domain, env)) return { curves: { segments: [] }, points: [] };
  return { curves: { segments: [] }, points: [{ x, y }] };
}

export function sampleExpression(
  detected: DetectedExpression,
  viewport: ViewportState,
  options: SampleOptions = {},
): SampledPlot {
  switch (detected.kind) {
    case 'explicit':
      return sampleExplicit(detected, viewport, options);
    case 'vertical':
      return sampleVertical(detected, viewport, options);
    case 'polar':
      return samplePolar(detected, viewport, options);
    case 'parametric':
      return sampleParametric(detected, viewport, options);
    case 'point':
      return samplePoint(detected, options);
    case 'value': {
      if (!detected.compiled) return { curves: { segments: [] }, points: [], value: Number.NaN };
      const value = evaluateCompiled(detected.compiled, options.params ?? {});
      return { curves: { segments: [] }, points: [], value };
    }
    default:
      return { curves: { segments: [] }, points: [] };
  }
}

function interpolateEdge(
  x1: number,
  y1: number,
  v1: number,
  x2: number,
  y2: number,
  v2: number,
): Point {
  const denominator = v1 - v2;
  const t = Math.abs(denominator) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, v1 / denominator));
  return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
}

function compareWithZero(value: number, comparison: DetectedExpression['comparison']): boolean {
  switch (comparison) {
    case '<':
      return value < 0;
    case '<=':
      return value <= 0;
    case '>':
      return value > 0;
    case '>=':
      return value >= 0;
    case '!=':
      return Math.abs(value) > 1e-9;
    default:
      return false;
  }
}

export function sampleImplicit(
  detected: DetectedExpression,
  viewport: ViewportState,
  options: SampleOptions = {},
): ImplicitResult {
  if (!detected.compiled) return { segments: [], cells: [] };
  const params = options.params ?? {};
  const width = options.width ?? 900;
  const height = options.height ?? 600;
  const step = Math.max(4, options.implicitStep ?? 6);
  const cols = Math.max(40, Math.min(260, Math.ceil(width / step)));
  const rows = Math.max(30, Math.min(200, Math.ceil(height / step)));
  const dx = (viewport.xMax - viewport.xMin) / cols;
  const dy = (viewport.yMax - viewport.yMin) / rows;
  const values: number[] = new Array((cols + 1) * (rows + 1)).fill(Number.NaN);

  for (let row = 0; row <= rows; row += 1) {
    const y = viewport.yMin + row * dy;
    for (let col = 0; col <= cols; col += 1) {
      const x = viewport.xMin + col * dx;
      const env = { ...params, x, y };
      if (!domainAllows(detected.domain, env)) {
        values[row * (cols + 1) + col] = Number.NaN;
        continue;
      }
      const value = evaluateCompiled(detected.compiled, env);
      values[row * (cols + 1) + col] = Number.isFinite(value) && Math.abs(value) < 1e9 ? value : Number.NaN;
    }
  }

  const segments: Segment[] = [];
  const cells: Rect[] = [];
  const comparison = detected.comparison ?? '=';
  const fill = comparison !== '=';

  for (let row = 0; row < rows; row += 1) {
    const y0 = viewport.yMin + row * dy;
    const y1 = y0 + dy;
    for (let col = 0; col < cols; col += 1) {
      const x0 = viewport.xMin + col * dx;
      const x1 = x0 + dx;
      const i00 = row * (cols + 1) + col;
      const v00 = values[i00] ?? Number.NaN;
      const v10 = values[i00 + 1] ?? Number.NaN;
      const v11 = values[i00 + cols + 2] ?? Number.NaN;
      const v01 = values[i00 + cols + 1] ?? Number.NaN;
      if (![v00, v10, v11, v01].every(Number.isFinite)) continue;

      if (fill) {
        const center = (v00 + v10 + v11 + v01) / 4;
        if (compareWithZero(center, comparison)) {
          cells.push({ xMin: x0, xMax: x1, yMin: y0, yMax: y1 });
        }
      }

      const crossings: Array<{ edge: number; point: Point }> = [];
      if (v00 < 0 !== v10 < 0) {
        crossings.push({ edge: 0, point: interpolateEdge(x0, y0, v00, x1, y0, v10) });
      }
      if (v10 < 0 !== v11 < 0) {
        crossings.push({ edge: 1, point: interpolateEdge(x1, y0, v10, x1, y1, v11) });
      }
      if (v11 < 0 !== v01 < 0) {
        crossings.push({ edge: 2, point: interpolateEdge(x1, y1, v11, x0, y1, v01) });
      }
      if (v01 < 0 !== v00 < 0) {
        crossings.push({ edge: 3, point: interpolateEdge(x0, y1, v01, x0, y0, v00) });
      }

      if (crossings.length === 2) {
        segments.push({ points: [crossings[0]!.point, crossings[1]!.point] });
      } else if (crossings.length === 4) {
        const center = (v00 + v10 + v11 + v01) / 4;
        if (center >= 0) {
          segments.push({ points: [crossings[0]!.point, crossings[1]!.point] });
          segments.push({ points: [crossings[2]!.point, crossings[3]!.point] });
        } else {
          segments.push({ points: [crossings[0]!.point, crossings[3]!.point] });
          segments.push({ points: [crossings[1]!.point, crossings[2]!.point] });
        }
      }
    }
  }

  return { segments, cells };
}
