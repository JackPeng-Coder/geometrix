import { describe, expect, it } from 'vitest';
import { detectExpression } from './detect';
import { sampleExpression, sampleImplicit } from './sample';
import type { ViewportState } from '../document/types';

const viewport: ViewportState = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
const options = { width: 800, height: 500, params: {} };

describe('explicit sampling', () => {
  it('samples sin(x) into finite points', () => {
    const detected = detectExpression('y = sin(x)');
    const sampled = sampleExpression(detected, viewport, options);
    expect(sampled.curves.segments.length).toBeGreaterThan(0);
    const points = sampled.curves.segments.flatMap((s) => s.points);
    expect(points.length).toBeGreaterThan(500);
    expect(points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    expect(Math.max(...points.map((p) => p.y))).toBeLessThanOrEqual(1.01);
  });

  it('breaks at the asymptote of 1/x', () => {
    const detected = detectExpression('y = 1/x');
    const sampled = sampleExpression(detected, viewport, options);
    expect(sampled.curves.segments.length).toBeGreaterThanOrEqual(2);
    for (const segment of sampled.curves.segments) {
      const hasNegative = segment.points.some((p) => p.x < 0);
      const hasPositive = segment.points.some((p) => p.x > 0);
      expect(hasNegative && hasPositive).toBe(false);
    }
  });

  it('applies domain restrictions', () => {
    const detected = detectExpression('sqrt(x) {x >= 0}');
    const sampled = sampleExpression(detected, viewport, options);
    const points = sampled.curves.segments.flatMap((s) => s.points);
    expect(points.length).toBeGreaterThan(0);
    expect(points.every((p) => p.x >= -0.01)).toBe(true);
  });

  it('samples polar and parametric curves', () => {
    const polar = sampleExpression(detectExpression('r = 2 + cos(theta)'), viewport, options);
    expect(polar.curves.segments.flatMap((s) => s.points).length).toBeGreaterThan(300);

    const parametric = sampleExpression(detectExpression('(cos(t), sin(t))'), viewport, options);
    const points = parametric.curves.segments.flatMap((s) => s.points);
    expect(points.length).toBeGreaterThan(300);
    expect(Math.max(...points.map((p) => Math.hypot(p.x, p.y)))).toBeCloseTo(1, 1);
  });

  it('resolves points and values', () => {
    const point = sampleExpression(detectExpression('(1, 2)'), viewport, options);
    expect(point.points).toEqual([{ x: 1, y: 2 }]);

    const value = sampleExpression(detectExpression('2 + 2'), viewport, options);
    expect(value.value).toBe(4);
  });
});

describe('implicit sampling', () => {
  it('traces a circle near radius 3', () => {
    const detected = detectExpression('x^2 + y^2 = 9');
    const result = sampleImplicit(detected, viewport, options);
    const points = result.segments.flatMap((s) => s.points);
    expect(points.length).toBeGreaterThan(100);
    const radii = points.map((p) => Math.hypot(p.x, p.y));
    const average = radii.reduce((a, b) => a + b, 0) / radii.length;
    expect(average).toBeCloseTo(3, 0);
    expect(Math.max(...radii)).toBeLessThan(3.3);
  });

  it('fills the correct side of an inequality', () => {
    const detected = detectExpression('y < x^2');
    const result = sampleImplicit(detected, viewport, options);
    const contains = (x: number, y: number) =>
      result.cells.some((cell) => x >= cell.xMin && x <= cell.xMax && y >= cell.yMin && y <= cell.yMax);
    expect(contains(0, -2)).toBe(true);
    expect(contains(0, 3)).toBe(false);
    expect(result.segments.length).toBeGreaterThan(0);
  });
});
