import type { CompiledExpression } from '../math/ast';
import { evaluateCompiled } from '../graph/sample';

export interface Domain2D {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface SurfaceMesh {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  zMin: number;
  zMax: number;
  validCells: number;
  resolution: number;
}

const RAMP: Array<[number, number, number]> = [
  [0.07, 0.16, 0.36],
  [0.08, 0.4, 0.45],
  [0.4, 0.47, 0.18],
  [0.75, 0.45, 0.11],
  [0.74, 0.2, 0.1],
];

export function colorForHeight(value: number, min: number, max: number): [number, number, number] {
  if (!Number.isFinite(value)) return RAMP[0]!;
  const denominator = max - min;
  const t = denominator < 1e-12 ? 0.5 : Math.max(0, Math.min(1, (value - min) / denominator));
  const scaled = t * (RAMP.length - 1);
  const index = Math.min(RAMP.length - 2, Math.floor(scaled));
  const fraction = scaled - index;
  const a = RAMP[index]!;
  const b = RAMP[index + 1]!;
  return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction, a[2] + (b[2] - a[2]) * fraction];
}

export function buildSurface(
  compiled: CompiledExpression,
  domain: Domain2D,
  resolution: number,
  params: Record<string, number> = {},
): SurfaceMesh {
  const size = Math.max(4, Math.min(200, Math.round(resolution)));
  const count = size + 1;
  const positions = new Float32Array(count * count * 3);
  const colors = new Float32Array(count * count * 3);
  const zValues = new Float64Array(count * count);
  let zMin = Number.POSITIVE_INFINITY;
  let zMax = Number.NEGATIVE_INFINITY;

  for (let row = 0; row < count; row += 1) {
    const y = domain.yMin + ((domain.yMax - domain.yMin) * row) / size;
    for (let column = 0; column < count; column += 1) {
      const x = domain.xMin + ((domain.xMax - domain.xMin) * column) / size;
      const z = evaluateCompiled(compiled, { ...params, x, y });
      const index = row * count + column;
      zValues[index] = Number.isFinite(z) && Math.abs(z) < 1e7 ? z : Number.NaN;
      if (Number.isFinite(zValues[index]!)) {
        zMin = Math.min(zMin, zValues[index]!);
        zMax = Math.max(zMax, zValues[index]!);
      }
    }
  }

  if (!Number.isFinite(zMin) || !Number.isFinite(zMax)) {
    zMin = 0;
    zMax = 1;
  }
  if (Math.abs(zMax - zMin) < 1e-9) zMax = zMin + 1;

  for (let row = 0; row < count; row += 1) {
    const y = domain.yMin + ((domain.yMax - domain.yMin) * row) / size;
    for (let column = 0; column < count; column += 1) {
      const x = domain.xMin + ((domain.xMax - domain.xMin) * column) / size;
      const index = row * count + column;
      const z = Number.isFinite(zValues[index]!) ? zValues[index]! : 0;
      positions[index * 3] = x;
      positions[index * 3 + 1] = z;
      positions[index * 3 + 2] = y;
      const [r, g, b] = colorForHeight(z, zMin, zMax);
      colors[index * 3] = r;
      colors[index * 3 + 1] = g;
      colors[index * 3 + 2] = b;
    }
  }

  const indices: number[] = [];
  let validCells = 0;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const i00 = row * count + column;
      const i10 = i00 + 1;
      const i01 = i00 + count;
      const i11 = i01 + 1;
      const values = [zValues[i00], zValues[i10], zValues[i01], zValues[i11]];
      if (!values.every((value) => Number.isFinite(value))) continue;
      validCells += 1;
      indices.push(i00, i01, i10, i10, i01, i11);
    }
  }

  return {
    positions,
    colors,
    indices: new Uint32Array(indices),
    zMin,
    zMax,
    validCells,
    resolution: size,
  };
}

export function buildParametricSurface(
  xExpression: CompiledExpression,
  yExpression: CompiledExpression,
  zExpression: CompiledExpression,
  uRange: [number, number],
  vRange: [number, number],
  resolution: number,
  params: Record<string, number> = {},
): SurfaceMesh {
  const size = Math.max(4, Math.min(160, Math.round(resolution)));
  const count = size + 1;
  const positions = new Float32Array(count * count * 3);
  const colors = new Float32Array(count * count * 3);
  const heights = new Float64Array(count * count);
  let zMin = Number.POSITIVE_INFINITY;
  let zMax = Number.NEGATIVE_INFINITY;

  for (let row = 0; row < count; row += 1) {
    const v = vRange[0] + ((vRange[1] - vRange[0]) * row) / size;
    for (let column = 0; column < count; column += 1) {
      const u = uRange[0] + ((uRange[1] - uRange[0]) * column) / size;
      const x = evaluateCompiled(xExpression, { ...params, u, v });
      const y = evaluateCompiled(yExpression, { ...params, u, v });
      const z = evaluateCompiled(zExpression, { ...params, u, v });
      const index = row * count + column;
      const valid =
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        Number.isFinite(z) &&
        Math.abs(x) < 1e7 &&
        Math.abs(y) < 1e7 &&
        Math.abs(z) < 1e7;
      heights[index] = valid ? z : Number.NaN;
      positions[index * 3] = valid ? x : 0;
      positions[index * 3 + 1] = valid ? z : 0;
      positions[index * 3 + 2] = valid ? y : 0;
      if (valid) {
        zMin = Math.min(zMin, z);
        zMax = Math.max(zMax, z);
      }
    }
  }

  if (!Number.isFinite(zMin) || !Number.isFinite(zMax)) {
    zMin = 0;
    zMax = 1;
  }
  if (Math.abs(zMax - zMin) < 1e-9) zMax = zMin + 1;
  for (let index = 0; index < heights.length; index += 1) {
    if (Number.isFinite(heights[index]!)) {
      const [r, g, b] = colorForHeight(heights[index]!, zMin, zMax);
      colors[index * 3] = r;
      colors[index * 3 + 1] = g;
      colors[index * 3 + 2] = b;
    }
  }

  const indices: number[] = [];
  let validCells = 0;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const i00 = row * count + column;
      const i10 = i00 + 1;
      const i01 = i00 + count;
      const i11 = i01 + 1;
      const values = [heights[i00], heights[i10], heights[i01], heights[i11]];
      if (!values.every((value) => Number.isFinite(value))) continue;
      validCells += 1;
      indices.push(i00, i01, i10, i10, i01, i11);
    }
  }

  return {
    positions,
    colors,
    indices: new Uint32Array(indices),
    zMin,
    zMax,
    validCells,
    resolution: size,
  };
}

export function buildCurve(
  xExpression: CompiledExpression,
  yExpression: CompiledExpression,
  zExpression: CompiledExpression,
  tMin: number,
  tMax: number,
  samples = 200,
  params: Record<string, number> = {},
): { positions: Float32Array } {
  const count = Math.max(8, Math.min(2000, samples));
  const positions = new Float32Array((count + 1) * 3);
  for (let index = 0; index <= count; index += 1) {
    const t = tMin + ((tMax - tMin) * index) / count;
    const x = evaluateCompiled(xExpression, { ...params, t });
    const y = evaluateCompiled(yExpression, { ...params, t });
    const z = evaluateCompiled(zExpression, { ...params, t });
    positions[index * 3] = Number.isFinite(x) ? x : 0;
    positions[index * 3 + 1] = Number.isFinite(z) ? z : 0;
    positions[index * 3 + 2] = Number.isFinite(y) ? y : 0;
  }
  return { positions };
}
