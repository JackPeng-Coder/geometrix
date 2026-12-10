import type { AngleMode } from '../math/ast';
import { formatNumber } from '../math/format';
import type { GeometryObject } from '../document/types';
import { distanceToConic, pointInEllipse } from './conic';
import { parsePath } from './path';
import { mapComputed } from './transform';
import type {
  AffineMatrix,
  ComputedLine,
  ConstructionStep,
  GeometryComputed,
  Measurement,
  ObjectParameter,
  RecomputeOptions,
  Vec2,
} from './types';

const EPSILON = 1e-9;

function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function subtract(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function scale(a: Vec2, factor: number): Vec2 {
  return { x: a.x * factor, y: a.y * factor };
}

function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

function cross(a: Vec2, b: Vec2): number {
  return a.x * b.y - a.y * b.x;
}

function length(a: Vec2): number {
  return Math.hypot(a.x, a.y);
}

function distance(a: Vec2, b: Vec2): number {
  return length(subtract(a, b));
}

function normalize(a: Vec2): Vec2 {
  const magnitude = length(a);
  return magnitude < EPSILON ? { x: 1, y: 0 } : { x: a.x / magnitude, y: a.y / magnitude };
}

function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function circumcenter(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const denominator = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(denominator) < EPSILON) return null;
  const aa = a.x * a.x + a.y * a.y;
  const bb = b.x * b.x + b.y * b.y;
  const cc = c.x * c.x + c.y * c.y;
  return {
    x: (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / denominator,
    y: (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / denominator,
  };
}

function positiveAngle(value: number): number {
  const twoPi = Math.PI * 2;
  return ((value % twoPi) + twoPi) % twoPi;
}

function arcSweep(arc: NonNullable<GeometryComputed['arc']>): number {
  return arc.anticlockwise
    ? positiveAngle(arc.endAngle - arc.startAngle)
    : positiveAngle(arc.startAngle - arc.endAngle);
}

function reflectionMatrix(line: ComputedLine): AffineMatrix {
  const direction = normalize(line.direction);
  const a = 2 * direction.x * direction.x - 1;
  const b = 2 * direction.x * direction.y;
  const d = 2 * direction.y * direction.y - 1;
  return {
    a,
    b,
    c: b,
    d,
    e: line.point.x - (a * line.point.x + b * line.point.y),
    f: line.point.y - (b * line.point.x + d * line.point.y),
  };
}

function translationMatrix(delta: Vec2): AffineMatrix {
  return { a: 1, b: 0, c: 0, d: 1, e: delta.x, f: delta.y };
}

function rotationMatrix(center: Vec2, angle: number): AffineMatrix {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: center.x - (cos * center.x - sin * center.y),
    f: center.y - (sin * center.x + cos * center.y),
  };
}

function dilationMatrix(center: Vec2, factor: number): AffineMatrix {
  return {
    a: factor,
    b: 0,
    c: 0,
    d: factor,
    e: center.x * (1 - factor),
    f: center.y * (1 - factor),
  };
}

function anchorOf(computed: GeometryComputed): Vec2 {
  if (computed.measurement) return computed.measurement.anchor;
  if (computed.point) return computed.point;
  if (computed.text) return computed.text.position;
  if (computed.paths?.[0]?.[0]) return computed.paths[0][0];
  if (computed.vector) return midpoint(computed.vector.start, computed.vector.end);
  if (computed.circle) {
    return {
      x: computed.circle.center.x,
      y: computed.circle.center.y + computed.circle.radius,
    };
  }
  if (computed.conic) return computed.conic.center;
  if (computed.points?.[0]) return computed.points[0];
  if (computed.line) return computed.line.point;
  return { x: 0, y: 0 };
}

function pointInCircularSegment(point: Vec2, arc: NonNullable<GeometryComputed['arc']>): boolean {
  if (distance(point, arc.center) > arc.radius + EPSILON) return false;
  const start = add(arc.center, {
    x: Math.cos(arc.startAngle) * arc.radius,
    y: Math.sin(arc.startAngle) * arc.radius,
  });
  const end = add(arc.center, {
    x: Math.cos(arc.endAngle) * arc.radius,
    y: Math.sin(arc.endAngle) * arc.radius,
  });
  const midAngle = arc.anticlockwise
    ? arc.startAngle + arcSweep(arc) / 2
    : arc.startAngle - arcSweep(arc) / 2;
  const mid = add(arc.center, {
    x: Math.cos(midAngle) * arc.radius,
    y: Math.sin(midAngle) * arc.radius,
  });
  const chord = subtract(end, start);
  const arcSide = cross(chord, subtract(mid, start));
  const pointSide = cross(chord, subtract(point, start));
  return arcSide >= 0 ? pointSide >= -EPSILON : pointSide <= EPSILON;
}

function distanceToArc(point: Vec2, arc: NonNullable<GeometryComputed['arc']>): number {
  const angle = Math.atan2(point.y - arc.center.y, point.x - arc.center.x);
  const offset = arc.anticlockwise
    ? positiveAngle(angle - arc.startAngle)
    : positiveAngle(arc.startAngle - angle);
  if (offset <= arcSweep(arc) + EPSILON) {
    return Math.abs(distance(point, arc.center) - arc.radius);
  }
  const start = add(arc.center, {
    x: Math.cos(arc.startAngle) * arc.radius,
    y: Math.sin(arc.startAngle) * arc.radius,
  });
  const end = add(arc.center, {
    x: Math.cos(arc.endAngle) * arc.radius,
    y: Math.sin(arc.endAngle) * arc.radius,
  });
  return Math.min(distance(point, start), distance(point, end));
}

function gliderPoint(computed: GeometryComputed, attrs: GeometryObject['attrs']): Vec2 | null {
  const line = lineFromComputed(computed);
  if (line) {
    const raw = typeof attrs.t === 'number' && Number.isFinite(attrs.t) ? attrs.t : 0;
    const t = Math.max(line.minT, Math.min(line.maxT, raw));
    return add(line.point, scale(line.direction, t));
  }
  if (computed.circle) {
    const angle = typeof attrs.angle === 'number' && Number.isFinite(attrs.angle) ? attrs.angle : 0;
    return add(computed.circle.center, {
      x: Math.cos(angle) * computed.circle.radius,
      y: Math.sin(angle) * computed.circle.radius,
    });
  }
  return null;
}

/**
 * Projects a world point onto a line-like object or circle and returns the
 * parameter needed to place a glider there. Lines use `t`, circles use `angle`.
 */
export function projectToObject(computed: GeometryComputed, point: Vec2): ObjectParameter | null {
  if (!computed.valid) return null;
  const line = lineFromComputed(computed);
  if (line) {
    const denominator = dot(line.direction, line.direction);
    if (denominator < EPSILON) return null;
    const raw = dot(subtract(point, line.point), line.direction) / denominator;
    return { t: Math.max(line.minT, Math.min(line.maxT, raw)) };
  }
  if (computed.circle) {
    return {
      angle: Math.atan2(point.y - computed.circle.center.y, point.x - computed.circle.center.x),
    };
  }
  return null;
}

function centroid(points: Vec2[]): Vec2 {
  if (points.length === 0) return { x: 0, y: 0 };
  const sum = points.reduce((acc, point) => add(acc, point), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function polygonArea(points: Vec2[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]!;
    const next = points[(index + 1) % points.length]!;
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

function polygonPerimeter(points: Vec2[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    sum += distance(points[index]!, points[(index + 1) % points.length]!);
  }
  return sum;
}

function angleAt(p1: Vec2, vertex: Vec2, p2: Vec2): number {
  const a = subtract(p1, vertex);
  const b = subtract(p2, vertex);
  const denominator = length(a) * length(b);
  if (denominator < EPSILON) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b) / denominator)));
}

