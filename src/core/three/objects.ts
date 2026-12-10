import type { ThreeGeometryObject, ThreeGeometryType, ThreePoint, ThreeTransform } from '../document/types';
import { PALETTE } from '../document/types';

const TYPES = new Set<ThreeGeometryType>(['point', 'segment', 'line', 'vector', 'polygon']);
const TYPE_PREFIX: Record<ThreeGeometryType, string> = {
  point: 'P',
  segment: 's',
  line: 'l',
  vector: 'v',
  polygon: 'poly',
};

export function defaultThreeTransform(): ThreeTransform {
  return { translate: [0, 0, 0], rotate: [0, 0, 0], scale: 1 };
}

function finitePoint(value: unknown): ThreePoint | null {
  if (!Array.isArray(value) || value.length < 3) return null;
  const x = Number(value[0]);
  const y = Number(value[1]);
  const z = Number(value[2]);
  return [x, y, z].every((item) => Number.isFinite(item)) ? [x, y, z] : null;
}

export function normalizeThreeTransform(value: unknown): ThreeTransform {
  const raw = (value ?? {}) as Partial<ThreeTransform>;
  const translate = finitePoint(raw.translate) ?? [0, 0, 0];
  const rotate = finitePoint(raw.rotate) ?? [0, 0, 0];
  const scale = Number.isFinite(raw.scale) ? Math.min(10, Math.max(0.05, raw.scale!)) : 1;
  return { translate, rotate, scale };
}

export function normalizeThreeObject(value: unknown, index: number): ThreeGeometryObject | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<ThreeGeometryObject>;
  const type = TYPES.has(raw.type as ThreeGeometryType) ? (raw.type as ThreeGeometryType) : null;
  if (!type) return null;
  const points = Array.isArray(raw.points)
    ? raw.points
        .slice(0, 16)
        .map(finitePoint)
        .filter((point): point is ThreePoint => point !== null)
    : [];
  const minimum = type === 'point' ? 1 : type === 'polygon' ? 3 : 2;
  if (points.length < minimum) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 80) : `three_${index}`,
    type,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 24)
        : `${TYPE_PREFIX[type]}${index + 1}`,
    color:
      typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
        ? raw.color
        : (PALETTE[index % PALETTE.length] ?? PALETTE[0]),
    hidden: raw.hidden === true,
    points,
  };
}

export function nextThreeName(objects: ThreeGeometryObject[], type: ThreeGeometryType): string {
  const names = new Set(objects.map((object) => object.name));
  const prefix = TYPE_PREFIX[type];
  let index = 1;
  while (names.has(`${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

/** Applies scale, XYZ-axis rotation, then translation to a point. */
export function applyThreeTransform(point: ThreePoint, transform: ThreeTransform): ThreePoint {
  const scale = transform.scale;
  let [x, y, z] = [point[0] * scale, point[1] * scale, point[2] * scale];

  const [rx, ry, rz] = transform.rotate.map((value) => (value * Math.PI) / 180);
  if (rx) {
    const cos = Math.cos(rx);
    const sin = Math.sin(rx);
    [y, z] = [y * cos - z * sin, y * sin + z * cos];
  }
  if (ry) {
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    [x, z] = [x * cos + z * sin, -x * sin + z * cos];
  }
  if (rz) {
    const cos = Math.cos(rz);
    const sin = Math.sin(rz);
    [x, y] = [x * cos - y * sin, x * sin + y * cos];
  }

  return [x + transform.translate[0], y + transform.translate[1], z + transform.translate[2]];
}

export function triangleIndices(vertices: number): number[] {
  const indices: number[] = [];
  for (let index = 1; index < vertices - 1; index += 1) {
    indices.push(0, index, index + 1);
  }
  return indices;
}
