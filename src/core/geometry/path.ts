import type { Vec2 } from './types';

const MAX_TRACE_POINTS = 600;

export function parsePath(source: unknown): Vec2[] {
  if (typeof source !== 'string' || !source.trim()) return [];
  const points: Vec2[] = [];
  for (const entry of source.split(';')) {
    const [rawX, rawY] = entry.split(',');
    const x = Number(rawX);
    const y = Number(rawY);
    if (Number.isFinite(x) && Number.isFinite(y)) points.push({ x, y });
  }
  return points;
}

export function formatPath(points: Vec2[]): string {
  return points.map((point) => `${point.x.toFixed(5)},${point.y.toFixed(5)}`).join(';');
}

/** Appends a point to a trace path, dropping the oldest points past the cap. */
export function appendTracePath(source: unknown, point: Vec2, max = MAX_TRACE_POINTS): string {
  const points = parsePath(source);
  const last = points[points.length - 1];
  if (last && Math.hypot(last.x - point.x, last.y - point.y) < 1e-4) return formatPath(points);
  points.push(point);
  if (points.length > max) points.splice(0, points.length - max);
  return formatPath(points);
}
