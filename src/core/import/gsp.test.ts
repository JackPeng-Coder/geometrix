import { describe, expect, it } from 'vitest';
import type { GeometryObject } from '../document/types';
import { importGsp } from './gsp';

type Bytes = Uint8Array<ArrayBufferLike>;

function concat(...parts: Bytes[]): Bytes {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function record(type: number, payload: Bytes = new Uint8Array()): Bytes {
  const output = new Uint8Array(8 + payload.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, payload.length, true);
  view.setUint32(4, type, true);
  output.set(payload, 8);
  return output.length % 2 === 0 ? output : concat(output, new Uint8Array([0]));
}

function styleB(hex: string): number {
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  return (red | (green << 8) | (blue << 16)) >>> 0;
}

function header(kind: number, options: { hidden?: boolean; color?: string; styleC?: number } = {}): Bytes {
  const output = new Uint8Array(28);
  const view = new DataView(output.buffer);
  view.setUint32(0, (kind | (options.hidden ? 0x10000 : 0)) >>> 0, true);
  view.setUint32(8, 0x02210004, true);
  view.setUint32(12, styleB(options.color ?? '#000000'), true);
  view.setUint32(16, options.styleC ?? 0x2039ffff, true);
  return output;
}

function group(
  kind: number,
  records: Bytes[],
  options: { hidden?: boolean; color?: string; styleC?: number } = {},
): Bytes {
  return concat(record(0x07d0, header(kind, options)), ...records, record(0x07d7));
}

function point(x: number, y: number): Bytes {
  const output = new Uint8Array(16);
  const view = new DataView(output.buffer);
  view.setFloat64(0, x, true);
  view.setFloat64(8, y, true);
  return output;
}

function label(name: string): Bytes {
  const bytes = new TextEncoder().encode(name);
  const output = new Uint8Array(24 + bytes.length);
  const view = new DataView(output.buffer);
  view.setUint16(22, bytes.length, true);
  output.set(bytes, 24);
  return output;
}

function refs(...ids: number[]): Bytes {
  const output = new Uint8Array(4 + ids.length * 4);
  const view = new DataView(output.buffer);
  view.setUint32(0, ids.length, true);
  ids.forEach((id, index) => view.setUint32(4 + index * 4, id, true));
  return output;
}

function text(content: string, x: number, y: number): Bytes {
  const prefix = new Uint8Array(16);
  const view = new DataView(prefix.buffer);
  view.setUint32(0, 0x08fc, true);
  view.setUint32(4, 32, true);
  view.setUint32(8, 4, true);
  view.setInt16(12, x, true);
  view.setInt16(14, y, true);
  return concat(prefix, new TextEncoder().encode(`<VL<T4x${content}>>`));
}

function gsp(...parts: Bytes[]): Bytes {
  return concat(new TextEncoder().encode('GSP4'), ...parts);
}

function byName(objects: GeometryObject[], name: string): GeometryObject | undefined {
  return objects.find((object) => object.name === name);
}

const sample = gsp(
  group(0, [record(0x0899, point(100, 100)), record(0x07d5, label('A'))], {
    color: '#FF0000',
  }),
  group(0, [record(0x0899, point(300, 100)), record(0x07d5, label('B'))], {
    hidden: true,
    color: '#2D5DA8',
  }),
  group(0, [record(0x0899, point(100, 300)), record(0x07d5, label('C'))], {
    color: '#00AA00',
  }),
  group(2, [record(0x07d2, refs(1, 2)), record(0x07d5, label('s'))], {
    color: '#800000',
  }),
  group(3, [record(0x07d2, refs(1, 3)), record(0x07d5, label('c'))], {
    color: '#008080',
  }),
  group(8, [record(0x07d2, refs(1, 2, 3))]),
  group(999, [record(0x07d2, refs(1))]),
);

describe('Geometer\u2019s Sketchpad .gsp import', () => {
  it('parses points, segments, circles, polygons, labels, colors, and hidden state', () => {
    const result = importGsp(sample);
    expect(result.ok).toBe(true);
    expect(result.objects).toHaveLength(6);
    expect(result.skipped).toBe(1);
    const a = byName(result.objects, 'A')!;
    const b = byName(result.objects, 'B')!;
    const c = byName(result.objects, 'C')!;
    expect(a.type).toBe('point');
    expect(a.attrs.x).toBeCloseTo(-4.03, 1);
    expect(a.attrs.y).toBeCloseTo(4.03, 1);
    expect(a.style.color).toBe('#FF0000');
    expect(a.style.label).toBe(true);
    expect(b.style.hidden).toBe(true);
    expect(b.style.color).toBe('#2D5DA8');
    expect(c.attrs.y).toBeCloseTo(-4.03, 1);
    const segment = result.objects.find((object) => object.type === 'segment')!;
    expect(segment.name).toBe('s');
    expect(segment.parents).toEqual([a.id, b.id]);
    expect(segment.style.color).toBe('#800000');
    const circle = result.objects.find((object) => object.type === 'circle')!;
    expect(circle.name).toBe('c');
    expect(circle.parents).toEqual([a.id, c.id]);
    const polygon = result.objects.find((object) => object.type === 'polygon')!;
    expect(polygon.parents).toEqual([a.id, b.id, c.id]);
    expect(polygon.style.fill).toBe(true);
    expect(result.viewport).toBeDefined();
    expect(a.attrs.x as number).toBeGreaterThan(result.viewport!.xMin);
    expect(a.attrs.y as number).toBeLessThan(result.viewport!.yMax);
  });

  it('creates dynamic midpoints, center-radius circles, and rich text', () => {
    const result = importGsp(
      gsp(
        group(0, [record(0x0899, point(0, 0)), record(0x07d5, label('A'))]),
        group(0, [record(0x0899, point(200, 0)), record(0x07d5, label('B'))]),
        group(2, [record(0x07d2, refs(1, 2)), record(0x07d5, label('s'))]),
        group(1, [record(0x07d2, refs(3)), record(0x07d5, label('M'))]),
        group(0, [record(0x08fc, text('Hello', 50, 50)), record(0x07d5, label('note'))]),
        group(0, [record(0x0899, point(0, 200)), record(0x07d5, label('O'))]),
        group(0, [record(0x0899, point(100, 200)), record(0x07d5, label('E'))]),
        group(2, [record(0x07d2, refs(6, 7))]),
        group(4, [record(0x07d2, refs(6, 8)), record(0x07d5, label('c'))]),
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.skipped).toBe(0);
    const a = byName(result.objects, 'A')!;
    const b = byName(result.objects, 'B')!;
    const midpoint = result.objects.find((object) => object.type === 'midpoint')!;
    expect(midpoint.name).toBe('M');
    expect(midpoint.parents).toEqual([a.id, b.id]);
    const textObject = result.objects.find((object) => object.type === 'text')!;
    expect(textObject.name).toBe('note');
    expect(textObject.attrs.text).toBe('Hello');
    const circle = result.objects.find((object) => object.type === 'circle')!;
    expect(circle.name).toBe('c');
    expect(circle.parents).toHaveLength(2);
    const radiusPoint = result.objects.find((object) => object.id === circle.parents[1])!;
    expect(radiusPoint.type).toBe('point');
    expect(radiusPoint.style.hidden).toBe(true);
    expect(radiusPoint.style.label).toBe(false);
  });

  it('avoids existing names and reports invalid references', () => {
    const existing: GeometryObject[] = [
      {
        id: 'old',
        type: 'point',
        name: 'A',
        parents: [],
        attrs: { x: 0, y: 0 },
        style: { color: '#2D5DA8', hidden: false, label: true, fill: false, width: 2 },
      },
    ];
    const result = importGsp(
      gsp(
        group(0, [record(0x0899, point(10, 10)), record(0x07d5, label('A'))]),
        group(2, [record(0x07d2, refs(99))]),
        group(999, [record(0x07d2, refs(1))]),
      ),
      existing,
    );
    expect(result.ok).toBe(true);
    expect(byName(result.objects, 'A2')?.type).toBe('point');
    expect(result.skipped).toBe(2);
  });

  it('maps lines, rays, arcs, angles, and constructed lines', () => {
    const result = importGsp(
      gsp(
        group(0, [record(0x0899, point(0, 0)), record(0x07d5, label('A'))]),
        group(0, [record(0x0899, point(100, 0)), record(0x07d5, label('B'))]),
        group(0, [record(0x0899, point(100, 100)), record(0x07d5, label('C'))]),
        group(2, [record(0x07d2, refs(1, 2)), record(0x07d5, label('s'))]),
        group(63, [record(0x07d2, refs(1, 2)), record(0x07d5, label('l'))]),
        group(64, [record(0x07d2, refs(1, 3)), record(0x07d5, label('r'))]),
        group(81, [record(0x07d2, refs(1, 2, 3)), record(0x07d5, label('a'))]),
        group(113, [record(0x07d2, refs(1, 2, 3)), record(0x07d5, label('90'))]),
        group(5, [record(0x07d2, refs(3, 5))]),
        group(6, [record(0x07d2, refs(3, 5))]),
        group(7, [record(0x07d2, refs(1, 2, 3))]),
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.skipped).toBe(0);
    expect(result.objects.filter((object) => object.type === 'segment')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'line')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'ray')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'arc')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'angle')).toHaveLength(1);
    const line = result.objects.find((object) => object.type === 'line')!;
    const perpendicular = result.objects.find((object) => object.type === 'perpendicular')!;
    const parallel = result.objects.find((object) => object.type === 'parallel')!;
    const bisector = result.objects.find((object) => object.type === 'angleBisector')!;
    const c = byName(result.objects, 'C')!;
    expect(perpendicular.parents).toEqual([line.id, c.id]);
    expect(parallel.parents).toEqual([line.id, c.id]);
    expect(bisector.parents).toHaveLength(3);
  });

  it('accepts odd-length padded records', () => {
    const result = importGsp(
      gsp(
        record(0x1111, new Uint8Array([1, 2, 3])),
        group(0, [record(0x0899, point(0, 0)), record(0x07d5, label('P'))]),
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.objects).toHaveLength(1);
  });

  it('rejects invalid, truncated, empty, and unsupported files', () => {
    expect(importGsp(new Uint8Array([1, 2, 3, 4])).ok).toBe(false);
    expect(importGsp(gsp()).ok).toBe(false);
    expect(importGsp(gsp(group(999, [record(0x07d2, refs(1))]))).ok).toBe(false);
    const truncated = concat(
      new TextEncoder().encode('GSP4'),
      new Uint8Array([100, 0, 0, 0, 0x11, 0x11, 0, 0]),
      new Uint8Array([1, 2, 3, 4]),
    );
    expect(importGsp(truncated).ok).toBe(false);
    expect(importGsp(concat(gsp(group(0, [record(0x0899, point(0, 0))])), new Uint8Array([9]))).ok).toBe(
      false,
    );
  });
});
