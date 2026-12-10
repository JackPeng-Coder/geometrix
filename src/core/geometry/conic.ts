import type { Conic, Vec2 } from './types';

const EPSILON = 1e-9;

function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

function rotate(vector: Vec2, angle: number): Vec2 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: vector.x * cos - vector.y * sin, y: vector.x * sin + vector.y * cos };
}

function localPoint(conic: Conic, x: number, y: number): Vec2 {
  return add(conic.center, rotate({ x, y }, conic.angle));
}

/** Point on a conic for a local parameter. Hyperbolas have two branches (±1). */
export function conicPoint(conic: Conic, t: number, branch: 1 | -1 = 1): Vec2 {
  switch (conic.kind) {
    case 'ellipse':
      return localPoint(conic, conic.a * Math.cos(t), conic.b * Math.sin(t));
    case 'hyperbola':
      return localPoint(conic, branch * conic.a * Math.cosh(t), conic.b * Math.sinh(t));
    case 'parabola':
      return localPoint(conic, (t * t) / (4 * Math.max(conic.a, EPSILON)), t);
  }
}

export interface ConicBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

function reachFrom(bounds: ConicBounds, center: Vec2): number {
  return Math.max(
    Math.hypot(bounds.xMin - center.x, bounds.yMin - center.y),
    Math.hypot(bounds.xMax - center.x, bounds.yMin - center.y),
    Math.hypot(bounds.xMin - center.x, bounds.yMax - center.y),
    Math.hypot(bounds.xMax - center.x, bounds.yMax - center.y),
  );
}

function hyperbolaRange(conic: Conic, bounds: ConicBounds): number {
  const reach = reachFrom(bounds, conic.center);
  const byA = Math.acosh(Math.max(1.0001, reach / Math.max(conic.a, EPSILON)));
  const byB = Math.asinh(reach / Math.max(conic.b, EPSILON));
  return Math.min(18, Math.max(1.5, Math.max(byA, byB)));
}

/** World-space polylines for drawing. Hyperbolas return two branches. */
export function conicPolylines(conic: Conic, bounds: ConicBounds, samples = 180): Vec2[][] {
  if (conic.kind === 'ellipse') {
    const points: Vec2[] = [];
    for (let index = 0; index <= samples; index += 1) {
      points.push(conicPoint(conic, (index / samples) * Math.PI * 2));
    }
    return [points];
  }
  if (conic.kind === 'hyperbola') {
    const range = hyperbolaRange(conic, bounds);
    return ([1, -1] as const).map((branch) => {
      const points: Vec2[] = [];
      for (let index = 0; index <= samples; index += 1) {
        const t = -range + (index / samples) * range * 2;
        points.push(conicPoint(conic, t, branch));
      }
      return points;
    });
  }
  const reach = reachFrom(bounds, conic.center);
  const range = Math.min(1e6, Math.sqrt(4 * Math.max(conic.a, EPSILON) * (reach + 1)));
  const points: Vec2[] = [];
  for (let index = 0; index <= samples; index += 1) {
    points.push(conicPoint(conic, -range + (index / samples) * range * 2));
  }
  return [points];
}

/**
 * Distance from a world point to the conic outline. Uses local-coordinate
 * candidates plus a short parameter sweep, which keeps hit testing cheap even
 * for very large hyperbolas.
 */
export function distanceToConic(point: Vec2, conic: Conic): number {
  const relative = { x: point.x - conic.center.x, y: point.y - conic.center.y };
  const cos = Math.cos(-conic.angle);
  const sin = Math.sin(-conic.angle);
  const u = relative.x * cos - relative.y * sin;
  const v = relative.x * sin + relative.y * cos;

  const distanceAt = (t: number, branch: 1 | -1 = 1): number => {
    const sample = conicPoint(conic, t, branch);
    return Math.hypot(sample.x - point.x, sample.y - point.y);
  };

  if (conic.kind === 'ellipse') {
    const center = Math.atan2(v / Math.max(conic.b, EPSILON), u / Math.max(conic.a, EPSILON));
    let best = Number.POSITIVE_INFINITY;
    for (let index = -20; index <= 20; index += 1) {
      best = Math.min(best, distanceAt(center + (index / 20) * 0.55));
    }
    return best;
  }

  if (conic.kind === 'hyperbola') {
    const candidates = [
      Math.asinh(v / Math.max(conic.b, EPSILON)),
      Math.acosh(Math.max(1, Math.abs(u) / Math.max(conic.a, EPSILON))),
    ];
    let best = Number.POSITIVE_INFINITY;
    for (const branch of [1, -1] as const) {
      for (const candidate of candidates) {
        const start = Math.max(0, Math.abs(candidate) - 1.5);
        const end = Math.abs(candidate) + 1.5;
        for (let index = 0; index <= 40; index += 1) {
          const t = start + (index / 40) * (end - start);
          best = Math.min(best, distanceAt(t, branch));
        }
      }
    }
    return best;
  }

  const span = Math.max(1, Math.sqrt(4 * Math.max(conic.a, EPSILON) * (Math.abs(u) + 1)));
  let best = Number.POSITIVE_INFINITY;
  for (let index = -24; index <= 24; index += 1) {
    best = Math.min(best, distanceAt(v + (index / 24) * span));
  }
  return best;
}

export function pointInEllipse(point: Vec2, conic: Conic): boolean {
  if (conic.kind !== 'ellipse') return false;
  const relative = { x: point.x - conic.center.x, y: point.y - conic.center.y };
  const cos = Math.cos(-conic.angle);
  const sin = Math.sin(-conic.angle);
  const u = relative.x * cos - relative.y * sin;
  const v = relative.x * sin + relative.y * cos;
  return (u * u) / (conic.a * conic.a) + (v * v) / (conic.b * conic.b) <= 1;
}
