import type { CompiledExpression } from '../math/ast';
import { evaluateCompiled } from '../graph/sample';

export interface ImplicitDomain {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export interface ImplicitMesh {
  positions: Float32Array;
  indices: Uint32Array;
  triangles: number;
  resolution: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const TETRAHEDRA: Array<[number, number, number, number]> = [
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
  [0, 5, 1, 6],
];

const CORNERS: Array<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];

/** Extracts an isosurface with marching tetrahedra, which avoids the large cube tables. */
export function buildImplicitSurface(
  compiled: CompiledExpression,
  domain: ImplicitDomain,
  resolution: number,
  params: Record<string, number> = {},
): ImplicitMesh {
  const size = Math.max(8, Math.min(64, Math.round(resolution)));
  const count = size + 1;
  const values = new Float64Array(count * count * count);
  const coordinates = new Float64Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const t = index / size;
    coordinates[index * 3] = domain.xMin + (domain.xMax - domain.xMin) * t;
    coordinates[index * 3 + 1] = domain.yMin + (domain.yMax - domain.yMin) * t;
    coordinates[index * 3 + 2] = domain.zMin + (domain.zMax - domain.zMin) * t;
  }

  const sample = (i: number, j: number, k: number): number => values[(k * count + j) * count + i]!;

  for (let k = 0; k < count; k += 1) {
    const z = coordinates[k * 3 + 2]!;
    for (let j = 0; j < count; j += 1) {
      const y = coordinates[j * 3 + 1]!;
      for (let i = 0; i < count; i += 1) {
        const x = coordinates[i * 3]!;
        const value = evaluateCompiled(compiled, { ...params, x, y, z });
        values[(k * count + j) * count + i] =
          Number.isFinite(value) && Math.abs(value) < 1e12 ? value : Number.NaN;
      }
    }
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const vertexIds = new Map<string, number>();

  const point = (i: number, j: number, k: number): Vec3 => ({
    x: coordinates[i * 3]!,
    y: coordinates[j * 3 + 1]!,
    z: coordinates[k * 3 + 2]!,
  });

  const addVertex = (value: Vec3): number => {
    const key = `${value.x.toFixed(5)},${value.y.toFixed(5)},${value.z.toFixed(5)}`;
    const existing = vertexIds.get(key);
    if (existing !== undefined) return existing;
    const id = positions.length / 3;
    positions.push(value.x, value.z, value.y);
    vertexIds.set(key, id);
    return id;
  };

  const crossing = (a: Vec3, av: number, b: Vec3, bv: number): number => {
    const denominator = av - bv;
    const t = Math.abs(denominator) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, av / denominator));
    return addVertex({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    });
  };

  for (let k = 0; k < size; k += 1) {
    for (let j = 0; j < size; j += 1) {
      for (let i = 0; i < size; i += 1) {
        const cornerPoints = CORNERS.map(([di, dj, dk]) => point(i + di, j + dj, k + dk));
        const cornerValues = CORNERS.map(([di, dj, dk]) => sample(i + di, j + dj, k + dk));

        for (const tetra of TETRAHEDRA) {
          const points = tetra.map((index) => cornerPoints[index]!);
          const vals = tetra.map((index) => cornerValues[index]!);
          if (!vals.every((value) => Number.isFinite(value))) continue;
          const negative: number[] = [];
          const positive: number[] = [];
          vals.forEach((value, index) => {
            (value < 0 ? negative : positive).push(index);
          });
          if (negative.length === 0 || positive.length === 0) continue;

          if (negative.length === 1 || positive.length === 1) {
            const lone = negative.length === 1 ? negative[0]! : positive[0]!;
            const others = negative.length === 1 ? positive : negative;
            const a = crossing(points[lone]!, vals[lone]!, points[others[0]!]!, vals[others[0]!]!);
            const b = crossing(points[lone]!, vals[lone]!, points[others[1]!]!, vals[others[1]!]!);
            const c = crossing(points[lone]!, vals[lone]!, points[others[2]!]!, vals[others[2]!]!);
            indices.push(a, b, c);
          } else {
            const [n0, n1] = negative;
            const [p0, p1] = positive;
            const a = crossing(points[n0!]!, vals[n0!]!, points[p0!]!, vals[p0!]!);
            const b = crossing(points[n0!]!, vals[n0!]!, points[p1!]!, vals[p1!]!);
            const c = crossing(points[n1!]!, vals[n1!]!, points[p1!]!, vals[p1!]!);
            const d = crossing(points[n1!]!, vals[n1!]!, points[p0!]!, vals[p0!]!);
            indices.push(a, b, c, a, c, d);
          }
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    triangles: indices.length / 3,
    resolution: size,
  };
}
