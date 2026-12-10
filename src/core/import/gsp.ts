import type { GeometryObject, ViewportState } from '../document/types';
import { createGeometryObject, DEFAULT_GEOMETRY_VIEWPORT } from '../document/defaults';

export interface GspImportResult {
  ok: boolean;
  objects: GeometryObject[];
  skipped: number;
  viewport?: ViewportState;
  error?: string;
}

interface GspRecord {
  type: number;
  payload: Uint8Array;
}

interface GspGroup {
  ordinal: number;
  kind: number;
  hidden: boolean;
  styleB: number;
  records: GspRecord[];
  terminated: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface WorldTransform {
  toWorld(point: Point): Point;
  viewport: ViewportState;
}

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_RECORDS = 100_000;
const MAX_GROUPS = 1_000;
const MAX_OBJECTS = 500;
const MAX_COORDINATE = 1e6;
const MAX_REFS = 64;

const POINT_KINDS = new Set([0, 1, 9, 11, 12, 13, 14, 15, 17, 21, 26, 29, 35, 67, 69, 94, 95, 97, 102, 123]);
const SHAPE_KINDS = new Set([2, 3, 4, 5, 6, 7, 8, 34, 63, 64, 81, 113]);
const TEXT_KINDS = new Set([0, 73]);

class GspError extends Error {}

function fail(message: string): never {
  throw new GspError(message);
}

function readU16(data: Uint8Array, offset: number): number {
  return data[offset]! | (data[offset + 1]! << 8);
}

function readI16(data: Uint8Array, offset: number): number {
  const value = readU16(data, offset);
  return value >= 0x8000 ? value - 0x10000 : value;
}

function readU32(data: Uint8Array, offset: number): number {
  return (
    (data[offset]! | (data[offset + 1]! << 8) | (data[offset + 2]! << 16) | (data[offset + 3]! << 24)) >>> 0
  );
}

function readF64(data: Uint8Array, offset: number): number {
  const view = new DataView(data.buffer, data.byteOffset + offset, 8);
  return view.getFloat64(0, true);
}

function stripControls(value: string): string {
  let output = '';
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code >= 0x20 || char === '\n' || char === '\t') output += char;
  }
  return output;
}

function finiteCoordinate(value: number): number | null {
  return Number.isFinite(value) && Math.abs(value) <= MAX_COORDINATE ? value : null;
}

function parseRecords(data: Uint8Array): GspRecord[] {
  if (data.length < 12) fail('The .gsp file is too small.');
  if (data.length > MAX_BYTES) fail('The .gsp file is too large.');
  if (data[0] !== 0x47 || data[1] !== 0x53 || data[2] !== 0x50 || data[3] !== 0x34) {
    fail('Not a Geometer\u2019s Sketchpad file.');
  }
  const records: GspRecord[] = [];
  let offset = 4;
  while (offset + 8 <= data.length) {
    if (records.length >= MAX_RECORDS) fail('The .gsp file has too many records.');
    const length = readU32(data, offset);
    const type = readU32(data, offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (length > MAX_BYTES || end > data.length) fail('The .gsp file is truncated.');
    records.push({ type, payload: data.subarray(start, end) });
    offset = end % 2 === 0 ? end : end + 1;
  }
  if (offset < data.length) {
    for (let index = offset; index < data.length; index += 1) {
      if (data[index] !== 0) fail('The .gsp file has trailing data.');
    }
  }
  if (!records.length) fail('The .gsp file has no records.');
  return records;
}

function parseGroups(records: GspRecord[]): GspGroup[] {
  const groups: GspGroup[] = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index]!;
    if (record.type !== 0x07d0) continue;
    if (record.payload.length !== 0x10 && record.payload.length !== 0x1c) continue;
    if (groups.length >= MAX_GROUPS) fail('The .gsp file has too many objects.');
    const classId = readU32(record.payload, 0);
    const group: GspGroup = {
      ordinal: groups.length + 1,
      kind: classId & 0xffff,
      hidden: (classId & 0x10000) !== 0,
      styleB: readU32(record.payload, 12),
      records: [],
      terminated: false,
    };
    for (let cursor = index + 1; cursor < records.length; cursor += 1) {
      const child = records[cursor]!;
      if (child.type === 0x07d0) break;
      group.records.push(child);
      if (child.type === 0x07d7) {
        group.terminated = true;
        index = cursor;
        break;
      }
    }
    groups.push(group);
  }
  return groups;
}

