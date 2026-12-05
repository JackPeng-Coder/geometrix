import { describe, expect, it } from 'vitest';
import { regress } from './regression';

const linear = [
  { x: 0, y: 1 },
  { x: 1, y: 3 },
  { x: 2, y: 5 },
  { x: 3, y: 7 },
];

describe('regression', () => {
  it('fits a perfect line', () => {
    const result = regress(linear, 'linear');
    expect(result.ok).toBe(true);
    expect(result.r2).toBeCloseTo(1);
    expect(result.coefficients[0]).toBeCloseTo(1);
    expect(result.coefficients[1]).toBeCloseTo(2);
    expect(result.expression).toMatch(/2/);
    expect(result.predict(4)).toBeCloseTo(9);
  });

  it('fits a quadratic', () => {
    const points = [-2, -1, 0, 1, 2].map((x) => ({ x, y: x * x + 2 * x + 1 }));
    const result = regress(points, 'quadratic');
    expect(result.ok).toBe(true);
    expect(result.r2).toBeCloseTo(1);
    expect(result.predict(3)).toBeCloseTo(16);
  });

  it('fits exponential data', () => {
    const points = [0, 1, 2, 3].map((x) => ({ x, y: 2 * Math.exp(0.5 * x) }));
    const result = regress(points, 'exponential');
    expect(result.ok).toBe(true);
    expect(result.r2).toBeCloseTo(1);
    expect(result.predict(2)).toBeCloseTo(2 * Math.exp(1), 2);
  });

  it('fits sinusoidal data with the right period', () => {
    const points = Array.from({ length: 40 }, (_, i) => {
      const x = (i / 39) * Math.PI * 4;
      return { x, y: 3 * Math.sin(1.5 * x + 0.4) + 1 };
    });
    const result = regress(points, 'sinusoidal');
    expect(result.ok).toBe(true);
    expect(result.r2).toBeGreaterThan(0.98);
    expect(result.predict(1)).toBeCloseTo(3 * Math.sin(1.5 * 1 + 0.4) + 1, 1);
  });

  it('reports insufficient or invalid data', () => {
    expect(regress([{ x: 1, y: 1 }], 'linear').ok).toBe(false);
    expect(regress([{ x: 0, y: 0 }, { x: 1, y: -1 }], 'exponential').ok).toBe(false);
  });
});
