import { strFromU8, unzipSync } from 'fflate';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { GeometryObject } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import { normalizeImportedExpression } from '../graph/import';
import { detectExpression } from '../graph/detect';

export interface GgbImportResult {
  ok: boolean;
  objects: GeometryObject[];
  graphSources: string[];
  title?: string;
  skipped: number;
  error?: string;
}

const MAX_ZIP_BYTES = 25 * 1024 * 1024;
const MAX_XML_BYTES = 20 * 1024 * 1024;
const MAX_OBJECTS = 500;
const MAX_GRAPH_SOURCES = 100;
const POINT_TYPES = new Set([
  'point',
  'midpoint',
  'intersection',
  'extremum',
  'root',
  'glider',
  'corner',
  'focus',
  'center',
  'vertex',
  'pointinregion',
  'pointonobject',
]);

interface XmlNode {
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function numberValue(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) <= 1e6 ? parsed : null;
}

function attr(node: unknown, key: string): unknown {
  return isRecord(node) ? node[key] : undefined;
}

function colorOf(element: XmlNode): string | undefined {
  const raw = element.objColor ?? element.color;
  if (!isRecord(raw)) return undefined;
  const r = numberValue(raw.r);
  const g = numberValue(raw.g);
  const b = numberValue(raw.b);
  if (r === null || g === null || b === null) return undefined;
  const channel = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

function coordsOf(node: unknown): { x: number; y: number } | null {
  if (!isRecord(node)) return null;
  const x = numberValue(node.x);
  const y = numberValue(node.y);
  const z = numberValue(node.z ?? 1);
  if (x === null || y === null || z === null || Math.abs(z) < 1e-12) return null;
  return { x: x / z, y: y / z };
}

function safeLabel(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const cleaned = raw.replace(/[^A-Za-z0-9_]/g, '').slice(0, 12);
  return cleaned || fallback;
}

function uniqueName(base: string, used: Set<string>): string {
  const cleaned = base.slice(0, 16) || 'G';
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

function styleFor(object: GeometryObject, element: XmlNode): GeometryObject {
  const color = colorOf(element);
  const visible = element.visible;
  object.style = {
    ...object.style,
    ...(color ? { color } : {}),
    hidden: visible === false || visible === 'false',
  };
  return object;
}

/** Imports supported objects from a GeoGebra .ggb ZIP. */
export function importGgb(data: Uint8Array, existing: GeometryObject[] = []): GgbImportResult {
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) {
    return { ok: false, objects: [], graphSources: [], skipped: 0, error: 'Not a GeoGebra ZIP file.' };
  }
  if (data.length > MAX_ZIP_BYTES) {
    return { ok: false, objects: [], graphSources: [], skipped: 0, error: 'The .ggb file is too large.' };
  }
  let entries: Record<string, Uint8Array>;
  try {
    let seen = 0;
    entries = unzipSync(data, {
      filter: (file) => {
        seen += 1;
        return (
          seen <= 100 &&
          file.name.toLowerCase().endsWith('geogebra.xml') &&
          file.originalSize <= MAX_XML_BYTES
        );
      },
    });
  } catch {
    return { ok: false, objects: [], graphSources: [], skipped: 0, error: 'The .ggb archive is corrupt.' };
  }
  const xmlEntry = Object.entries(entries).find(([name]) => name.toLowerCase().endsWith('geogebra.xml'));
  if (!xmlEntry) {
    return {
      ok: false,
      objects: [],
      graphSources: [],
      skipped: 0,
      error: 'The .ggb archive has no geogebra.xml.',
    };
  }
  if (xmlEntry[1].length > MAX_XML_BYTES) {
    return { ok: false, objects: [], graphSources: [], skipped: 0, error: 'geogebra.xml is too large.' };
  }
  const xml = strFromU8(xmlEntry[1]);
  const validity = XMLValidator.validate(xml);
  if (validity !== true) {
    return {
      ok: false,
      objects: [],
      graphSources: [],
      skipped: 0,
      error: `Invalid geogebra.xml: ${validity.err.msg}`,
    };
  }
  let parsed: unknown;
  try {
    parsed = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      allowBooleanAttributes: true,
      parseAttributeValue: false,
      parseTagValue: false,
      trimValues: true,
    }).parse(xml);
  } catch {
    return { ok: false, objects: [], graphSources: [], skipped: 0, error: 'Could not parse geogebra.xml.' };
  }
  if (!isRecord(parsed)) {
    return {
      ok: false,
      objects: [],
      graphSources: [],
      skipped: 0,
      error: 'geogebra.xml has no root object.',
    };
  }
  const geogebra = isRecord(parsed.geogebra) ? parsed.geogebra : parsed;
  const construction = isRecord(geogebra.construction) ? geogebra.construction : null;
  if (!construction) {
    return {
      ok: false,
      objects: [],
      graphSources: [],
      skipped: 0,
      error: 'geogebra.xml has no construction.',
    };
  }
  const title =
    typeof construction.title === 'string' && construction.title.trim()
      ? construction.title.trim().slice(0, 120)
      : undefined;

  const objects: GeometryObject[] = [];
  const graphSources: string[] = [];
  const usedNames = new Set(existing.map((object) => object.name));
  let skipped = 0;

  const addPoint = (label: string, coords: { x: number; y: number }, element?: XmlNode) => {
    if (objects.length >= MAX_OBJECTS) return null;
    const object = createGeometryObject(
      'point',
      uniqueName(safeLabel(label, 'P'), usedNames),
      [],
      { x: coords.x, y: coords.y },
      existing.length + objects.length,
    );
    objects.push(element ? styleFor(object, element) : object);
    return object;
  };
  const addGraphSource = (source: string) => {
    if (graphSources.length >= MAX_GRAPH_SOURCES) return;
    const normalized = normalizeImportedExpression(source);
    if (!normalized) return;
    const detected = detectExpression(normalized);
    if (detected.kind === 'empty' || detected.kind === 'invalid') return;
    if (!graphSources.includes(normalized)) graphSources.push(normalized);
  };
  const shapePoints = (element: XmlNode, keys: string[]): Array<{ x: number; y: number }> => {
    const points: Array<{ x: number; y: number }> = [];
    for (const key of keys) {
      for (const raw of asArray(element[key])) {
        const coords = coordsOf(raw);
        if (coords) points.push(coords);
      }
    }
    return points;
  };

  for (const raw of asArray(construction.element)) {
    if (!isRecord(raw)) {
      skipped += 1;
      continue;
    }
    const element = raw as XmlNode;
    const type = typeof element.type === 'string' ? element.type.toLowerCase() : '';
    const label = safeLabel(element.label, 'G');
    if (type === 'text') {
      const coords = coordsOf(element.coords) ?? coordsOf(element.startPoint);
      const contentNode = element.content;
      const content =
        typeof contentNode === 'string'
          ? contentNode
          : typeof attr(contentNode, 'val') === 'string'
            ? (attr(contentNode, 'val') as string)
            : typeof element.text === 'string'
              ? element.text
              : '';
      if (!coords || !content.trim() || objects.length >= MAX_OBJECTS) {
        skipped += 1;
        continue;
      }
      objects.push(
        styleFor(
          createGeometryObject(
            'text',
            uniqueName(label, usedNames),
            [],
            { x: coords.x, y: coords.y, text: content.slice(0, 200), size: 14 },
            existing.length + objects.length,
          ),
          element,
        ),
      );
      continue;
    }
    if (type === 'function' || type === 'curve') {
      const expression = asArray(element.expression)[0];
      const exp = typeof attr(expression, 'exp') === 'string' ? (attr(expression, 'exp') as string) : '';
      if (!exp || exp.length > 400) {
        skipped += 1;
        continue;
      }
      const source = exp.includes('=') ? exp : `y = ${exp}`;
      addGraphSource(source);
      continue;
    }
    if (type === 'numeric' || type === 'angle') {
      const value = attr(asArray(element.value)[0] ?? element, 'val');
      const numeric = numberValue(value);
      if (numeric === null) {
        skipped += 1;
        continue;
      }
      addGraphSource(`${label} = ${numeric}`);
      continue;
    }
    if (type === 'segment' || type === 'line' || type === 'ray' || type === 'vector') {
      const start = coordsOf(element['start-point']) ?? coordsOf(asArray(element.point)[0]);
      const end =
        coordsOf(element['end-point']) ??
        coordsOf(element['point-on-line']) ??
        coordsOf(element['point-on-ray']) ??
        coordsOf(asArray(element.point)[1]);
      if (!start || !end || objects.length + 3 > MAX_OBJECTS) {
        skipped += 1;
        continue;
      }
      const a = addPoint(`${label}_1`, start);
      const b = addPoint(`${label}_2`, end);
      if (!a || !b) {
        skipped += 1;
        continue;
      }
      objects.push(
        styleFor(
          createGeometryObject(
            type,
            uniqueName(label, usedNames),
            [a.id, b.id],
            {},
            existing.length + objects.length,
          ),
          element,
        ),
      );
      continue;
    }
    if (type === 'circle' || type === 'conic') {
      const center = coordsOf(element['center-point']) ?? coordsOf(element.center);
      const edge = coordsOf(element['point-on-circle']) ?? coordsOf(element.pointOnCircle);
      const radius = numberValue(attr(element, 'radius'));
      if (!center || (!edge && (radius === null || radius <= 0)) || objects.length + 3 > MAX_OBJECTS) {
        skipped += 1;
        continue;
      }
      const edgeCoords = edge ?? { x: center.x + (radius ?? 0), y: center.y };
      const a = addPoint(`${label}_1`, center);
      const b = addPoint(`${label}_2`, edgeCoords);
      if (!a || !b) {
        skipped += 1;
        continue;
      }
      objects.push(
        styleFor(
          createGeometryObject(
            'circle',
            uniqueName(label, usedNames),
            [a.id, b.id],
            {},
            existing.length + objects.length,
          ),
          element,
        ),
      );
      continue;
    }
    if (type === 'polygon') {
      const points = shapePoints(element, ['point', 'vertex']);
      if (points.length < 3 || objects.length + points.length + 1 > MAX_OBJECTS) {
        skipped += 1;
        continue;
      }
      const created = points.map((coords, index) => addPoint(`${label}_${index + 1}`, coords));
      if (created.some((object) => object === null)) {
        skipped += 1;
        continue;
      }
      objects.push(
        styleFor(
          createGeometryObject(
            'polygon',
            uniqueName(label, usedNames),
            created.map((object) => object!.id),
            {},
            existing.length + objects.length,
          ),
          element,
        ),
      );
      continue;
    }
    const point = POINT_TYPES.has(type) ? coordsOf(element.coords) : null;
    if (point) {
      if (objects.length >= MAX_OBJECTS) {
        skipped += 1;
        continue;
      }
      addPoint(label, point, element);
    } else {
      skipped += 1;
    }
  }

  if (!objects.length && !graphSources.length) {
    return {
      ok: false,
      objects: [],
      graphSources: [],
      skipped,
      error: 'The .ggb file has no supported objects.',
    };
  }
  return { ok: true, objects, graphSources, skipped, ...(title ? { title } : {}) };
}