function firstRecord(group: GspGroup, type: number): GspRecord | undefined {
  return group.records.find((record) => record.type === type);
}

function directPoint(group: GspGroup): Point | null {
  const record = firstRecord(group, 0x0899);
  if (!record || record.payload.length !== 16) return null;
  const x = finiteCoordinate(readF64(record.payload, 0));
  const y = finiteCoordinate(readF64(record.payload, 8));
  return x === null || y === null ? null : { x, y };
}

function textRecord(group: GspGroup): GspRecord | undefined {
  return firstRecord(group, 0x08fc);
}

function refsOf(group: GspGroup): number[] | null {
  for (const record of group.records) {
    if (record.type !== 0x07d2 && record.type !== 0x07d3) continue;
    const payload = record.payload;
    if (payload.length < 4 || payload.length % 4 !== 0) return null;
    const count = readU32(payload, 0);
    if (count > MAX_REFS || payload.length !== (count + 1) * 4) return null;
    const refs: number[] = [];
    for (let index = 0; index < count; index += 1) refs.push(readU32(payload, 4 + index * 4));
    return refs;
  }
  return null;
}

function labelOf(group: GspGroup): string | null {
  const record = firstRecord(group, 0x07d5);
  if (!record || record.payload.length < 24) return null;
  const length = readU16(record.payload, 22);
  if (!length || 24 + length > record.payload.length) return null;
  let label = new TextDecoder('utf-8', { fatal: false }).decode(record.payload.subarray(24, 24 + length));
  label = stripControls(label).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return label || null;
}

function textAnchor(group: GspGroup): Point | null {
  const marker = firstRecord(group, 0x0907);
  if (marker && marker.payload.length >= 16 && readU32(marker.payload, 0) === 0x08fc) {
    const x = finiteCoordinate(readI16(marker.payload, 12));
    const y = finiteCoordinate(readI16(marker.payload, 14));
    if (x !== null && y !== null) return { x, y };
  }
  const text = textRecord(group);
  if (text && text.payload.length >= 16) {
    const x = finiteCoordinate(readI16(text.payload, 12));
    const y = finiteCoordinate(readI16(text.payload, 14));
    if (x !== null && y !== null) return { x, y };
  }
  return null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code) || 0));
}

function decodeText(payload: Uint8Array): string | null {
  let raw = new TextDecoder('utf-8', { fatal: false }).decode(payload);
  const markupStart = raw.indexOf('<');
  if (markupStart >= 0) {
    raw = raw.slice(markupStart).replace(/\0+$/g, '');
    const parts: string[] = [];
    const token = /<([A-Za-z][0-9A-Za-z]*)x([^<>]*)>/g;
    let match: RegExpExecArray | null;
    while ((match = token.exec(raw))) {
      const tag = match[1]!;
      if (!tag.startsWith('T') && !tag.startsWith('S') && !tag.startsWith('D')) continue;
      const value = stripControls(decodeEntities(match[2]!)).trim();
      if (value) parts.push(value);
    }
    if (parts.length) return parts.join('\n').slice(0, 200);
    const stripped = raw
      .replace(/<[^>]*>/g, '')
      .split('\0')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    return stripped ? stripped.slice(0, 200) : null;
  }
  if (payload.length >= 4 && payload.length % 2 === 0) {
    let zeros = 0;
    for (let index = 1; index < payload.length; index += 2) {
      if (payload[index] === 0) zeros += 1;
    }
    if (zeros > payload.length / 4) {
      raw = new TextDecoder('utf-16le', { fatal: false }).decode(payload);
    }
  }
  raw = raw.split('\0').join('').replace(/\s+/g, ' ').trim();
  return raw ? raw.slice(0, 200) : null;
}