function lineThrough(
  p1: Vec2,
  p2: Vec2,
  minT = Number.NEGATIVE_INFINITY,
  maxT = Number.POSITIVE_INFINITY,
): ComputedLine | null {
  const direction = subtract(p2, p1);
  if (length(direction) < EPSILON) return null;
  return { point: p1, direction, minT, maxT };
}

function lineFromComputed(computed: GeometryComputed | undefined): ComputedLine | null {
  if (!computed?.valid) return null;
  if (computed.line) return computed.line;
  if (
    computed.points &&
    computed.points.length >= 2 &&
    (computed.object.type === 'segment' || computed.object.type === 'polygon')
  ) {
    return lineThrough(computed.points[0]!, computed.points[1]!, 0, 1);
  }
  return null;
}

function lineLineIntersection(a: ComputedLine, b: ComputedLine): Vec2[] {
  const denominator = cross(a.direction, b.direction);
  if (Math.abs(denominator) < EPSILON) return [];
  const delta = subtract(b.point, a.point);
  const t = cross(delta, b.direction) / denominator;
  const u = cross(delta, a.direction) / denominator;
  if (t < a.minT - EPSILON || t > a.maxT + EPSILON) return [];
  if (u < b.minT - EPSILON || u > b.maxT + EPSILON) return [];
  return [add(a.point, scale(a.direction, t))];
}

function lineCircleIntersection(line: ComputedLine, center: Vec2, radius: number): Vec2[] {
  const d = line.direction;
  const f = subtract(line.point, center);
  const a = dot(d, d);
  const b = 2 * dot(f, d);
  const c = dot(f, f) - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < -EPSILON) return [];
  const root = Math.sqrt(Math.max(0, discriminant));
  const ts = Math.abs(root) < EPSILON ? [-b / (2 * a)] : [(-b - root) / (2 * a), (-b + root) / (2 * a)];
  return ts
    .filter((t) => t >= line.minT - EPSILON && t <= line.maxT + EPSILON)
    .map((t) => add(line.point, scale(d, t)))
    .sort((m, n) => Math.atan2(m.y - center.y, m.x - center.x) - Math.atan2(n.y - center.y, n.x - center.x));
}

function circleCircleIntersection(c1: Vec2, r1: number, c2: Vec2, r2: number): Vec2[] {
  const d = distance(c1, c2);
  if (d < EPSILON || d > r1 + r2 + EPSILON || d < Math.abs(r1 - r2) - EPSILON) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const hSquared = r1 * r1 - a * a;
  const h = Math.sqrt(Math.max(0, hSquared));
  const direction = normalize(subtract(c2, c1));
  const base = add(c1, scale(direction, a));
  const perpendicular = { x: -direction.y, y: direction.x };
  if (h < EPSILON) return [base];
  return [add(base, scale(perpendicular, h)), subtract(base, scale(perpendicular, h))];
}

