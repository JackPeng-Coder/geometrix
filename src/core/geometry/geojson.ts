import type { GeometryObject, ViewportState } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import { conicPolylines } from './conic';
import { nextName } from './engine';
import type { GeometryComputed } from './types';

type Position = [number, number];

interface GeoFeature {
  type: 'Feature';
  geometry: GeoGeometry | null;
  properties: Record<string, unknown>;
}

type GeoGeometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'MultiPoint'; coordinates: Position[] }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'MultiLineString'; coordinates: Position[][] }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] }
  | { type: 'GeometryCollection'; geometries: GeoGeometry[] };

interface FeatureCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

export interface GeoJsonExportInput {
  objects: GeometryObject[];
  computed: Record<string, GeometryComputed>;
  viewport: ViewportState;
  title?: string;
}

export interface GeoJsonImportResult {
  ok: boolean;
  objects: GeometryObject[];
  imported: number;
  skipped: number;
  error?: string;
}

const MAX_FEATURES = 500;
const MAX_POSITIONS = 5000;

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function position(point: { x: number; y: number }): Position {
  return [round(point.x), round(point.y)];
}

function propertiesFor(object: GeometryObject, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: object.name,
    geometrixType: object.type,
    color: object.style.color,
    width: object.style.width,
    fill: object.style.fill,
    label: object.style.label,
    ...extra,
  };
}

function clipWorldLine(
  line: { point: { x: number; y: number }; direction: { x: number; y: number }; minT: number; maxT: number },
  viewport: ViewportState,
): Position[] | null {
  let t0 = line.minT;
  let t1 = line.maxT;
  const constraints: Array<[number, number]> = [
    [-line.direction.x, line.point.x - viewport.xMin],
    [line.direction.x, viewport.xMax - line.point.x],
    [-line.direction.y, line.point.y - viewport.yMin],
    [line.direction.y, viewport.yMax - line.point.y],
  ];
  for (const [p, q] of constraints) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  }
  if (t0 > t1) return null;
  return [
    position({ x: line.point.x + line.direction.x * t0, y: line.point.y + line.direction.y * t0 }),
    position({ x: line.point.x + line.direction.x * t1, y: line.point.y + line.direction.y * t1 }),
  ];
}

function arcPoints(arc: NonNullable<GeometryComputed['arc']>, kind: string): Position[] {
  const sweep = arc.anticlockwise
    ? arc.endAngle >= arc.startAngle
      ? arc.endAngle - arc.startAngle - Math.PI * 2
      : arc.endAngle - arc.startAngle
    : arc.endAngle <= arc.startAngle
      ? arc.endAngle - arc.startAngle + Math.PI * 2
      : arc.endAngle - arc.startAngle;
  const points: Position[] = [];
  const samples = 64;
  if (kind === 'sector') points.push(position(arc.center));
  for (let index = 0; index <= samples; index += 1) {
    const angle = arc.startAngle + (sweep * index) / samples;
    points.push(
      position({
        x: arc.center.x + Math.cos(angle) * arc.radius,
        y: arc.center.y + Math.sin(angle) * arc.radius,
      }),
    );
  }
  if (kind === 'circularSegment') points.push(position(arc.center));
  return points;
}