function colorOf(group: GspGroup): string {
  const red = group.styleB & 0xff;
  const green = (group.styleB >>> 8) & 0xff;
  const blue = (group.styleB >>> 16) & 0xff;
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function safeLabel(label: string | null, fallback: string): string {
  if (!label) return fallback;
  const cleaned = label
    .replace(/[\\/{}[\]]/g, '')
    .trim()
    .slice(0, 24);
  return cleaned || fallback;
}

function uniqueName(base: string, used: Set<string>): string {
  const cleaned = base.slice(0, 24) || 'G';
  if (!used.has(cleaned)) {
    used.add(cleaned);
    return cleaned;
  }
  let index = 2;
  while (used.has(`${cleaned}${index}`)) index += 1;
  const name = `${cleaned}${index}`;
  used.add(name);
  return name;
}

function midpointOf(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function reflectPoint(point: Point, a: Point, b: Point): Point | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 1e-12) return null;
  const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
  const projection = { x: a.x + t * dx, y: a.y + t * dy };
  return { x: projection.x * 2 - point.x, y: projection.y * 2 - point.y };
}

function boundsTransform(points: Point[]): WorldTransform {
  if (!points.length) {
    return {
      toWorld: (point) => point,
      viewport: { ...DEFAULT_GEOMETRY_VIEWPORT },
    };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const padX = Math.max(spanX * 0.12, 12);
  const padY = Math.max(spanY * 0.12, 12);
  const scale = Math.min(16 / (spanX + padX * 2), 10 / (spanY + padY * 2));
  const width = (spanX + padX * 2) * scale;
  const height = (spanY + padY * 2) * scale;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    toWorld: (point) => ({ x: (point.x - centerX) * scale, y: (centerY - point.y) * scale }),
    viewport: {
      xMin: -width / 2,
      xMax: width / 2,
      yMin: -height / 2,
      yMax: height / 2,
    },
  };
}

/** Imports supported objects from a native Geometer's Sketchpad .gsp file. */
export function importGsp(data: Uint8Array, existing: GeometryObject[] = []): GspImportResult {
  try {
    return parseAndImport(data, existing);
  } catch (error) {
    return {
      ok: false,
      objects: [],
      skipped: 0,
      error: error instanceof GspError ? error.message : 'Could not parse the .gsp file.',
    };
  }
}