export function findShapeIntersections(first: GeometryComputed, second: GeometryComputed): Vec2[] {
  const firstLine = lineFromComputed(first);
  const secondLine = lineFromComputed(second);
  if (firstLine && secondLine) return lineLineIntersection(firstLine, secondLine);
  if (firstLine && second.circle) {
    return lineCircleIntersection(firstLine, second.circle.center, second.circle.radius);
  }
  if (secondLine && first.circle) {
    return lineCircleIntersection(secondLine, first.circle.center, first.circle.radius);
  }
  if (first.circle && second.circle) {
    return circleCircleIntersection(
      first.circle.center,
      first.circle.radius,
      second.circle.center,
      second.circle.radius,
    );
  }
  return [];
}

function measurementLength(value: number, anchor: Vec2, kind: Measurement['kind'] = 'length'): Measurement {
  return { kind, value, text: formatNumber(value, 4), anchor };
}

function invalid(object: GeometryObject, error: string): GeometryComputed {
  return { object, valid: false, error };
}

function pointFromObject(object: GeometryObject): Vec2 | null {
  const x = object.attrs.x;
  const y = object.attrs.y;
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)
    ? { x, y }
    : null;
}

export function recompute(
  objects: GeometryObject[],
  options: RecomputeOptions = {},
): Record<string, GeometryComputed> {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const memo = new Map<string, GeometryComputed>();
  const visiting = new Set<string>();
  const angleMode: AngleMode = options.angleMode ?? 'rad';

  const resolve = (id: string): GeometryComputed | undefined => {
    const existing = memo.get(id);
    if (existing) return existing;
    const object = byId.get(id);
    if (!object) return undefined;
    if (visiting.has(id)) {
      const cyclic = invalid(object, 'Cyclic construction');
      memo.set(id, cyclic);
      return cyclic;
    }
    visiting.add(id);
    const computed = compute(object);
    visiting.delete(id);
    memo.set(id, computed);
    return computed;
  };

  const pointOf = (id: string): Vec2 | null => {
    const computed = resolve(id);
    return computed?.valid && computed.point ? computed.point : null;
  };

  const lineOf = (id: string): ComputedLine | null => lineFromComputed(resolve(id));

  const compute = (object: GeometryObject): GeometryComputed => {
    const parents = object.parents.map((id) => resolve(id));
    const allParentsValid = parents.every((parent) => parent?.valid);
    if (!allParentsValid) return invalid(object, 'A parent object is missing or invalid.');

    const points = (): Vec2[] | null => {
      const result: Vec2[] = [];
      for (const parent of parents) {
        if (!parent?.point) return null;
        result.push(parent.point);
      }
      return result;
    };

    switch (object.type) {
      case 'point': {
        const point = pointFromObject(object);
        return point
          ? { object, valid: true, point, points: [point] }
          : invalid(object, 'Point coordinates are not finite.');
      }
      case 'midpoint': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'Midpoint needs two points.');
        const point = midpoint(pair[0]!, pair[1]!);
        return { object, valid: true, point, points: [point] };
      }
      case 'segment': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'Segment needs two points.');
        const value = distance(pair[0]!, pair[1]!);
        return {
          object,
          valid: true,
          points: pair.slice(0, 2),
          measurement: measurementLength(value, midpoint(pair[0]!, pair[1]!)),
        };
      }
      case 'line': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'Line needs two points.');
        const line = lineThrough(pair[0]!, pair[1]!);
        return line ? { object, valid: true, line } : invalid(object, 'The two points coincide.');
      }
      case 'ray': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'Ray needs two points.');
        const line = lineThrough(pair[0]!, pair[1]!, 0, Number.POSITIVE_INFINITY);
        return line
          ? { object, valid: true, line, points: pair.slice(0, 2) }
          : invalid(object, 'The two points coincide.');
      }
      case 'circle': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'Circle needs a center and a point.');
        const radius = distance(pair[0]!, pair[1]!);
        return {
          object,
          valid: radius > EPSILON,
          circle: { center: pair[0]!, radius },
          points: [pair[0]!, pair[1]!],
          ...(radius > EPSILON ? {} : { error: 'The radius is zero.' }),
        };
      }
      case 'circumcircle': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'A circumcircle needs three points.');
        const center = circumcenter(pts[0]!, pts[1]!, pts[2]!);
        if (!center) return invalid(object, 'The three points are collinear.');
        const radius = distance(center, pts[0]!);
        return radius > EPSILON
          ? { object, valid: true, circle: { center, radius }, points: pts.slice(0, 3) }
          : invalid(object, 'The radius is zero.');
      }
      case 'arc': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'An arc needs three points.');
        const center = circumcenter(pts[0]!, pts[1]!, pts[2]!);
        if (!center) return invalid(object, 'The three points are collinear.');
        const radius = distance(center, pts[0]!);
        if (radius < EPSILON) return invalid(object, 'The radius is zero.');
        const startAngle = Math.atan2(pts[0]!.y - center.y, pts[0]!.x - center.x);
        const throughAngle = Math.atan2(pts[1]!.y - center.y, pts[1]!.x - center.x);
        const endAngle = Math.atan2(pts[2]!.y - center.y, pts[2]!.x - center.x);
        const throughOffset = positiveAngle(throughAngle - startAngle);
        const endOffset = positiveAngle(endAngle - startAngle);
        return {
          object,
          valid: true,
          arc: {
            center,
            radius,
            startAngle,
            endAngle,
            anticlockwise: throughOffset <= endOffset + EPSILON,
          },
          points: pts.slice(0, 3),
        };
      }
      case 'circularSegment': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'A circular segment needs three points.');
        const center = circumcenter(pts[0]!, pts[1]!, pts[2]!);
        if (!center) return invalid(object, 'The three points are collinear.');
        const radius = distance(center, pts[0]!);
        if (radius < EPSILON) return invalid(object, 'The radius is zero.');
        const startAngle = Math.atan2(pts[0]!.y - center.y, pts[0]!.x - center.x);
        const throughAngle = Math.atan2(pts[1]!.y - center.y, pts[1]!.x - center.x);
        const endAngle = Math.atan2(pts[2]!.y - center.y, pts[2]!.x - center.x);
        const throughOffset = positiveAngle(throughAngle - startAngle);
        const endOffset = positiveAngle(endAngle - startAngle);
        return {
          object,
          valid: true,
          arc: {
            center,
            radius,
            startAngle,
            endAngle,
            anticlockwise: throughOffset <= endOffset + EPSILON,
          },
          points: pts.slice(0, 3),
        };
      }
      case 'sector': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'A sector needs a center and two points.');
        const center = pts[0]!;
        const radius = distance(center, pts[1]!);
        if (radius < EPSILON) return invalid(object, 'The radius is zero.');
        const startAngle = Math.atan2(pts[1]!.y - center.y, pts[1]!.x - center.x);
        const endAngle = Math.atan2(pts[2]!.y - center.y, pts[2]!.x - center.x);
        const ccwSpan = positiveAngle(endAngle - startAngle);
        return {
          object,
          valid: true,
          arc: {
            center,
            radius,
            startAngle,
            endAngle,
            anticlockwise: ccwSpan <= Math.PI,
          },
          points: pts.slice(1, 3),
        };
      }
      case 'ellipse':
      case 'hyperbola': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'A conic needs a center and two radius points.');
        const center = pts[0]!;
        const a = distance(center, pts[1]!);
        if (a < EPSILON) return invalid(object, 'The first radius is zero.');
        const direction = normalize(subtract(pts[1]!, center));
        const b = Math.abs(cross(direction, subtract(pts[2]!, center)));
        if (b < EPSILON) return invalid(object, 'The second radius is zero.');
        return {
          object,
          valid: true,
          conic: {
            kind: object.type,
            center,
            a,
            b,
            angle: Math.atan2(direction.y, direction.x),
          },
          points: pts.slice(0, 3),
        };
      }
      case 'parabola': {
        const pts = points();
        if (!pts || pts.length < 2) return invalid(object, 'A parabola needs a vertex and a focus.');
        const vertex = pts[0]!;
        const focus = pts[1]!;
        const p = distance(vertex, focus);
        if (p < EPSILON) return invalid(object, 'The focus coincides with the vertex.');
        const direction = normalize(subtract(focus, vertex));
        return {
          object,
          valid: true,
          conic: {
            kind: 'parabola',
            center: vertex,
            a: p,
            b: 0,
            angle: Math.atan2(direction.y, direction.x),
          },
          points: [vertex, focus],
        };
      }
      case 'vector': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'A vector needs a start and an end point.');
        const delta = subtract(pair[1]!, pair[0]!);
        if (length(delta) < EPSILON) return invalid(object, 'The vector has zero length.');
        return {
          object,
          valid: true,
          vector: { start: pair[0]!, end: pair[1]!, delta },
          points: pair.slice(0, 2),
        };
      }
      case 'vectorOperation': {
        const operation = object.attrs.operation;
        const first = parents[0]?.vector;
        const second = parents[1]?.vector;
        if (!first) return invalid(object, 'A vector operation needs a vector.');
        if (operation === 'scale') {
          const factor =
            typeof object.attrs.factor === 'number' && Number.isFinite(object.attrs.factor)
              ? object.attrs.factor
              : 2;
          const delta = scale(first.delta, factor);
          const end = add(first.start, delta);
          return {
            object,
            valid: true,
            shapeType: 'vector',
            vector: { start: first.start, end, delta },
            points: [first.start, end],
          };
        }
        if (operation === 'magnitude') {
          const value = length(first.delta);
          const center = midpoint(first.start, first.end);
          const anchor = { x: center.x, y: center.y + 0.4 };
          return {
            object,
            valid: true,
            measurement: { kind: 'scalar', value, text: formatNumber(value, 4), anchor },
            points: [anchor],
          };
        }
        if ((operation === 'dot' || operation === 'cross') && second) {
          const value =
            operation === 'dot' ? dot(first.delta, second.delta) : cross(first.delta, second.delta);
          const center = midpoint(midpoint(first.start, first.end), midpoint(second.start, second.end));
          const anchor = {
            x: center.x,
            y: center.y + (operation === 'dot' ? 0.45 : -0.45),
          };
          return {
            object,
            valid: true,
            measurement: { kind: 'scalar', value, text: formatNumber(value, 4), anchor },
            points: [anchor],
          };
        }
        return invalid(object, 'Pick two vectors for this operation.');
      }
      case 'translation': {
        const source = parents[0];
        const vector = parents[1]?.vector;
        if (!source || !vector) return invalid(object, 'A translation needs an object and a vector.');
        return mapComputed(source, translationMatrix(vector.delta), object);
      }
      case 'rotation':
      case 'dilation': {
        const source = parents[0];
        const center = parents[1]?.point;
        if (!source || !center) {
          return invalid(object, 'A transformation needs an object and a center point.');
        }
        if (object.type === 'rotation') {
          const angle =
            typeof object.attrs.angle === 'number' && Number.isFinite(object.attrs.angle)
              ? object.attrs.angle
              : Math.PI / 2;
          return mapComputed(source, rotationMatrix(center, angle), object);
        }
        const factor =
          typeof object.attrs.factor === 'number' && Number.isFinite(object.attrs.factor)
            ? object.attrs.factor
            : 2;
        if (Math.abs(factor) < EPSILON) return invalid(object, 'The scale factor is zero.');
        return mapComputed(source, dilationMatrix(center, factor), object);
      }
      case 'locus': {
        const target = parents[0];
        const driver = parents[1];
        if (!target || !driver || driver.object.type !== 'glider') {
          return invalid(object, 'A locus needs a point and a glider.');
        }
        const driverParentId = driver.object.parents[0];
        const driverParent = driverParentId ? resolve(driverParentId) : undefined;
        const driverLine = lineFromComputed(driverParent);
        let field: 't' | 'angle';
        let min: number;
        let max: number;
        if (driverLine) {
          const magnitude = Math.max(length(driverLine.direction), EPSILON);
          if (Number.isFinite(driverLine.minT) && Number.isFinite(driverLine.maxT)) {
            min = driverLine.minT;
            max = driverLine.maxT;
          } else if (Number.isFinite(driverLine.minT)) {
            min = driverLine.minT;
            max = min + 20 / magnitude;
          } else {
            const center =
              typeof driver.object.attrs.t === 'number' && Number.isFinite(driver.object.attrs.t)
                ? driver.object.attrs.t
                : 0;
            const span = 20 / magnitude;
            min = center - span / 2;
            max = center + span / 2;
          }
          field = 't';
        } else if (driverParent?.circle) {
          field = 'angle';
          min = 0;
          max = Math.PI * 2;
        } else {
          return invalid(object, 'The glider must move along a line or circle.');
        }

        const sampleObjects = objects.filter((item) => item.type !== 'locus');
        const driverObject = sampleObjects.find((item) => item.id === driver.object.id);
        if (!driverObject) return invalid(object, 'The driver is missing.');

        const paths: Vec2[][] = [];
        let current: Vec2[] = [];
        const samples = 48;
        for (let index = 0; index <= samples; index += 1) {
          const value = min + ((max - min) * index) / samples;
          const sampleDriver: GeometryObject = {
            ...driverObject,
            attrs: { ...driverObject.attrs, [field]: value },
          };
          const scene = sampleObjects.map((item) => (item.id === driverObject.id ? sampleDriver : item));
          const sampled = recompute(scene, options);
          const point = sampled[target.object.id]?.point;
          if (point) {
            current.push(point);
          } else if (current.length > 1) {
            paths.push(current);
            current = [];
          } else {
            current = [];
          }
        }
        if (current.length > 1) paths.push(current);
        if (!paths.length) return invalid(object, 'The locus has no valid samples.');
        return {
          object,
          valid: true,
          paths,
          points: paths[0]?.slice(0, 1),
        };
      }
      case 'trace': {
        const path = parsePath(object.attrs.path);
        if (!path.length) return invalid(object, 'The trace is empty.');
        return {
          object,
          valid: true,
          paths: [path],
          points: path.slice(-1),
        };
      }
      case 'text': {
        const size =
          typeof object.attrs.size === 'number' && Number.isFinite(object.attrs.size)
            ? Math.max(8, Math.min(48, object.attrs.size))
            : 14;
        if (object.attrs.dynamic === true) {
          const parent = parents[0];
          if (!parent) return invalid(object, 'Dynamic text needs a parent object.');
          const anchor = anchorOf(parent);
          const content = parent.measurement
            ? `${parent.object.name} = ${parent.measurement.text}`
            : `${parent.object.name}: ${describeObject(parent)}`;
          const position = { x: anchor.x + 0.45, y: anchor.y + 0.65 };
          return {
            object,
            valid: true,
            text: { content, position, size },
            points: [position],
          };
        }
        const x = object.attrs.x;
        const y = object.attrs.y;
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
          return invalid(object, 'Text coordinates are not finite.');
        }
        const content =
          typeof object.attrs.text === 'string' && object.attrs.text.trim() ? object.attrs.text : 'Text';
        return {
          object,
          valid: true,
          text: { content, position: { x, y }, size },
          points: [{ x, y }],
        };
      }
      case 'polygon': {
        const vertices = points();
        if (!vertices || vertices.length < 3) return invalid(object, 'A polygon needs three points.');
        const value = polygonArea(vertices);
        return {
          object,
          valid: true,
          points: vertices,
          measurement: {
            kind: 'area',
            value,
            text: formatNumber(value, 4),
            anchor: centroid(vertices),
          },
        };
      }
      case 'intersection': {
        if (parents.length < 2 || !parents[0] || !parents[1]) {
          return invalid(object, 'Intersection needs two objects.');
        }
        const intersections = findShapeIntersections(parents[0], parents[1]);
        const index = typeof object.attrs.index === 'number' ? object.attrs.index : 0;
        const point = intersections[index];
        return point
          ? { object, valid: true, point, points: [point] }
          : invalid(object, 'These objects do not intersect.');
      }
      case 'glider': {
        const parent = parents[0];
        if (!parent) return invalid(object, 'A glider needs a parent object.');
        const point = gliderPoint(parent, object.attrs);
        return point
          ? { object, valid: true, point, points: [point] }
          : invalid(object, 'A glider needs a line or circle.');
      }
      case 'reflection': {
        const source = parents[0];
        const mirror = parents[1];
        if (!source || !mirror) return invalid(object, 'A reflection needs an object and a line.');
        const line = lineFromComputed(mirror);
        if (!line) return invalid(object, 'The mirror object is not a line.');
        if (length(line.direction) < EPSILON) return invalid(object, 'The mirror line is degenerate.');
        return mapComputed(source, reflectionMatrix(line), object);
      }
      case 'perpendicular':
      case 'parallel': {
        const line = lineOf(object.parents[0] ?? '');
        const point = pointOf(object.parents[1] ?? '');
        if (!line || !point) return invalid(object, 'This construction needs a line and a point.');
        const direction =
          object.type === 'perpendicular'
            ? { x: -line.direction.y, y: line.direction.x }
            : { ...line.direction };
        return {
          object,
          valid: true,
          line: { point, direction, minT: Number.NEGATIVE_INFINITY, maxT: Number.POSITIVE_INFINITY },
        };
      }
      case 'perpendicularBisector': {
        const pair = points();
        if (!pair || pair.length < 2) return invalid(object, 'A perpendicular bisector needs two points.');
        const delta = subtract(pair[1]!, pair[0]!);
        if (length(delta) < EPSILON) return invalid(object, 'The two points coincide.');
        const center = midpoint(pair[0]!, pair[1]!);
        return {
          object,
          valid: true,
          line: {
            point: center,
            direction: { x: -delta.y, y: delta.x },
            minT: Number.NEGATIVE_INFINITY,
            maxT: Number.POSITIVE_INFINITY,
          },
          points: [center],
        };
      }
      case 'angleBisector': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'An angle bisector needs three points.');
        const [first, vertex, second] = pts;
        if (distance(first!, vertex!) < EPSILON || distance(second!, vertex!) < EPSILON) {
          return invalid(object, 'The angle is degenerate.');
        }
        const direction = add(normalize(subtract(first!, vertex!)), normalize(subtract(second!, vertex!)));
        if (length(direction) < EPSILON) {
          return invalid(object, 'The rays are opposite; the bisector is undefined.');
        }
        return {
          object,
          valid: true,
          line: {
            point: vertex!,
            direction,
            minT: 0,
            maxT: Number.POSITIVE_INFINITY,
          },
          points: [vertex!],
        };
      }
      case 'angle': {
        const pts = points();
        if (!pts || pts.length < 3) return invalid(object, 'An angle needs three points.');
        const radians = angleAt(pts[0]!, pts[1]!, pts[2]!);
        const value = angleMode === 'deg' ? (radians * 180) / Math.PI : radians;
        return {
          object,
          valid: true,
          points: pts.slice(0, 3),
          measurement: {
            kind: 'angle',
            value,
            text: angleMode === 'deg' ? `${formatNumber(value, 2)}°` : `${formatNumber(value, 3)} rad`,
            anchor: pts[1]!,
          },
        };
      }
      case 'distance': {
        const pts = points();
        if (!pts || pts.length < 2) return invalid(object, 'Distance needs two points.');
        const value = distance(pts[0]!, pts[1]!);
        return {
          object,
          valid: true,
          points: pts.slice(0, 2),
          measurement: measurementLength(value, midpoint(pts[0]!, pts[1]!), 'distance'),
        };
      }
      case 'area': {
        const parent = parents[0];
        if (!parent?.points || parent.points.length < 3) return invalid(object, 'Area needs a polygon.');
        const value = polygonArea(parent.points);
        return {
          object,
          valid: true,
          points: parent.points,
          measurement: { kind: 'area', value, text: formatNumber(value, 4), anchor: centroid(parent.points) },
        };
      }
      default:
        return invalid(object, 'Unknown object type.');
    }
  };

  for (const object of objects) resolve(object.id);
  return Object.fromEntries(memo.entries());
}

