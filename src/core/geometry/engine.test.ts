import { describe, expect, it } from 'vitest';
import type { GeometryObject } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import {
  describeObject,
  findShapeIntersections,
  hitTest,
  lineEquation,
  nextName,
  projectToObject,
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
    expect(
      perpDirection && baseDirection
        ? perpDirection.x * baseDirection.x + perpDirection.y * baseDirection.y
        : 1,
    ).toBeCloseTo(0);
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
    expect(
      hitTest([computed.a!.object, computed.s!.object], computed, { x: 1.02, y: 0.02 }, 0.1, {
        ignorePoints: true,
      }),
    ).toBe('s');
  });

  it('formats line equations without zero or unit coefficients', () => {
    expect(
      lineEquation({
        point: { x: 0, y: 2 },
        direction: { x: 1, y: 0 },
        minT: Number.NEGATIVE_INFINITY,
        maxT: Number.POSITIVE_INFINITY,
      }),
    ).toBe('y = 2');
    expect(
      lineEquation({
        point: { x: 0, y: 0 },
        direction: { x: 1, y: 1 },
        minT: Number.NEGATIVE_INFINITY,
        maxT: Number.POSITIVE_INFINITY,
      }),
    ).toBe('y = x');
  });

  it('builds arcs and sectors', () => {
    const o = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const a = object('a', 'point', 'A', [], { x: 1, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 0, y: 1 });
    const c = object('c', 'point', 'C', [], { x: -1, y: 0 });
    const arc = object('arc', 'arc', 'arc', ['a', 'b', 'c']);
    const sector = object('sector', 'sector', 'sector', ['o', 'a', 'b']);
    const result = recompute([o, a, b, c, arc, sector]);

    expect(result.arc?.arc?.center).toEqual({ x: 0, y: 0 });
    expect(result.arc?.arc?.radius).toBeCloseTo(1);
    expect(result.arc?.arc?.startAngle).toBeCloseTo(0);
    expect(result.arc?.arc?.endAngle).toBeCloseTo(Math.PI);
    expect(result.arc?.arc?.anticlockwise).toBe(true);
    expect(result.sector?.arc?.radius).toBeCloseTo(1);
    expect(result.sector?.arc?.anticlockwise).toBe(true);
    expect(describeObject(result.arc!)).toContain('arc length');
    expect(describeObject(result.sector!)).toContain('area');
    expect(hitTest([o, a, b, c, arc], result, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 0.1)).toBe('arc');
  });

  it('builds ellipses, parabolas, and hyperbolas', () => {
    const o = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const a = object('a', 'point', 'A', [], { x: 2, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 0, y: 1 });
    const focus = object('f', 'point', 'F', [], { x: 0, y: 1 });
    const ellipse = object('ellipse', 'ellipse', 'ellipse', ['o', 'a', 'b']);
    const hyperbola = object('hyperbola', 'hyperbola', 'hyperbola', ['o', 'a', 'b']);
    const parabola = object('parabola', 'parabola', 'parabola', ['o', 'f']);
    ellipse.style = { ...ellipse.style, fill: false };
    const result = recompute([o, a, b, focus, ellipse, hyperbola, parabola]);

    expect(result.ellipse?.conic).toMatchObject({ kind: 'ellipse', a: 2, b: 1 });
    expect(result.hyperbola?.conic).toMatchObject({ kind: 'hyperbola', a: 2, b: 1 });
    expect(result.parabola?.conic).toMatchObject({ kind: 'parabola', a: 1, b: 0 });
    expect(result.parabola?.conic?.angle).toBeCloseTo(Math.PI / 2);
    expect(describeObject(result.ellipse!)).toContain('a = 2');
    expect(describeObject(result.parabola!)).toContain('p = 1');
    expect(
      hitTest([o, a, b, focus, ellipse], result, { x: 1.98, y: 0.05 }, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('ellipse');
    expect(
      hitTest([o, a, b, focus, hyperbola], result, { x: 2.255, y: 0.521 }, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('hyperbola');
    expect(
      hitTest([o, a, b, focus, parabola], result, { x: -2.01, y: 1 }, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('parabola');
  });

  it('builds vectors and translates points through them', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 3, y: 4 });
    const c = object('c', 'point', 'C', [], { x: 1, y: 1 });
    const vector = object('v', 'vector', 'v', ['a', 'b']);
    const translation = object('t', 'translation', 'D', ['c', 'v']);
    const result = recompute([a, b, c, vector, translation]);

    expect(result.v?.vector?.delta).toEqual({ x: 3, y: 4 });
    expect(describeObject(result.v!)).toContain('|v| = 5');
    expect(result.t?.point).toEqual({ x: 4, y: 5 });
    expect(describeObject(result.t!)).toBe('(4, 5)');
    expect(hitTest([a, b, c, vector], result, { x: 1.5, y: 2 }, 0.08, { ignorePoints: true })).toBe('v');
    expect(hitTest([a, b, c, vector, translation], result, { x: 4, y: 5 }, 0.08)).toBe('t');
  });

  it('reflects and translates whole objects', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 1 });
    const b = object('b', 'point', 'B', [], { x: 2, y: 3 });
    const mirrorA = object('ma', 'point', 'M', [], { x: 0, y: 0 });
    const mirrorB = object('mb', 'point', 'N', [], { x: 1, y: 0 });
    const mirror = object('l', 'line', 'l', ['ma', 'mb']);
    const segment = object('s', 'segment', 's', ['a', 'b']);
    const reflection = object('r', 'reflection', 'r', ['s', 'l']);

    const center = object('c', 'point', 'C', [], { x: 0, y: 0 });
    const edge = object('e', 'point', 'E', [], { x: 2, y: 0 });
    const circle = object('circle', 'circle', 'c1', ['c', 'e']);
    const v1 = object('v1', 'point', 'V1', [], { x: 0, y: 0 });
    const v2 = object('v2', 'point', 'V2', [], { x: 3, y: 4 });
    const vector = object('v', 'vector', 'v', ['v1', 'v2']);
    const translation = object('t', 'translation', 't1', ['circle', 'v']);

    const result = recompute([
      a,
      b,
      mirrorA,
      mirrorB,
      mirror,
      segment,
      reflection,
      center,
      edge,
      circle,
      v1,
      v2,
      vector,
      translation,
    ]);

    expect(result.r?.shapeType).toBe('segment');
    expect(result.r?.points).toEqual([
      { x: 0, y: -1 },
      { x: 2, y: -3 },
    ]);
    expect(result.r?.measurement?.value).toBeCloseTo(Math.hypot(2, 2));
    expect(
      hitTest([a, b, mirrorA, mirrorB, mirror, segment, reflection], result, { x: 1, y: -2 }, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('r');

    expect(result.t?.shapeType).toBe('circle');
    expect(result.t?.circle?.center).toEqual({ x: 3, y: 4 });
    expect(result.t?.circle?.radius).toBeCloseTo(2);
  });

  it('rotates, dilates, and composes object transformations', () => {
    const origin = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const p = object('p', 'point', 'P', [], { x: 1, y: 0 });
    const q = object('q', 'point', 'Q', [], { x: 2, y: 3 });
    const segment = object('s', 'segment', 's', ['p', 'q']);
    const rotation = object('r', 'rotation', 'r', ['s', 'o'], { angle: Math.PI / 2 });
    const dilation = object('d', 'dilation', 'd', ['s', 'o'], { factor: 2 });
    const v1 = object('v1', 'point', 'V1', [], { x: 0, y: 0 });
    const v2 = object('v2', 'point', 'V2', [], { x: 0, y: 2 });
    const vector = object('v', 'vector', 'v', ['v1', 'v2']);
    const nested = object('n', 'translation', 'n', ['r', 'v']);
    const result = recompute([origin, p, q, segment, rotation, dilation, v1, v2, vector, nested]);

    expect(result.r?.shapeType).toBe('segment');
    expect(result.r?.points?.[0]?.x).toBeCloseTo(0);
    expect(result.r?.points?.[0]?.y).toBeCloseTo(1);
    expect(result.r?.points?.[1]?.x).toBeCloseTo(-3);
    expect(result.r?.points?.[1]?.y).toBeCloseTo(2);
    expect(result.d?.points?.[0]?.x).toBeCloseTo(2);
    expect(result.d?.points?.[0]?.y).toBeCloseTo(0);
    expect(result.d?.points?.[1]?.x).toBeCloseTo(4);
    expect(result.d?.points?.[1]?.y).toBeCloseTo(6);
    expect(result.d?.measurement?.value).toBeCloseTo(2 * Math.hypot(1, 3));
    expect(result.n?.shapeType).toBe('segment');
    expect(result.n?.points?.[0]?.x).toBeCloseTo(0);
    expect(result.n?.points?.[0]?.y).toBeCloseTo(3);
    expect(result.n?.points?.[1]?.x).toBeCloseTo(-3);
    expect(result.n?.points?.[1]?.y).toBeCloseTo(4);
  });

  it('dilates conic axes', () => {
    const center = object('c', 'point', 'C', [], { x: 0, y: 0 });
    const a = object('a', 'point', 'A', [], { x: 2, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 0, y: 1 });
    const ellipse = object('e', 'ellipse', 'e', ['c', 'a', 'b']);
    const dilation = object('d', 'dilation', 'd', ['e', 'c'], { factor: 2 });
    const result = recompute([center, a, b, ellipse, dilation]);

    expect(result.d?.shapeType).toBe('ellipse');
    expect(result.d?.conic).toMatchObject({ a: 4, b: 2 });
  });

  it('samples a locus driven by a glider', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const c = object('c', 'point', 'C', [], { x: 0, y: 2 });
    const segment = object('s', 'segment', 's', ['a', 'b']);
    const glider = object('g', 'glider', 'G', ['s'], { t: 0.5 });
    const midpoint = object('m', 'midpoint', 'M', ['g', 'c']);
    const locus = object('lo', 'locus', 'lo', ['m', 'g']);
    const result = recompute([a, b, c, segment, glider, midpoint, locus]);

    const path = result.lo?.paths?.[0];
    expect(result.lo?.valid).toBe(true);
    expect(path?.length).toBe(49);
    expect(path?.[0]?.x).toBeCloseTo(0);
    expect(path?.[0]?.y).toBeCloseTo(1);
    expect(path?.[path.length - 1]?.x).toBeCloseTo(2);
    expect(path?.[path.length - 1]?.y).toBeCloseTo(1);
    expect(describeObject(result.lo!)).toContain('locus');
    expect(
      hitTest([a, b, c, segment, glider, midpoint, locus], result, { x: 2, y: 1 }, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('lo');
  });

  it('renders and hit-tests recorded traces', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const trace = object('t', 'trace', 't', ['a'], { path: '0,0;1,1;2,0' });
    const result = recompute([a, trace]);

    expect(result.t?.paths?.[0]).toHaveLength(3);
    expect(describeObject(result.t!)).toContain('trace');
    expect(hitTest([a, trace], result, { x: 0.5, y: 0.5 }, 0.08, { ignorePoints: true })).toBe('t');
  });

  it('computes free text and live measurement text', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 3, y: 4 });
    const segment = object('s', 'segment', 's', ['a', 'b']);
    const free = object('tx', 'text', 't', [], { x: 1, y: 2, text: 'Hello', size: 16 });
    const dynamic = object('dt', 'text', 'u', ['s'], { dynamic: true, size: 14 });
    const result = recompute([a, b, segment, free, dynamic]);

    expect(result.tx?.text).toMatchObject({
      content: 'Hello',
      position: { x: 1, y: 2 },
      size: 16,
    });
    expect(describeObject(result.tx!)).toBe('Hello');
    expect(result.dt?.text?.content).toBe('s = 5');
    expect(result.dt?.text?.position.x).toBeCloseTo(1.95);
    expect(result.dt?.text?.position.y).toBeCloseTo(2.65);
    expect(hitTest([a, b, segment, free], result, { x: 1.1, y: 2.05 }, 0.08, { ignorePoints: true })).toBe(
      'tx',
    );
  });

  it('updates live text when its parent moves', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 3, y: 4 });
    const segment = object('s', 'segment', 's', ['a', 'b']);
    const dynamic = object('dt', 'text', 'u', ['s'], { dynamic: true });
    const before = recompute([a, b, segment, dynamic]);
    const movedB = object('b', 'point', 'B', [], { x: 6, y: 8 });
    const after = recompute([a, movedB, segment, dynamic]);

    expect(before.dt?.text?.content).toBe('s = 5');
    expect(after.dt?.text?.content).toBe('s = 10');
  });

  it('computes vector dot products, cross products, magnitudes, and scaling', () => {
    const origin = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const p = object('p', 'point', 'P', [], { x: 3, y: 4 });
    const q = object('q', 'point', 'Q', [], { x: 1, y: 0 });
    const v1 = object('v1', 'vector', 'v', ['o', 'p']);
    const v2 = object('v2', 'vector', 'w', ['o', 'q']);
    const dot = object('dot', 'vectorOperation', 'dot', ['v1', 'v2'], { operation: 'dot' });
    const cross = object('cross', 'vectorOperation', 'cross', ['v1', 'v2'], {
      operation: 'cross',
    });
    const magnitude = object('mag', 'vectorOperation', 'mag', ['v1'], {
      operation: 'magnitude',
    });
    const scale = object('scale', 'vectorOperation', 'scale', ['v1'], {
      operation: 'scale',
      factor: 2,
    });
    const result = recompute([origin, p, q, v1, v2, dot, cross, magnitude, scale]);

    expect(result.dot?.measurement?.value).toBeCloseTo(3);
    expect(result.cross?.measurement?.value).toBeCloseTo(-4);
    expect(result.mag?.measurement?.value).toBeCloseTo(5);
    expect(result.scale?.shapeType).toBe('vector');
    expect(result.scale?.vector?.delta).toEqual({ x: 6, y: 8 });
    expect(describeObject(result.dot!)).toContain('dot = 3');
    expect(describeObject(result.cross!)).toContain('cross = -4');
    const dotAnchor = result.dot?.measurement?.anchor;
    expect(dotAnchor).toBeDefined();
    expect(
      hitTest([origin, p, q, v1, v2, dot], result, dotAnchor!, 0.08, {
        ignorePoints: true,
      }),
    ).toBe('dot');
  });

  it('builds circular segments with arc and chord hit regions', () => {
    const a = object('a', 'point', 'A', [], { x: 1, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 0, y: 1 });
    const c = object('c', 'point', 'C', [], { x: -1, y: 0 });
    const segment = object('seg', 'circularSegment', 'seg', ['a', 'b', 'c']);
    const result = recompute([a, b, c, segment]);

    expect(result.seg?.arc?.radius).toBeCloseTo(1);
    expect(describeObject(result.seg!)).toContain('area = 1.5708');
    expect(hitTest([a, b, c, segment], result, { x: 0, y: 0.5 }, 0.05, { ignorePoints: true })).toBe('seg');
    expect(hitTest([a, b, c, segment], result, { x: 0, y: -0.5 }, 0.05, { ignorePoints: true })).toBeNull();
  });

  it('rejects degenerate conics', () => {
    const o = object('o', 'point', 'O', [], { x: 0, y: 0 });
    const flat = object('flat', 'point', 'F', [], { x: 2, y: 0 });
    const ellipse = object('ellipse', 'ellipse', 'e', ['o', 'flat', 'o']);
    const parabola = object('parabola', 'parabola', 'p', ['o', 'o']);
    const result = recompute([o, flat, ellipse, parabola]);
    expect(result.ellipse?.valid).toBe(false);
    expect(result.parabola?.valid).toBe(false);
  });

  it('builds perpendicular and angle bisectors', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const c = object('c', 'point', 'C', [], { x: 0, y: 4 });
    const perpendicularBisector = object('pb', 'perpendicularBisector', 'm', ['a', 'b']);
    const angleBisector = object('ab', 'angleBisector', 'n', ['b', 'a', 'c']);
    const result = recompute([a, b, c, perpendicularBisector, angleBisector]);

    expect(result.pb?.line?.point).toEqual({ x: 2, y: 0 });
    expect(result.pb?.line?.direction.x).toBeCloseTo(0);
    expect(result.pb?.line?.direction.y).toBeCloseTo(4);
    const direction = result.ab?.line?.direction;
    expect(direction ? Math.atan2(direction.y, direction.x) : 0).toBeCloseTo(Math.PI / 4);
    expect(result.ab?.line?.minT).toBe(0);
  });

  it('builds circumcircles and rejects collinear points', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const c = object('c', 'point', 'C', [], { x: 0, y: 3 });
    const d = object('d', 'point', 'D', [], { x: 2, y: 0 });
    const circle = object('k', 'circumcircle', 'k', ['a', 'b', 'c']);
    const collinear = object('bad', 'circumcircle', 'bad', ['a', 'b', 'd']);
    const result = recompute([a, b, c, d, circle, collinear]);

    expect(result.k?.circle?.center.x).toBeCloseTo(2);
    expect(result.k?.circle?.center.y).toBeCloseTo(1.5);
    expect(result.k?.circle?.radius).toBeCloseTo(2.5);
    expect(result.bad?.valid).toBe(false);
  });

  it('constrains gliders to segments and circles', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const segment = object('s', 'segment', 'S', ['a', 'b']);
    const circle = object('c', 'circle', 'c', ['a', 'b']);
    const onSegment = object('g1', 'glider', 'G', ['s'], { t: 0.5 });
    const onCircle = object('g2', 'glider', 'H', ['c'], { angle: Math.PI / 2 });
    const result = recompute([a, b, segment, circle, onSegment, onCircle]);

    expect(result.g1?.point).toEqual({ x: 2, y: 0 });
    expect(result.g2?.point?.x).toBeCloseTo(0);
    expect(result.g2?.point?.y).toBeCloseTo(4);
    expect(projectToObject(result.s!, { x: 1, y: 1 })).toEqual({ t: 0.25 });
    expect(projectToObject(result.c!, { x: 0, y: 5 })?.angle).toBeCloseTo(Math.PI / 2);
  });

  it('updates gliders when their parent moves', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const segment = object('s', 'segment', 'S', ['a', 'b']);
    const glider = object('g', 'glider', 'G', ['s'], { t: 0.5 });
    const moved = { ...b, attrs: { x: 8, y: 0 } };
    const result = recompute([a, moved, segment, glider]);

    expect(result.g?.point).toEqual({ x: 4, y: 0 });
  });

  it('reflects points across lines', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    const b = object('b', 'point', 'B', [], { x: 4, y: 0 });
    const line = object('l', 'line', 'l', ['a', 'b']);
    const source = object('p', 'point', 'P', [], { x: 2, y: 1 });
    const reflection = object('r', 'reflection', 'P′', ['p', 'l']);
    const result = recompute([a, b, line, source, reflection]);

    expect(result.r?.point).toEqual({ x: 2, y: -1 });
    expect(describeObject(result.r!)).toContain('2');
    expect(hitTest([a, b, line, source, reflection], result, { x: 2.05, y: -0.95 }, 0.1)).toBe('r');
  });

  it('generates the next point name', () => {
    const a = object('a', 'point', 'A', [], { x: 0, y: 0 });
    expect(nextName([a], 'point')).toBe('B');
  });
});