function parseAndImport(data: Uint8Array, existing: GeometryObject[]): GspImportResult {
  const records = parseRecords(data);
  const groups = parseGroups(records);
  if (!groups.length) fail('The .gsp file has no object groups.');

  const usedNames = new Set(existing.map((object) => object.name));
  const objects: GeometryObject[] = [];
  const groupObject = new Map<number, GeometryObject>();
  const handled = new Set<number>();
  const rawPoints: Point[] = [];
  const pointMemo = new Map<number, Point | null>();
  const pointVisiting = new Set<number>();
  const colorIndex = () => existing.length + objects.length;

  const groupByRef = (ref: number): GspGroup | null => {
    if (ref < 1 || ref > groups.length) return null;
    return groups[ref - 1] ?? null;
  };

  const pointOfGroup = (group: GspGroup): Point | null => {
    const cached = pointMemo.get(group.ordinal);
    if (cached !== undefined) return cached;
    if (pointVisiting.has(group.ordinal)) return null;
    pointVisiting.add(group.ordinal);
    let point = directPoint(group);
    if (!point) {
      const refs = refsOf(group);
      if (group.kind === 1 && refs?.length) {
        const anchors: Point[] = [];
        for (const ref of refs) {
          const parent = groupByRef(ref);
          if (!parent) continue;
          if (parent.kind === 2) {
            const segmentRefs = refsOf(parent);
            if (segmentRefs?.length === 2) {
              const a = groupByRef(segmentRefs[0]!);
              const b = groupByRef(segmentRefs[1]!);
              const pa = a ? pointOfGroup(a) : null;
              const pb = b ? pointOfGroup(b) : null;
              if (pa && pb) anchors.push(midpointOf(pa, pb));
            }
          } else {
            const parentPoint = pointOfGroup(parent);
            if (parentPoint) anchors.push(parentPoint);
          }
        }
        if (anchors.length) {
          point = {
            x: anchors.reduce((sum, value) => sum + value.x, 0) / anchors.length,
            y: anchors.reduce((sum, value) => sum + value.y, 0) / anchors.length,
          };
        }
      } else if (group.kind === 34 && refs?.length === 2) {
        const source = groupByRef(refs[0]!);
        const mirror = groupByRef(refs[1]!);
        const sourcePoint = source ? pointOfGroup(source) : null;
        const mirrorRefs = mirror ? refsOf(mirror) : null;
        if (sourcePoint && mirrorRefs?.length === 2) {
          const a = groupByRef(mirrorRefs[0]!);
          const b = groupByRef(mirrorRefs[1]!);
          const pa = a ? pointOfGroup(a) : null;
          const pb = b ? pointOfGroup(b) : null;
          point = pa && pb ? reflectPoint(sourcePoint, pa, pb) : null;
        }
      }
    }
    pointMemo.set(group.ordinal, point);
    pointVisiting.delete(group.ordinal);
    return point;
  };

  for (const group of groups) {
    const point = pointOfGroup(group);
    if (point) rawPoints.push(point);
    else {
      const anchor = textAnchor(group);
      if (anchor) rawPoints.push(anchor);
    }
  }
  const transform = boundsTransform(rawPoints);
  const isTextGroup = (group: GspGroup) => Boolean(textRecord(group)) && !directPoint(group);

  const styleFor = (type: GeometryObject['type'], group: GspGroup, label: string | null) => ({
    color: colorOf(group),
    hidden: group.hidden,
    label: (type === 'point' || type === 'midpoint') && label !== null,
    fill:
      type === 'polygon' ||
      type === 'circle' ||
      type === 'arc' ||
      type === 'sector' ||
      type === 'circularSegment',
    width: 2,
  });

  const addObject = (object: GeometryObject, group: GspGroup): GeometryObject | null => {
    if (objects.length >= MAX_OBJECTS) return null;
    objects.push(object);
    groupObject.set(group.ordinal, object);
    handled.add(group.ordinal);
    return object;
  };

  const addPoint = (group: GspGroup, point: Point, name: string): GeometryObject | null => {
    const world = transform.toWorld(point);
    const label = labelOf(group);
    const object = createGeometryObject('point', name, [], { x: world.x, y: world.y }, colorIndex(), {
      style: styleFor('point', group, label),
    });
    return addObject(object, group);
  };

  let pointCounter = 0;
  const nextPointName = (group: GspGroup) => {
    pointCounter += 1;
    return uniqueName(safeLabel(labelOf(group), `P${pointCounter}`), usedNames);
  };

  // Create point objects first so shapes can reference stable ids.
  for (const group of groups) {
    if (SHAPE_KINDS.has(group.kind) || isTextGroup(group)) continue;
    if (!POINT_KINDS.has(group.kind) && group.kind !== 16 && group.kind !== 27 && group.kind !== 30) {
      continue;
    }
    const point = pointOfGroup(group);
    if (!point) continue;
    if (group.kind === 1) {
      const refs = refsOf(group);
      const parentRefs =
        refs?.length === 1 && groupByRef(refs[0]!)?.kind === 2 ? refsOf(groupByRef(refs[0]!)!) : refs;
      const parents =
        parentRefs
          ?.map((ref) => groupByRef(ref))
          .filter((parent): parent is GspGroup => parent !== null)
          .map((parent) => groupObject.get(parent.ordinal))
          .filter((object): object is GeometryObject => object !== undefined) ?? [];
      if (parents.length === 2) {
        const label = labelOf(group);
        const object = createGeometryObject(
          'midpoint',
          nextPointName(group),
          [parents[0]!.id, parents[1]!.id],
          {},
          colorIndex(),
          { style: styleFor('midpoint', group, label) },
        );
        addObject(object, group);
        continue;
      }
    }
    addPoint(group, point, nextPointName(group));
  }

  let shapeCounter = 0;
  const nextShapeName = (group: GspGroup, prefix: string) => {
    shapeCounter += 1;
    return uniqueName(safeLabel(labelOf(group), `${prefix}${shapeCounter}`), usedNames);
  };

  const parentPointIds = (refs: number[] | null): string[] | null => {
    if (!refs?.length) return null;
    const ids: string[] = [];
    for (const ref of refs) {
      const parent = groupByRef(ref);
      const object = parent ? groupObject.get(parent.ordinal) : undefined;
      if (!object || (object.type !== 'point' && object.type !== 'midpoint')) return null;
      ids.push(object.id);
    }
    return ids;
  };

  const addShape = (
    group: GspGroup,
    type: GeometryObject['type'],
    parents: string[],
    prefix: string,
  ): GeometryObject | null => {
    const label = labelOf(group);
    const object = createGeometryObject(type, nextShapeName(group, prefix), parents, {}, colorIndex(), {
      style: styleFor(type, group, label),
    });
    return addObject(object, group);
  };

  for (const group of groups) {
    if (handled.has(group.ordinal) || isTextGroup(group)) continue;
    const refs = refsOf(group);
    if (!refs) continue;
    if (group.kind === 2 || group.kind === 63 || group.kind === 64) {
      const parents = parentPointIds(refs.slice(0, 2));
      if (!parents || parents.length < 2) continue;
      const type = group.kind === 2 ? 'segment' : group.kind === 63 ? 'line' : 'ray';
      addShape(group, type, parents, type === 'segment' ? 's' : type === 'line' ? 'l' : 'r');
      continue;
    }
    if (group.kind === 3 && refs.length >= 2) {
      const parents = parentPointIds(refs.slice(0, 2));
      if (!parents || parents.length < 2) continue;
      addShape(group, 'circle', parents, 'c');
      continue;
    }
    if (group.kind === 4 && refs.length >= 2) {
      const centerGroup = groupByRef(refs[0]!);
      const segmentGroup = groupByRef(refs[1]!);
      const centerObject = centerGroup ? groupObject.get(centerGroup.ordinal) : undefined;
      const centerPoint = centerGroup ? pointOfGroup(centerGroup) : null;
      const segmentRefs = segmentGroup ? refsOf(segmentGroup) : null;
      if (!centerObject || !centerPoint || !segmentRefs || segmentRefs.length < 2) continue;
      const a = groupByRef(segmentRefs[0]!);
      const b = groupByRef(segmentRefs[1]!);
      const pa = a ? pointOfGroup(a) : null;
      const pb = b ? pointOfGroup(b) : null;
      if (!pa || !pb) continue;
      const worldA = transform.toWorld(pa);
      const worldB = transform.toWorld(pb);
      const radius = Math.hypot(worldB.x - worldA.x, worldB.y - worldA.y);
      if (radius <= 1e-9 || objects.length >= MAX_OBJECTS - 1) continue;
      const centerWorld = transform.toWorld(centerPoint);
      const circleName = nextShapeName(group, 'c');
      const radiusPoint = createGeometryObject(
        'point',
        uniqueName(`${circleName}_r`, usedNames),
        [],
        { x: centerWorld.x + radius, y: centerWorld.y },
        colorIndex(),
        {
          style: {
            color: colorOf(group),
            hidden: true,
            label: false,
            fill: false,
            width: 2,
          },
        },
      );
      objects.push(radiusPoint);
      const circle = createGeometryObject(
        'circle',
        circleName,
        [centerObject.id, radiusPoint.id],
        {},
        colorIndex(),
        { style: styleFor('circle', group, labelOf(group)) },
      );
      addObject(circle, group);
      continue;
    }
    if (group.kind === 8 && refs.length >= 3) {
      const parents = parentPointIds(refs);
      if (!parents || parents.length < 3) continue;
      addShape(group, 'polygon', parents, 'poly');
      continue;
    }
    if (group.kind === 81 && refs.length >= 3) {
      const parents = parentPointIds(refs.slice(0, 3));
      if (!parents || parents.length < 3) continue;
      addShape(group, 'arc', parents, 'arc');
      continue;
    }
    if (group.kind === 113 && refs.length >= 3) {
      const parents = parentPointIds(refs.slice(0, 3));
      if (!parents || parents.length < 3) continue;
      addShape(group, 'angle', parents, 'ang');
      continue;
    }
    if (group.kind === 5 || group.kind === 6) {
      const pointGroup = groupByRef(refs[0]!);
      const lineGroup = groupByRef(refs[1]!);
      const pointObject = pointGroup ? groupObject.get(pointGroup.ordinal) : undefined;
      const lineObject = lineGroup ? groupObject.get(lineGroup.ordinal) : undefined;
      if (!pointObject || !lineObject || pointObject.type !== 'point') continue;
      if (
        ![
          'segment',
          'line',
          'ray',
          'perpendicular',
          'parallel',
          'perpendicularBisector',
          'angleBisector',
        ].includes(lineObject.type)
      ) {
        continue;
      }
      addShape(
        group,
        group.kind === 5 ? 'perpendicular' : 'parallel',
        [lineObject.id, pointObject.id],
        group.kind === 5 ? 'perp' : 'para',
      );
      continue;
    }
    if (group.kind === 7 && refs.length >= 3) {
      const parents = parentPointIds(refs.slice(0, 3));
      if (!parents || parents.length < 3) continue;
      addShape(group, 'angleBisector', parents, 'bis');
      continue;
    }
    if (group.kind === 34 && refs.length >= 2) {
      const source = groupByRef(refs[0]!);
      const mirror = groupByRef(refs[1]!);
      const sourceObject = source ? groupObject.get(source.ordinal) : undefined;
      const mirrorObject = mirror ? groupObject.get(mirror.ordinal) : undefined;
      if (!sourceObject || !mirrorObject) continue;
      if (
        ![
          'segment',
          'line',
          'ray',
          'perpendicular',
          'parallel',
          'perpendicularBisector',
          'angleBisector',
        ].includes(mirrorObject.type)
      ) {
        continue;
      }
      addShape(group, 'reflection', [sourceObject.id, mirrorObject.id], 'ref');
      continue;
    }
  }

  let textCounter = 0;
  for (const group of groups) {
    if (handled.has(group.ordinal)) continue;
    const record = textRecord(group);
    if (!record || !TEXT_KINDS.has(group.kind)) continue;
    const content = decodeText(record.payload);
    const anchor = textAnchor(group);
    if (!content || !anchor || objects.length >= MAX_OBJECTS) continue;
    textCounter += 1;
    const world = transform.toWorld(anchor);
    const object = createGeometryObject(
      'text',
      uniqueName(safeLabel(labelOf(group), `text${textCounter}`), usedNames),
      [],
      { x: world.x, y: world.y, text: content, size: 14 },
      colorIndex(),
      {
        style: {
          color: colorOf(group),
          hidden: group.hidden,
          label: false,
          fill: false,
          width: 2,
        },
      },
    );
    addObject(object, group);
  }

  let skipped = 0;
  for (const group of groups) {
    if (!handled.has(group.ordinal) || !group.terminated) skipped += 1;
  }

  if (!objects.length) {
    return {
      ok: false,
      objects: [],
      skipped,
      error: 'The .gsp file has no supported objects.',
    };
  }
  return { ok: true, objects, skipped, viewport: transform.viewport };
}
