import { describe, expect, it } from 'vitest';
import { compile } from '../math';
import { buildImplicitSurface } from './implicit';

const domain = { xMin: -1.5, xMax: 1.5, yMin: -1.5, yMax: 1.5, zMin: -1.5, zMax: 1.5 };

describe('implicit surface mesh', () => {
  it('extracts a sphere from F(x,y,z) = 0', () => {
    const compiled = compile('x^2 + y^2 + z^2 - 1', ['x', 'y', 'z']);
    const mesh = buildImplicitSurface(compiled, domain, 20);
    expect(mesh.triangles).toBeGreaterThan(150);
    expect(mesh.positions.length).toBeGreaterThan(400);
    expect(mesh.indices.length).toBe(mesh.triangles * 3);
    for (let index = 0; index < mesh.positions.length; index += 3) {
      const x = mesh.positions[index]!;
      const y = mesh.positions[index + 1]!;
      const z = mesh.positions[index + 2]!;
      expect(Math.abs(Math.hypot(x, y, z) - 1)).toBeLessThan(0.12);
    }
  });

  it('extracts a plane', () => {
    const compiled = compile('z', ['x', 'y', 'z']);
    const mesh = buildImplicitSurface(compiled, domain, 8);
    expect(mesh.triangles).toBeGreaterThan(0);
    for (let index = 1; index < mesh.positions.length; index += 3) {
      expect(mesh.positions[index]).toBeCloseTo(0, 4);
    }
  });

  it('returns an empty mesh without a sign change', () => {
    const compiled = compile('x^2 + y^2 + z^2 + 1', ['x', 'y', 'z']);
    const mesh = buildImplicitSurface(compiled, domain, 8);
    expect(mesh.triangles).toBe(0);
    expect(mesh.positions).toHaveLength(0);
  });

  it('skips cells with non-finite samples', () => {
    const compiled = compile('1 / (x^2 + y^2 + z^2) - 1', ['x', 'y', 'z']);
    const mesh = buildImplicitSurface(compiled, domain, 8);
    expect(mesh.triangles).toBeGreaterThan(0);
    expect(mesh.indices.length % 3).toBe(0);
  });
});