export function lineEquation(line: ComputedLine): string {
  if (Math.abs(line.direction.x) < EPSILON) {
    return `x = ${formatNumber(line.point.x, 4)}`;
  }
  const slope = line.direction.y / line.direction.x;
  const intercept = line.point.y - slope * line.point.x;
  const slopeTerm =
    Math.abs(slope) < EPSILON ? '' : slope === 1 ? 'x' : slope === -1 ? '−x' : `${formatNumber(slope, 4)}x`;
  if (!slopeTerm) return `y = ${formatNumber(intercept, 4)}`;
  if (Math.abs(intercept) < EPSILON) return `y = ${slopeTerm}`;
  return `y = ${slopeTerm} ${intercept > 0 ? '+' : '−'} ${formatNumber(Math.abs(intercept), 4)}`;
}

function centerTerm(value: number): string {
  if (Math.abs(value) < EPSILON) return '';
  return value < 0 ? ` + ${formatNumber(-value, 3)}` : ` − ${formatNumber(value, 3)}`;
}

export function describeObject(computed: GeometryComputed): string {
  if (!computed.valid) return computed.error ?? 'Undefined';
  const type = computed.shapeType ?? computed.object.type;
  switch (type) {
    case 'point':
    case 'midpoint':
    case 'intersection':
    case 'glider':
    case 'reflection':
    case 'translation':
    case 'rotation':
    case 'dilation':
      return computed.point
        ? `(${formatNumber(computed.point.x, 4)}, ${formatNumber(computed.point.y, 4)})`
        : 'Undefined';
    case 'vector':
      return computed.vector
        ? `⟨${formatNumber(computed.vector.delta.x, 4)}, ${formatNumber(computed.vector.delta.y, 4)}⟩ · |v| = ${formatNumber(length(computed.vector.delta), 4)}`
        : 'Undefined';
    case 'segment':
    case 'distance':
      return computed.measurement ? `length = ${computed.measurement.text}` : 'Undefined';
    case 'line':
    case 'perpendicular':
    case 'parallel':
    case 'perpendicularBisector':
    case 'angleBisector':
    case 'ray':
      return computed.line ? lineEquation(computed.line) : 'Undefined';
    case 'circle':
    case 'circumcircle':
      return computed.circle
        ? `(x${centerTerm(computed.circle.center.x)})² + (y${centerTerm(computed.circle.center.y)})² = ${formatNumber(computed.circle.radius, 3)}²`
        : 'Undefined';
    case 'arc':
      return computed.arc
        ? `arc length = ${formatNumber(computed.arc.radius * arcSweep(computed.arc), 4)}`
        : 'Undefined';
    case 'sector':
      return computed.arc
        ? `area = ${formatNumber(0.5 * computed.arc.radius * computed.arc.radius * arcSweep(computed.arc), 4)}`
        : 'Undefined';
    case 'ellipse':
      return computed.conic
        ? `a = ${formatNumber(computed.conic.a, 4)}, b = ${formatNumber(computed.conic.b, 4)}`
        : 'Undefined';
    case 'hyperbola':
      return computed.conic
        ? `a = ${formatNumber(computed.conic.a, 4)}, b = ${formatNumber(computed.conic.b, 4)}`
        : 'Undefined';
    case 'parabola':
      return computed.conic ? `p = ${formatNumber(computed.conic.a, 4)}` : 'Undefined';
    case 'locus':
    case 'trace': {
      if (!computed.paths) return 'Undefined';
      const count = computed.paths.reduce((total, path) => total + path.length, 0);
      return `${type} · ${count} point${count === 1 ? '' : 's'}`;
    }
    case 'text':
      return computed.text?.content ?? 'Text';
    case 'vectorOperation':
      return computed.measurement
        ? `${String(computed.object.attrs.operation ?? 'value')} = ${computed.measurement.text}`
        : 'Undefined';
    case 'circularSegment': {
      if (!computed.arc) return 'Undefined';
      const sweep = arcSweep(computed.arc);
      const area = 0.5 * computed.arc.radius * computed.arc.radius * (sweep - Math.sin(sweep));
      return `area = ${formatNumber(area, 4)}`;
    }
    case 'polygon':
      return computed.measurement ? `area = ${computed.measurement.text}` : 'Undefined';
    case 'angle':
      return computed.measurement?.text ?? 'Undefined';
    case 'area':
      return computed.measurement ? `area = ${computed.measurement.text}` : 'Undefined';
    default:
      return 'Object';
  }
}

