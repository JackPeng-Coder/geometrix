import { describe, expect, it } from 'vitest';
import { detectExpression } from './detect';
import { analyzeExpression, findIntersections } from './analysis';
import type { ViewportState } from '../document/types';

const viewport: ViewportState = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };

describe('graph analysis', () => {
  it('finds roots and the minimum of a parabola', () => {
    const detected = detectExpression('y = x^2 - 4');
    const result = analyzeExpression(detected, viewport, {});
    const roots = result.roots.map((r) => r.x).sort((a, b) => a - b);
    expect(roots).toHaveLength(2);
    expect(roots[0]).toBeCloseTo(-2, 3);
    expect(roots[1]).toBeCloseTo(2, 3);
    expect(result.extrema).toHaveLength(1);
    expect(result.extrema[0]?.x).toBeCloseTo(0, 3);
    expect(result.extrema[0]?.y).toBeCloseTo(-4, 3);
  });

  it('finds several roots of sine', () => {
    const detected = detectExpression('y = sin(x)');
    const result = analyzeExpression(detected, viewport, {});
    expect(result.roots.length).toBeGreaterThanOrEqual(6);
    const nearPi = result.roots.filter((r) => Math.abs(r.x) < 0.01 || Math.abs(Math.abs(r.x) - Math.PI) < 0.01);
    expect(nearPi.length).toBeGreaterThanOrEqual(3);
  });

  it('finds intersections between functions', () => {
    const a = detectExpression('y = x^2');
    const b = detectExpression('y = 2x + 3');
    const intersections = findIntersections(a, b, viewport, {}, { samples: 1200 });
    const xs = intersections.map((p) => p.x).sort((m, n) => m - n);
    expect(xs).toHaveLength(2);
    expect(xs[0]).toBeCloseTo(-1, 2);
    expect(xs[1]).toBeCloseTo(3, 2);
  });
});
