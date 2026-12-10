import { describe, expect, it } from 'vitest';
import { clipLine } from './geometryScene';
import { createTransform } from './viewport';

const transform = createTransform({ xMin: -10, xMax: 10, yMin: -5, yMax: 5 }, 800, 400);

describe('geometry line clipping', () => {
  it('clips an infinite diagonal line through the viewport', () => {
    const points = clipLine(transform, { x: -3.2, y: 2.6 }, { x: 6.4, y: -4.2 });
    expect(points).toHaveLength(2);
    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(-1);
      expect(point.x).toBeLessThanOrEqual(801);
      expect(point.y).toBeGreaterThanOrEqual(-1);
      expect(point.y).toBeLessThanOrEqual(401);
    }
  });

  it('clips horizontal and vertical lines', () => {
    expect(clipLine(transform, { x: 0, y: 0 }, { x: 1, y: 0 })).toHaveLength(2);
    expect(clipLine(transform, { x: 0, y: 0 }, { x: 0, y: 1 })).toHaveLength(2);
  });

  it('returns no points for a parallel line outside the viewport', () => {
    expect(clipLine(transform, { x: 20, y: 20 }, { x: 1, y: 0 })).toEqual([]);
  });
});
