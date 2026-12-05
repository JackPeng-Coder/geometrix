import { describe, expect, it } from 'vitest';
import type { GeometryObject } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import {
  describeObject,
  findShapeIntersections,
  hitTest,
  nextName,
  recompute,
} from './index';

function object(
  id: string,
  type: GeometryObject['type'],
  name: string,
  parents: string[],
  attrs: GeometryObject['attrs'] = {},
): GeometryObject {
  return {
    ...createGeometryObject(type, name, parents, attrs),
    id,
  };
}

function base() {
  const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
  const b = object('b', 'point', 'B', [], { x: 4, y: 2 });
  const c = object('c', 'point', 'C', [], { x: 4, y: 0 });
  return { a, b, c };
}

describe('geometry dependency engine', () => {
  it('computes midpoints', () => {
    const { a, b } = base();
    const m = object('m', 'midpoint', 'M', ['a', 'b']);
    const result = recompute([a, b, m]);
    expect(result.m?.point).toEqual({ x: 2, y: 1 });
  });

  it('computes segment lengths and circle radii', () => {
    const { a, c } = base();
    const segment = object('s', 'segment', 'AC', ['a', 'c']);
    const through = object('d', 'point', 'D', [], { x: 3, y: 4 });
    const circle = object('k', 'circle', 'c', ['a', 'd']);
    const result = recompute([a, c, segment, through, circle]);
    expect(result.s?.measurement?.value).toBeCloseTo(4);
    expect(result.k?.circle?.radius).toBeCloseTo(5);
  });

  it('computes polygon area and perimeter', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const c = object('c', 'point', 'C', [], { x: 0, y: 3 });
    const polygon = object('p', 'polygon', 'ABC', ['a', 'b', 'c']);
    const result = recompute([a, b, c, polygon]);
    expect(result.p?.measurement?.value).toBeCloseTo(6);
    expect(result.p?.points).toHaveLength(3);
  });

  it('builds perpendicular and parallel lines', () => {
    const p1 = object('p1', 'point', 'A', [], { x: 0, y: 0 });
    const p2 = object('p2', 'point', 'B', [], { x: 2, y: 0 });
    const line = object('l', 'line', 'f', ['p1', 'p2']);
    const point = object('p3', 'point', 'C', [], { x: 1, y: 2 });
    const perpendicular = object('perp', 'perpendicular', 'g', ['l', 'p3']);
    const parallel = object('par', 'parallel', 'h', ['l', 'p3']);
    const result = recompute([p1, p2, line, point, perpendicular, parallel]);
    const perpDirection = result.perp?.line?.direction;
    const baseDirection = result.l?.line?.direction;
    expect(perpDirection && baseDirection ? perpDirection.x * baseDirection.x + perpDirection.y * baseDirection.y : 1).toBeCloseTo(0);
    expect(result.par?.line?.direction.x).toBeCloseTo(2);
    expect(result.par?.line?.direction.y).toBeCloseTo(0);
  });

  it('intersects lines and circles', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 2, y: 2 });
    const c = object('c', 'point', 'C', [], { x: 0, y: 2 });
    const d = object('d', 'point', 'D', [], { x: 2, y: 0 });
    const line1 = object('l1', 'line', 'f', ['a', 'b']);
    const line2 = object('l2', 'line', 'g', ['c', 'd']);
    const intersection = object('i', 'intersection', 'I', ['l1', 'l2'], { index: 0 });
    const circle = object('k', 'circle', 'c', ['a', 'b']);
    const line3 = object('l3', 'line', 'h', ['c', 'd']);
    const circleIntersections = findShapeIntersections(
      recompute([a, b, c, d, circle]).k!,
      recompute([a, b, c, d, line3]).l3!,
    );
    const result = recompute([a, b, c, d, line1, line2, intersection]);
    expect(result.i?.point).toEqual({ x: 1, y: 1 });
    expect(circleIntersections).toHaveLength(2);
  });

  it('updates descendants when a free point moves', () => {
    const { a, b } = base();
    const m = object('m', 'midpoint', 'M', ['a', 'b']);
    const before = recompute([a, b, m]).m?.point;
    const moved = { ...a, attrs: { x: 2, y: 2 } };
    const after = recompute([moved, b, m]).m?.point;
    expect(before).toEqual({ x: 2, y: 1 });
    expect(after).toEqual({ x: 3, y: 2 });
  });

  it('rejects cycles and reports invalid derived objects', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const m1 = object('m1', 'midpoint', 'M', ['a', 'm2']);
    const m2 = object('m2', 'midpoint', 'N', ['m1', 'a']);
    const result = recompute([a, m1, m2]);
    expect(result.m1?.valid).toBe(false);
    expect(result.m2?.valid).toBe(false);
  });

  it('measures angles and formats objects', () => {
    const o = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const a = object('a', 'point', 'A', [], { x: 1, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 0, y: 1 });
    const angle = object('ang', 'angle', 'α', ['a', 'o', 'b']);
    const result = recompute([o, a, b, angle], { angleMode: 'deg' });
    expect(result.ang?.measurement?.value).toBeCloseTo(90);
    expect(describeObject(result.ang!)).toMatch(/90/);
  });

  it('hit-tests points before curves', () => {
    const { a, b } = base();
    const s = object('s', 'segment', 'S', ['a', 'b']);
    const computed = recompute([{ ...a, attrs: { x: 1, y: 0 } }, b, s]);
    expect(hitTest([computed.a!.object, computed.s!.object], computed, { x: 1.02, y: 0.02 }, 0.1)).toBe('a');
  });

  it('generates the next point name', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    expect(nextName([a], 'point')).toBe('B');
  });
});