function featureFor(
  object: GeometryObject,
  computed: GeometryComputed,
  viewport: ViewportState,
): GeoFeature[] {
  const shapeType = computed.shapeType ?? object.type;
  const base = propertiesFor(object);

  if (computed.text && object.type === 'text') {
    return [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: position(computed.text.position) },
        properties: { ...base, text: computed.text.content, size: computed.text.size },
      },
    ];
  }

  if (
    shapeType === 'point' ||
    shapeType === 'midpoint' ||
    shapeType === 'intersection' ||
    shapeType === 'glider' ||
    shapeType === 'reflection' ||
    shapeType === 'translation'
  ) {
    return computed.point
      ? [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: position(computed.point) },
            properties: base,
          },
        ]
      : [];
  }

  if ((shapeType === 'segment' || shapeType === 'vector') && computed.points && computed.points.length >= 2) {
    return [
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: computed.points.map(position) },
        properties: base,
      },
    ];
  }

  if (shapeType === 'polygon' && computed.points && computed.points.length >= 3) {
    const ring = computed.points.map(position);
    ring.push(position(computed.points[0]!));
    return [
      {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: base,
      },
    ];
  }

  if ((shapeType === 'circle' || shapeType === 'circumcircle') && computed.circle) {
    const ring: Position[] = [];
    for (let index = 0; index <= 64; index += 1) {
      const angle = (index / 64) * Math.PI * 2;
      ring.push(
        position({
          x: computed.circle.center.x + Math.cos(angle) * computed.circle.radius,
          y: computed.circle.center.y + Math.sin(angle) * computed.circle.radius,
        }),
      );
    }
    return [
      {
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [ring] },
        properties: {
          ...base,
          circle: {
            center: position(computed.circle.center),
            radius: round(computed.circle.radius),
          },
        },
      },
    ];
  }

  if ((shapeType === 'arc' || shapeType === 'sector' || shapeType === 'circularSegment') && computed.arc) {
    const ring = arcPoints(computed.arc, shapeType);
    return [
      {
        type: 'Feature',
        geometry:
          shapeType === 'arc'
            ? { type: 'LineString', coordinates: ring }
            : { type: 'Polygon', coordinates: [ring] },
        properties: base,
      },
    ];
  }

  if (computed.conic && (shapeType === 'ellipse' || shapeType === 'parabola' || shapeType === 'hyperbola')) {
    return conicPolylines(computed.conic, viewport, 120).map((branch, index) => ({
      type: 'Feature' as const,
      geometry:
        shapeType === 'ellipse' && object.style.fill
          ? { type: 'Polygon' as const, coordinates: [[...branch, branch[0]!].map(position)] }
          : { type: 'LineString' as const, coordinates: branch.map(position) },
      properties: { ...base, branch: index },
    }));
  }

  if (computed.paths?.length) {
    return computed.paths
      .filter((path) => path.length >= 2)
      .map((path, index) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: path.map(position) },
        properties: { ...base, branch: index },
      }));
  }

  if (computed.line) {
    const coordinates = clipWorldLine(computed.line, viewport);
    return coordinates
      ? [
          {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates },
            properties: base,
          },
        ]
      : [];
  }

  return [];
}

export function exportGeoJson(input: GeoJsonExportInput): string {
  const features = input.objects
    .filter((object) => !object.style.hidden)
    .flatMap((object) => {
      const computed = input.computed[object.id];
      return computed?.valid ? featureFor(object, computed, input.viewport) : [];
    });
  const collection: FeatureCollection = { type: 'FeatureCollection', features };
  return `${JSON.stringify({ ...collection, name: input.title ?? 'Geometrix geometry' }, null, 2)}\n`;
}

