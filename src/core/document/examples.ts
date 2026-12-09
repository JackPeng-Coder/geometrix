import type { TranslationKey } from '../../i18n/en';
import { createGeometryObject, createGraphExpression, createId } from './defaults';
import type { GeometrixDocument, WorkspaceId } from './types';

export interface ExampleDefinition {
  id: string;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  workspace: WorkspaceId;
  accent: string;
  apply: (doc: GeometrixDocument) => GeometrixDocument;
}

function clone(doc: GeometrixDocument): GeometrixDocument {
  if (typeof structuredClone === 'function') return structuredClone(doc);
  return JSON.parse(JSON.stringify(doc)) as GeometrixDocument;
}

function withGraph(
  doc: GeometrixDocument,
  title: string,
  expressions: GeometrixDocument['graph']['expressions'],
  viewport: GeometrixDocument['graph']['viewport'],
): GeometrixDocument {
  const next = clone(doc);
  next.title = title;
  next.graph.expressions = expressions;
  next.graph.viewport = viewport;
  return next;
}

const polar: ExampleDefinition = {
  id: 'polar',
  titleKey: 'examples.polar',
  descriptionKey: 'examples.polar.desc',
  workspace: 'graph',
  accent: '#D24A2B',
  apply: (doc) =>
    withGraph(
      doc,
      'Polar rose',
      [
        createGraphExpression('a = 3', 2, {
          slider: {
            name: 'a',
            value: 3,
            min: 0.5,
            max: 6,
            step: 0.1,
            animate: false,
            speed: 1,
            loop: true,
          },
        }),
        createGraphExpression('r = a cos(4 theta)', 0),
        createGraphExpression('r = a cos(3 theta)', 1, { hidden: true }),
      ],
      { xMin: -6, xMax: 6, yMin: -6, yMax: 6 },
    ),
};

const heart: ExampleDefinition = {
  id: 'heart',
  titleKey: 'examples.heart',
  descriptionKey: 'examples.heart.desc',
  workspace: 'graph',
  accent: '#C2547C',
  apply: (doc) =>
    withGraph(doc, 'Implicit heart', [createGraphExpression('(x^2 + y^2 - 1)^3 - x^2 y^3 = 0', 0)], {
      xMin: -2,
      xMax: 2,
      yMin: -1.6,
      yMax: 1.8,
    }),
};

const taylor: ExampleDefinition = {
  id: 'taylor',
  titleKey: 'examples.taylor',
  descriptionKey: 'examples.taylor.desc',
  workspace: 'graph',
  accent: '#2D5DA8',
  apply: (doc) =>
    withGraph(
      doc,
      'Taylor waves',
      [
        createGraphExpression('y = sin(x)', 0),
        createGraphExpression('y = x - x^3/6', 1),
        createGraphExpression('y = x - x^3/6 + x^5/120', 2),
        createGraphExpression('y = x - x^3/6 + x^5/120 - x^7/5040', 3),
      ],
      { xMin: -7, xMax: 7, yMin: -3, yMax: 3 },
    ),
};

const regression: ExampleDefinition = {
  id: 'regression',
  titleKey: 'examples.regression',
  descriptionKey: 'examples.regression.desc',
  workspace: 'graph',
  accent: '#6F7F3F',
  apply: (doc) => {
    const next = withGraph(
      doc,
      'Regression lab',
      [createGraphExpression('y = 2.05 x + 0.9', 1, { hidden: true })],
      { xMin: -1, xMax: 6, yMin: -1, yMax: 13 },
    );
    const points = [
      [0.2, 1.1],
      [1.1, 3.2],
      [1.9, 4.6],
      [3.1, 7.3],
      [4.2, 9.4],
      [5.1, 11.8],
    ];
    next.graph.data = points.map(([x, y]) => ({ id: createId('data'), x: x ?? 0, y: y ?? 0 }));
    next.graph.regression = { model: 'linear', enabled: true, showResiduals: false };
    return next;
  },
};

const geometry: ExampleDefinition = {
  id: 'geometry',
  titleKey: 'examples.geometry',
  descriptionKey: 'examples.geometry.desc',
  workspace: 'geometry',
  accent: '#9B4F96',
  apply: (doc) => {
    const next = clone(doc);
    next.title = 'Linked triangle';
    const a = createGeometryObject('point', 'A', [], { x: -3.5, y: -1.5 }, 0);
    const b = createGeometryObject('point', 'B', [], { x: 2.8, y: 2.4 }, 1);
    const c = createGeometryObject('point', 'C', [], { x: 4, y: -2.2 }, 2);
    const ab = createGeometryObject('segment', 'a', [a.id, b.id], {}, 0);
    const bc = createGeometryObject('segment', 'b', [b.id, c.id], {}, 1);
    const ca = createGeometryObject('segment', 'c', [c.id, a.id], {}, 2);
    const polygon = createGeometryObject('polygon', 'poly1', [a.id, b.id, c.id], {}, 3, {
      style: { color: '#9B4F96', hidden: false, label: false, fill: true, width: 2 },
    });
    const midAB = createGeometryObject('midpoint', 'M', [a.id, b.id], {}, 4);
    const midAC = createGeometryObject('midpoint', 'N', [a.id, c.id], {}, 5);
    const midsegment = createGeometryObject('segment', 'd', [midAB.id, midAC.id], {}, 4);
    const angle = createGeometryObject('angle', 'α', [b.id, a.id, c.id], {}, 0);
    const distance = createGeometryObject('distance', 'h', [b.id, c.id], {}, 1);
    const area = createGeometryObject('area', 'S', [polygon.id], {}, 3);
    next.geometry.objects = [a, b, c, ab, bc, ca, polygon, midAB, midAC, midsegment, angle, distance, area];
    next.geometry.viewport = { xMin: -6, xMax: 6, yMin: -4, yMax: 4 };
    return next;
  },
};

