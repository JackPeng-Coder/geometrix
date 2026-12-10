import { describe, expect, it } from 'vitest';
import {
  applyThreeTransform,
  defaultThreeTransform,
  normalizeThreeObject,
  normalizeThreeTransform,
  triangleIndices,
} from './objects';

describe('three geometry objects', () => {
  it('applies scale, rotation, and translation in a stable order', () => {
    const result = applyThreeTransform([1, 2, 3], {
      translate: [1, 1, 1],
      rotate: [0, 0, 90],
      scale: 2,
    });
    expect(result[0]).toBeCloseTo(-3);
    expect(result[1]).toBeCloseTo(3);
    expect(result[2]).toBeCloseTo(7);
  });

  it('uses an identity transform by default', () => {
    expect(applyThreeTransform([1, -2, 3], defaultThreeTransform())).toEqual([1, -2, 3]);
  });

  it('fans polygon indices from the first vertex', () => {
    expect(triangleIndices(4)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(triangleIndices(2)).toEqual([]);
  });

  it('normalizes valid objects and rejects too few points', () => {
    expect(
      normalizeThreeObject(
        {
          id: 'p1',
          type: 'point',
          name: 'P',
          color: '#2D5DA8',
          hidden: false,
          points: [[1, 2, 3]],
        },
        0,
      ),
    ).toMatchObject({ id: 'p1', type: 'point', points: [[1, 2, 3]] });
    expect(normalizeThreeObject({ type: 'segment', points: [[0, 0, 0]] }, 0)).toBeNull();
    expect(normalizeThreeObject({ type: 'unknown', points: [[0, 0, 0]] }, 0)).toBeNull();
  });

  it('normalizes transforms and clamps scale', () => {
    expect(normalizeThreeTransform({ translate: [1, 2, 3], rotate: [0, 45, 90], scale: 20 })).toEqual({
      translate: [1, 2, 3],
      rotate: [0, 45, 90],
      scale: 10,
    });
    expect(normalizeThreeTransform({ scale: 0 })).toEqual({
      translate: [0, 0, 0],
      rotate: [0, 0, 0],
      scale: 0.05,
    });
  });
});