function finitePosition(value: unknown): Position | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const x = Number(value[0]);
  const y = Number(value[1]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

function parseGeometry(value: unknown, depth = 0): GeoGeometry | null {
  if (depth > 4 || typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const type = raw.type;
  if (type === 'Point') {
    const point = finitePosition(raw.coordinates);
    return point ? { type, coordinates: point } : null;
  }
  if (type === 'MultiPoint') {
    if (!Array.isArray(raw.coordinates)) return null;
    const points = raw.coordinates.map(finitePosition);
    return points.every((point): point is Position => point !== null) ? { type, coordinates: points } : null;
  }
  if (type === 'LineString') {
    if (!Array.isArray(raw.coordinates)) return null;
    const points = raw.coordinates.map(finitePosition);
    return points.length >= 2 && points.every((point): point is Position => point !== null)
      ? { type, coordinates: points }
      : null;
  }
  if (type === 'MultiLineString' || type === 'Polygon') {
    if (!Array.isArray(raw.coordinates)) return null;
    const lines = raw.coordinates.map((line) => (Array.isArray(line) ? line.map(finitePosition) : []));
    if (!lines.every((line) => line.length >= 2 && line.every((point) => point !== null))) return null;
    return {
      type,
      coordinates: lines as Position[][],
    };
  }
  if (type === 'MultiPolygon') {
    if (!Array.isArray(raw.coordinates)) return null;
    const polygons: Position[][][] = [];
    for (const polygon of raw.coordinates) {
      if (!Array.isArray(polygon)) return null;
      const rings: Position[][] = [];
      for (const ring of polygon) {
        if (!Array.isArray(ring)) return null;
        const points = ring.map(finitePosition);
        if (points.length < 3 || !points.every((point): point is Position => point !== null)) return null;
        rings.push(points);
      }
      polygons.push(rings);
    }
    return { type, coordinates: polygons };
  }
  if (type === 'GeometryCollection') {
    if (!Array.isArray(raw.geometries)) return null;
    const geometries = raw.geometries.map((geometry) => parseGeometry(geometry, depth + 1));
    return geometries.every((geometry): geometry is GeoGeometry => geometry !== null)
      ? { type, geometries }
      : null;
  }
  return null;
}

function cloneObject(object: GeometryObject): GeometryObject {
  return {
    ...object,
    parents: [...object.parents],
    attrs: { ...object.attrs },
    style: { ...object.style },
  };
}

export function importGeoJson(text: string, existing: GeometryObject[]): GeoJsonImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, objects: existing, imported: 0, skipped: 0, error: 'The file is not valid JSON.' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, objects: existing, imported: 0, skipped: 0, error: 'Expected a GeoJSON object.' };
  }
  const raw = parsed as Record<string, unknown>;
  const rawFeatures =
    raw.type === 'FeatureCollection'
      ? Array.isArray(raw.features)
        ? raw.features
        : null
      : raw.type === 'Feature'
        ? [raw]
        : raw.type
          ? [{ type: 'Feature', geometry: raw, properties: {} }]
          : null;
  if (!rawFeatures || rawFeatures.length > MAX_FEATURES) {
    return { ok: false, objects: existing, imported: 0, skipped: 0, error: 'Invalid or oversized GeoJSON.' };
  }

  const working = existing.map(cloneObject);
  const usedNames = new Set(working.map((object) => object.name));
  let imported = 0;
  let skipped = 0;
  let positions = 0;

  const uniqueName = (base: string): string => {
    const trimmed = base.trim().slice(0, 20) || 'G';
    let name = trimmed;
    let index = 2;
    while (usedNames.has(name)) {
      name = `${trimmed}${index}`;
      index += 1;
    }
    usedNames.add(name);
    return name;
  };
  const addPoint = (coordinate: Position, requested?: string): GeometryObject => {
    const object = createGeometryObject(
      'point',
      uniqueName(requested ?? nextName(working, 'point')),
      [],
      { x: coordinate[0], y: coordinate[1] },
      working.length,
    );
    working.push(object);
    return object;
  };
  const styleOf = (object: GeometryObject, properties: Record<string, unknown>): GeometryObject => {
    object.style = {
      ...object.style,
      ...(typeof properties.color === 'string' && /^#[0-9a-f]{6}$/i.test(properties.color)
        ? { color: properties.color }
        : {}),
      ...(typeof properties.width === 'number' && Number.isFinite(properties.width)
        ? { width: Math.min(8, Math.max(1, properties.width)) }
        : {}),
      ...(typeof properties.fill === 'boolean' ? { fill: properties.fill } : {}),
      ...(typeof properties.label === 'boolean' ? { label: properties.label } : {}),
    };
    return object;
  };
  const addLine = (coordinates: Position[], properties: Record<string, unknown>, requested: string) => {
    positions += coordinates.length;
    if (positions > MAX_POSITIONS) throw new Error('Too many coordinates.');
    if (coordinates.length === 2) {
      const a = addPoint(coordinates[0]!);
      const b = addPoint(coordinates[1]!);
      const object = styleOf(
        createGeometryObject('segment', uniqueName(requested), [a.id, b.id], {}, working.length),
        properties,
      );
      working.push(object);
      imported += 1;
      return;
    }
    for (let index = 0; index + 1 < coordinates.length; index += 1) {
      const a = addPoint(coordinates[index]!);
      const b = addPoint(coordinates[index + 1]!);
      working.push(
        styleOf(
          createGeometryObject(
            'segment',
            uniqueName(index === 0 ? requested : `${requested}${index + 1}`),
            [a.id, b.id],
            {},
            working.length,
          ),
          properties,
        ),
      );
      imported += 1;
    }
  };
  const addPolygon = (rings: Position[][], properties: Record<string, unknown>, requested: string) => {
    const outer = rings[0];
    if (!outer || outer.length < 3) throw new Error('A polygon ring needs at least three points.');
    const ring =
      outer.length > 3 &&
      outer[0]![0] === outer[outer.length - 1]![0] &&
      outer[0]![1] === outer[outer.length - 1]![1]
        ? outer.slice(0, -1)
        : outer;
    positions += ring.length;
    if (positions > MAX_POSITIONS) throw new Error('Too many coordinates.');
    const points = ring.map((coordinate) => addPoint(coordinate));
    working.push(
      styleOf(
        createGeometryObject(
          'polygon',
          uniqueName(requested),
          points.map((point) => point.id),
          {},
          working.length,
        ),
        properties,
      ),
    );
    imported += 1;
  };
  const addCircle = (
    center: Position,
    radius: number,
    properties: Record<string, unknown>,
    requested: string,
  ) => {
    if (!(radius > 0) || !Number.isFinite(radius)) throw new Error('Invalid circle radius.');
    const centerPoint = addPoint(center);
    const edgePoint = addPoint([center[0] + radius, center[1]]);
    working.push(
      styleOf(
        createGeometryObject(
          'circle',
          uniqueName(requested),
          [centerPoint.id, edgePoint.id],
          {},
          working.length,
        ),
        properties,
      ),
    );
    imported += 1;
  };
  const addFeature = (feature: unknown): void => {
    if (typeof feature !== 'object' || feature === null) throw new Error('Invalid feature.');
    const rawFeature = feature as Record<string, unknown>;
    if (rawFeature.type !== 'Feature') throw new Error('Expected a GeoJSON Feature.');
    const properties =
      typeof rawFeature.properties === 'object' && rawFeature.properties !== null
        ? (rawFeature.properties as Record<string, unknown>)
        : {};
    const geometry = parseGeometry(rawFeature.geometry);
    if (!geometry) throw new Error('Invalid feature geometry.');
    const requested = typeof properties.name === 'string' && properties.name.trim() ? properties.name : 'Geo';
    if (geometry.type === 'Point') {
      if (properties.geometrixType === 'text' && typeof properties.text === 'string') {
        working.push(
          createGeometryObject(
            'text',
            uniqueName(requested),
            [],
            {
              x: geometry.coordinates[0],
              y: geometry.coordinates[1],
              text: properties.text.slice(0, 200),
              size: typeof properties.size === 'number' ? properties.size : 14,
            },
            working.length,
          ),
        );
        imported += 1;
        return;
      }
      addPoint(geometry.coordinates, requested);
      imported += 1;
      return;
    }
    if (geometry.type === 'MultiPoint') {
      geometry.coordinates.forEach((coordinate, index) =>
        addPoint(coordinate, index === 0 ? requested : `${requested}${index + 1}`),
      );
      imported += geometry.coordinates.length;
      return;
    }
    if (geometry.type === 'LineString') {
      addLine(geometry.coordinates, properties, requested);
      return;
    }
    if (geometry.type === 'MultiLineString') {
      geometry.coordinates.forEach((line, index) =>
        addLine(line, properties, index === 0 ? requested : `${requested}${index + 1}`),
      );
      return;
    }
    if (geometry.type === 'Polygon') {
      const circle = properties.circle;
      if (
        typeof circle === 'object' &&
        circle !== null &&
        Array.isArray((circle as Record<string, unknown>).center) &&
        typeof (circle as Record<string, unknown>).radius === 'number'
      ) {
        const center = finitePosition((circle as Record<string, unknown>).center);
        if (!center) throw new Error('Invalid circle center.');
        addCircle(center, (circle as Record<string, unknown>).radius as number, properties, requested);
        return;
      }
      addPolygon(geometry.coordinates, properties, requested);
      return;
    }
    if (geometry.type === 'MultiPolygon') {
      geometry.coordinates.forEach((polygon, index) =>
        addPolygon(polygon, properties, index === 0 ? requested : `${requested}${index + 1}`),
      );
      return;
    }
    geometry.geometries.forEach(addFeatureGeometry);
  };
  const addFeatureGeometry = (geometry: GeoGeometry) => {
    addFeature({ type: 'Feature', geometry, properties: {} });
  };

  try {
    rawFeatures.forEach((feature) => {
      const rawFeature = feature as Record<string, unknown>;
      if (rawFeature.geometry === null) {
        skipped += 1;
        return;
      }
      addFeature(feature);
    });
  } catch (error) {
    return {
      ok: false,
      objects: existing,
      imported: 0,
      skipped,
      error: error instanceof Error ? error.message : 'Invalid GeoJSON.',
    };
  }
  return { ok: true, objects: working, imported, skipped };
}