const constructions: ExampleDefinition = {
  id: 'constructions',
  titleKey: 'examples.constructions',
  descriptionKey: 'examples.constructions.desc',
  workspace: 'geometry',
  accent: '#2D5DA8',
  apply: (doc) => {
    const next = clone(doc);
    next.title = 'Sketchpad constructions';
    const a = createGeometryObject('point', 'A', [], { x: -3.5, y: -1.5 }, 0);
    const b = createGeometryObject('point', 'B', [], { x: 2.8, y: 2.4 }, 1);
    const c = createGeometryObject('point', 'C', [], { x: 4, y: -2.2 }, 2);
    const ab = createGeometryObject('segment', 'a', [a.id, b.id], {}, 0);
    const bc = createGeometryObject('segment', 'b', [b.id, c.id], {}, 1);
    const ca = createGeometryObject('segment', 'c', [c.id, a.id], {}, 2);
    const polygon = createGeometryObject('polygon', 'poly1', [a.id, b.id, c.id], {}, 3, {
      style: { color: '#9B4F96', hidden: false, label: false, fill: true, width: 2 },
    });
    const perpendicularBisector = createGeometryObject('perpendicularBisector', 'm', [a.id, b.id], {}, 4);
    const angleBisector = createGeometryObject('angleBisector', 'n', [b.id, a.id, c.id], {}, 5);
    const circumcircle = createGeometryObject('circumcircle', 'k', [a.id, b.id, c.id], {}, 6);
    const glider = createGeometryObject('glider', 'G', [bc.id], { t: 0.5 }, 7);
    const reflection = createGeometryObject('reflection', 'P', [glider.id, ab.id], {}, 3);
    next.geometry.objects = [
      a,
      b,
      c,
      ab,
      bc,
      ca,
      polygon,
      perpendicularBisector,
      angleBisector,
      circumcircle,
      glider,
      reflection,
    ];
    next.geometry.viewport = { xMin: -6, xMax: 6, yMin: -4, yMax: 4 };
    return next;
  },
};

const ripple: ExampleDefinition = {
  id: 'ripple',
  titleKey: 'examples.three',
  descriptionKey: 'examples.three.desc',
  workspace: 'three',
  accent: '#1F8A8A',
  apply: (doc) => {
    const next = clone(doc);
    next.title = 'Ripple surface';
    next.three.surfaces = [
      {
        id: createId('surf'),
        source: 'sin(sqrt(x^2 + y^2) * 2) / (1 + 0.25 sqrt(x^2 + y^2))',
        color: '#D24A2B',
        hidden: false,
      },
    ];
    next.three.resolution = 96;
    next.three.opacity = 1;
    next.three.zRange = null;
    return next;
  },
};

const symbolic: ExampleDefinition = {
  id: 'cas',
  titleKey: 'examples.cas',
  descriptionKey: 'examples.cas.desc',
  workspace: 'cas',
  accent: '#B8892B',
  apply: (doc) => {
    const next = clone(doc);
    next.title = 'Symbolic starter';
    const operations: Array<{ operation: string; input: string; output: string; latex: string }> = [
      {
        operation: 'simplify',
        input: '(x^2 - 1)/(x - 1)',
        output: '1+x',
        latex: '1+x',
      },
      {
        operation: 'derivative',
        input: 'x^3',
        output: '3*x^2',
        latex: '3 \\cdot x^{2}',
      },
      {
        operation: 'integral',
        input: 'sin(x)',
        output: '-cos(x)',
        latex: '-\\cos\\left(x\\right)',
      },
    ];
    const now = Date.now();
    next.cas.history = operations.map((entry, index) => ({
      id: createId('cas'),
      operation: entry.operation,
      input: entry.input,
      output: entry.output,
      latex: entry.latex,
      ok: true,
      time: now - (operations.length - index) * 1000,
    }));
    return next;
  },
};

export const EXAMPLES: ExampleDefinition[] = [
  polar,
  heart,
  taylor,
  regression,
  geometry,
  constructions,
  ripple,
  symbolic,
];

export function findExample(id: string): ExampleDefinition | undefined {
  return EXAMPLES.find((example) => example.id === id);
}