function distanceToSegment(point: Vec2, a: Vec2, b: Vec2): number {
  const ab = subtract(b, a);
  const denominator = dot(ab, ab);
  if (denominator < EPSILON) return distance(point, a);
  const t = Math.max(0, Math.min(1, dot(subtract(point, a), ab) / denominator));
  return distance(point, add(a, scale(ab, t)));
}

function distanceToLine(point: Vec2, line: ComputedLine): number {
  const relative = subtract(point, line.point);
  const t = dot(relative, line.direction) / dot(line.direction, line.direction);
  if (t < line.minT || t > line.maxT) {
    const start = add(line.point, scale(line.direction, Math.max(line.minT, Math.min(line.maxT, t))));
    return distance(point, start);
  }
  return Math.abs(cross(relative, line.direction)) / length(line.direction);
}

function pointInPolygon(point: Vec2, polygon: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || EPSILON) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export interface HitTestOptions {
  /** Ignore point-like objects so line/circle tools can hit the curve under a point. */
  ignorePoints?: boolean;
}

export function hitTest(
  objects: GeometryObject[],
  computed: Record<string, GeometryComputed>,
  point: Vec2,
  tolerance: number,
  options: HitTestOptions = {},
): string | null {
  const ordered = [...objects].reverse();
  const pointLike = new Set(['point', 'midpoint', 'intersection', 'glider', 'reflection', 'translation']);

  if (!options.ignorePoints) {
    for (const object of ordered) {
      if (object.style.hidden) continue;
      const item = computed[object.id];
      const type = item?.shapeType ?? object.type;
      if (!item?.valid || !item.point || !pointLike.has(type)) continue;
      if (distance(point, item.point) <= tolerance * 1.6) return object.id;
    }
  }

  for (const object of ordered) {
    if (object.style.hidden) continue;
    const item = computed[object.id];
    if (!item?.valid) continue;
    const type = item.shapeType ?? object.type;
    if (type === 'text' && item.text) {
      const position = item.text.position;
      const size = item.text.size / 14;
      const width = Math.max(tolerance * 2.5, item.text.content.length * tolerance * 0.62 * size);
      const height = Math.max(tolerance * 1.4, tolerance * 1.2 * size);
      if (
        point.x >= position.x - tolerance &&
        point.x <= position.x + width &&
        Math.abs(point.y - position.y) <= height
      ) {
        return object.id;
      }
    } else if (type === 'segment' && item.points && item.points.length >= 2) {
      if (distanceToSegment(point, item.points[0]!, item.points[1]!) <= tolerance) return object.id;
    } else if (type === 'circle' || type === 'circumcircle') {
      if (item.circle) {
        if (Math.abs(distance(point, item.circle.center) - item.circle.radius) <= tolerance) return object.id;
        if (object.style.fill && distance(point, item.circle.center) < item.circle.radius) return object.id;
      }
    } else if ((type === 'arc' || type === 'sector') && item.arc) {
      if (distanceToArc(point, item.arc) <= tolerance) return object.id;
    } else if (type === 'vector' && item.vector) {
      if (distanceToSegment(point, item.vector.start, item.vector.end) <= tolerance) return object.id;
    } else if ((type === 'locus' || type === 'trace') && item.paths) {
      for (const path of item.paths) {
        for (let index = 1; index < path.length; index += 1) {
          if (distanceToSegment(point, path[index - 1]!, path[index]!) <= tolerance) {
            return object.id;
          }
        }
        if (path.length === 1 && distance(point, path[0]!) <= tolerance) return object.id;
      }
    } else if (type === 'circularSegment' && item.arc) {
      if (distanceToArc(point, item.arc) <= tolerance) return object.id;
      const start = add(item.arc.center, {
        x: Math.cos(item.arc.startAngle) * item.arc.radius,
        y: Math.sin(item.arc.startAngle) * item.arc.radius,
      });
      const end = add(item.arc.center, {
        x: Math.cos(item.arc.endAngle) * item.arc.radius,
        y: Math.sin(item.arc.endAngle) * item.arc.radius,
      });
      if (distanceToSegment(point, start, end) <= tolerance) return object.id;
      if (object.style.fill && pointInCircularSegment(point, item.arc)) return object.id;
    } else if ((type === 'ellipse' || type === 'parabola' || type === 'hyperbola') && item.conic) {
      if (distanceToConic(point, item.conic) <= tolerance) return object.id;
      if (type === 'ellipse' && object.style.fill && pointInEllipse(point, item.conic)) {
        return object.id;
      }
    } else if (
      (type === 'line' ||
        type === 'ray' ||
        type === 'perpendicular' ||
        type === 'parallel' ||
        type === 'perpendicularBisector' ||
        type === 'angleBisector') &&
      item.line
    ) {
      if (distanceToLine(point, item.line) <= tolerance) return object.id;
    } else if (type === 'polygon' && item.points) {
      if (object.style.fill && pointInPolygon(point, item.points)) return object.id;
      for (let index = 0; index < item.points.length; index += 1) {
        if (
          distanceToSegment(point, item.points[index]!, item.points[(index + 1) % item.points.length]!) <=
          tolerance
        ) {
          return object.id;
        }
      }
    } else if ((type === 'angle' || type === 'distance' || type === 'vectorOperation') && item.measurement) {
      if (distance(point, item.measurement.anchor) <= tolerance * 2) return object.id;
    } else if (type === 'area' && item.measurement) {
      if (distance(point, item.measurement.anchor) <= tolerance * 2) return object.id;
    }
  }
  return null;
}

