export interface ExportMesh {
  name: string;
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

function triangleNormal(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
): [number, number, number] {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz);
  return length < 1e-12 ? [0, 0, 0] : [nx / length, ny / length, nz / length];
}

function num(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6).replace(/\.?0+$/, '') : '0';
}

function safeName(name: string, fallback: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_.-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || fallback
  );
}

export function countTriangles(meshes: ExportMesh[]): number {
  return meshes.reduce((total, mesh) => total + Math.floor(mesh.indices.length / 3), 0);
}

/** Serializes indexed triangle meshes as ASCII STL. */
export function meshesToStl(meshes: ExportMesh[], title = 'Geometrix'): string {
  const lines = [`solid ${safeName(title, 'Geometrix')}`];
  for (const mesh of meshes) {
    for (let index = 0; index + 2 < mesh.indices.length; index += 3) {
      const a = mesh.indices[index]! * 3;
      const b = mesh.indices[index + 1]! * 3;
      const c = mesh.indices[index + 2]! * 3;
      const ax = mesh.positions[a] ?? 0;
      const ay = mesh.positions[a + 1] ?? 0;
      const az = mesh.positions[a + 2] ?? 0;
      const bx = mesh.positions[b] ?? 0;
      const by = mesh.positions[b + 1] ?? 0;
      const bz = mesh.positions[b + 2] ?? 0;
      const cx = mesh.positions[c] ?? 0;
      const cy = mesh.positions[c + 1] ?? 0;
      const cz = mesh.positions[c + 2] ?? 0;
      const [nx, ny, nz] = triangleNormal(ax, ay, az, bx, by, bz, cx, cy, cz);
      lines.push(
        `facet normal ${num(nx)} ${num(ny)} ${num(nz)}`,
        '  outer loop',
        `    vertex ${num(ax)} ${num(ay)} ${num(az)}`,
        `    vertex ${num(bx)} ${num(by)} ${num(bz)}`,
        `    vertex ${num(cx)} ${num(cy)} ${num(cz)}`,
        '  endloop',
        'endfacet',
      );
    }
  }
  lines.push(`endsolid ${safeName(title, 'Geometrix')}`);
  return `${lines.join('\n')}\n`;
}

/** Serializes indexed triangle meshes as Wavefront OBJ with named groups. */
export function meshesToObj(meshes: ExportMesh[], title = 'Geometrix'): string {
  const lines = [`# ${title}`, `o ${safeName(title, 'Geometrix')}`];
  let offset = 1;
  meshes.forEach((mesh, meshIndex) => {
    lines.push(`g ${safeName(mesh.name, `mesh_${meshIndex + 1}`)}`);
    for (let index = 0; index + 2 < mesh.positions.length; index += 3) {
      lines.push(
        `v ${num(mesh.positions[index] ?? 0)} ${num(mesh.positions[index + 1] ?? 0)} ${num(
          mesh.positions[index + 2] ?? 0,
        )}`,
      );
    }
    for (let index = 0; index + 2 < mesh.indices.length; index += 3) {
      lines.push(
        `f ${mesh.indices[index]! + offset} ${mesh.indices[index + 1]! + offset} ${
          mesh.indices[index + 2]! + offset
        }`,
      );
    }
    offset += Math.floor(mesh.positions.length / 3);
  });
  return `${lines.join('\n')}\n`;
}
