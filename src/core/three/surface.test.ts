import { describe, expect, it } from 'vitest';
import { compile } from '../math';
import { buildCurve, buildParametricSurface, buildSurface, colorForHeight } from './surface';

describe('3D surface mesh', () => {
  it('builds a complete grid for a finite surface', () => {
    const compiled = compile('x^2 + y^2', ['x', 'y']);
    const mesh = buildSurface(compiled, { xMin: -1, xMax: 1, yMin: -1, yMax: 1 }, 8, {});
    expect(mesh.positions).toHaveLength(9 * 9 * 3);
    expect(mesh.indices).toHaveLength(8 * 8 * 2 * 3);
    expect(mesh.zMin).toBeCloseTo(0);
    expect(mesh.zMax).toBeCloseTo(2);
    expect(mesh.validCells).toBe(64);
  });

  it('skips cells with non-finite values', () => {
    const compiled = compile('1/(x*y)', ['x', 'y']);
    const mesh = buildSurface(compiled, { xMin: -1, xMax: 1, yMin: -1, yMax: 1 }, 8, {});
    expect(mesh.validCells).toBeGreaterThan(0);
    expect(mesh.validCells).toBeLessThan(64);
    expect(mesh.indices.length).toBeLessThan(8 * 8 * 2 * 3);
  });

  it('builds parametric space curves', () => {
    const x = compile('cos(t)', ['t']);
    const y = compile('sin(t)', ['t']);
    const z = compile('t', ['t']);
    const curve = buildCurve(x, y, z, 0, Math.PI * 2, 64);
    expect(curve.positions).toHaveLength(65 * 3);
    expect(curve.positions[0]).toBeCloseTo(1);
    expect(curve.positions[1]).toBeCloseTo(0);
    expect(curve.positions[2]).toBeCloseTo(0);
  });

  it('builds parametric surface grids from u and v', () => {
    const x = compile('u', ['u', 'v']);
    const y = compile('v', ['u', 'v']);
    const z = compile('u + v', ['u', 'v']);
    const mesh = buildParametricSurface(x, y, z, [0, 1], [0, 2], 8);
    expect(mesh.positions).toHaveLength(9 * 9 * 3);
    expect(mesh.indices).toHaveLength(8 * 8 * 2 * 3);
    expect(mesh.zMin).toBeCloseTo(0);
    expect(mesh.zMax).toBeCloseTo(3);
    expect(mesh.validCells).toBe(64);
    expect(mesh.positions[0]).toBeCloseTo(0);
    expect(mesh.positions[1]).toBeCloseTo(0);
    expect(mesh.positions[2]).toBeCloseTo(0);
  });

  it('skips parametric cells with non-finite samples', () => {
    const x = compile('u', ['u', 'v']);
    const y = compile('v', ['u', 'v']);
    const z = compile('1 / u', ['u', 'v']);
    const mesh = buildParametricSurface(x, y, z, [-1, 1], [-1, 1], 8);
    expect(mesh.validCells).toBeGreaterThan(0);
    expect(mesh.validCells).toBeLessThan(64);
  });

  it('maps heights to a stable color ramp', () => {
    const low = colorForHeight(0, 0, 1);
    const high = colorForHeight(1, 0, 1);
    expect(low).not.toEqual(high);
    expect(low).toHaveLength(3);
    expect(high).toHaveLength(3);
  });
});