export function nextName(objects: GeometryObject[], type: GeometryObject['type']): string {
  const existing = new Set(objects.map((object) => object.name));
  const pointLike =
    type === 'point' ||
    type === 'midpoint' ||
    type === 'intersection' ||
    type === 'glider' ||
    type === 'reflection' ||
    type === 'translation';
  if (type === 'polygon') {
    let index = 1;
    while (existing.has(`poly${index}`)) index += 1;
    return `poly${index}`;
  }
  const alphabet = pointLike ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'abcdefghijklmnopqrstuvwxyz';
  for (const letter of alphabet) {
    if (!existing.has(letter)) return letter;
  }
  let index = 1;
  for (;;) {
    for (const letter of alphabet) {
      const name = `${letter}${index}`;
      if (!existing.has(name)) return name;
    }
    index += 1;
  }
}

export function constructionSteps(
  objects: GeometryObject[],
  computed: Record<string, GeometryComputed>,
): ConstructionStep[] {
  return objects.map((object, index) => ({
    index: index + 1,
    id: object.id,
    name: object.name,
    type: object.type,
    detail: computed[object.id] ? describeObject(computed[object.id]!) : 'Undefined',
  }));
}

export { polygonArea, polygonPerimeter, angleAt, midpoint, distance, lineThrough };
