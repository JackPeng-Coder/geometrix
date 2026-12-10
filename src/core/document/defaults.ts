import type { GeometrixDocument, GeometryObject, GraphExpression, Language, ViewportState } from './types';
import { PALETTE } from './types';
import { defaultThreeTransform } from '../three/objects';

let fallbackCounter = 0;

export function createId(prefix = 'id'): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}_${cryptoObj.randomUUID().slice(0, 8)}`;
  }
  fallbackCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${fallbackCounter}`;
}

export const DEFAULT_GRAPH_VIEWPORT: ViewportState = {
  xMin: -10,
  xMax: 10,
  yMin: -6.2,
  yMax: 6.2,
};

export const DEFAULT_GEOMETRY_VIEWPORT: ViewportState = {
  xMin: -8,
  xMax: 8,
  yMin: -5,
  yMax: 5,
};

export function createGraphExpression(
  source: string,
  colorIndex: number,
  overrides: Partial<GraphExpression> = {},
): GraphExpression {
  return {
    id: createId('expr'),
    source,
    color: PALETTE[colorIndex % PALETTE.length] ?? PALETTE[0],
    hidden: false,
    ...overrides,
  };
}

export function createGeometryObject(
  type: GeometryObject['type'],
  name: string,
  parents: string[],
  attrs: GeometryObject['attrs'],
  colorIndex = 0,
  overrides: Partial<GeometryObject> = {},
): GeometryObject {
  return {
    id: createId('geo'),
    type,
    name,
    parents,
    attrs,
    style: {
      color: PALETTE[colorIndex % PALETTE.length] ?? PALETTE[0],
      hidden: false,
      label: true,
      fill: type === 'polygon' || type === 'circle' || type === 'ellipse' || type === 'circularSegment',
      width: 2,
    },
    ...overrides,
  };
}

function demoGeometry(): GeometryObject[] {
  const a = createGeometryObject('point', 'A', [], { x: -3.2, y: -1.6 }, 0);
  const b = createGeometryObject('point', 'B', [], { x: 2.4, y: 2.2 }, 1);
  const c = createGeometryObject('point', 'C', [], { x: 3.4, y: -2.1 }, 2);
  const ab = createGeometryObject('segment', 'AB', [a.id, b.id], {}, 0);
  const bc = createGeometryObject('segment', 'BC', [b.id, c.id], {}, 1);
  const ca = createGeometryObject('segment', 'CA', [c.id, a.id], {}, 2);
  const tri = createGeometryObject('polygon', 'ABC', [a.id, b.id, c.id], {}, 3, {
    style: {
      color: PALETTE[3],
      hidden: false,
      label: false,
      fill: true,
      width: 2,
    },
  });
  const mid = createGeometryObject('midpoint', 'M', [a.id, b.id], {}, 4);
  return [a, b, c, ab, bc, ca, tri, mid];
}

export function createDefaultDocument(language: Language = 'en'): GeometrixDocument {
  const now = new Date().toISOString();
  return {
    version: 1,
    id: createId('doc'),
    title: 'Untitled exploration',
    createdAt: now,
    updatedAt: now,
    graph: {
      expressions: [createGraphExpression('y = sin(x)', 0), createGraphExpression('x^2 + y^2 = 9', 1)],
      viewport: { ...DEFAULT_GRAPH_VIEWPORT },
      grid: 'cartesian',
      data: [],
      regression: { model: 'linear', enabled: false, showResiduals: false },
    },
    geometry: {
      macros: [],
      backgroundImage: null,
      objects: demoGeometry(),
      viewport: { ...DEFAULT_GEOMETRY_VIEWPORT },
      showGrid: true,
    },
    three: {
      surfaces: [
        {
          id: createId('surf'),
          source: 'sin(sqrt(x^2 + y^2))',
          color: PALETTE[0],
          hidden: false,
        },
      ],
      parametricSurfaces: [],
      implicitSurfaces: [],
      curves: [],
      objects: [],
      transform: defaultThreeTransform(),
      animation: { duration: 6, speed: 1, loop: true },
      resolution: 64,
      opacity: 1,
      wireframe: false,
      zScale: 1,
      zRange: null,
    },
    cas: { history: [] },
    settings: { theme: 'light', angleMode: 'rad', language, presentation: false, highContrast: false },
  };
}

export function emptyGraphDocument(): GeometrixDocument['graph'] {
  return {
    expressions: [createGraphExpression('', 0)],
    viewport: { ...DEFAULT_GRAPH_VIEWPORT },
    grid: 'cartesian',
    data: [],
    regression: { model: 'linear', enabled: false, showResiduals: false },
  };
}
