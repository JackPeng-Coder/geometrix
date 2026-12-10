import { createDefaultDocument } from './defaults';
import type {
  CasEntry,
  CurveDefinition,
  DataPoint,
  GeometrixDocument,
  GeometryBackgroundImage,
  GeometryMacro,
  GeometryObject,
  GeometryStyle,
  GraphExpression,
  ImplicitSurfaceDefinition,
  ParametricSurfaceDefinition,
  RegressionModel,
  SliderConfig,
  SurfaceDefinition,
  ViewportState,
} from './types';
import { normalizeThreeObject, normalizeThreeTransform } from '../three/objects';

const COLORS = new Set([
  '#D24A2B',
  '#2D5DA8',
  '#6F7F3F',
  '#9B4F96',
  '#B8892B',
  '#1F8A8A',
  '#C2547C',
  '#5B5A94',
]);

const GEOMETRY_TYPES = new Set([
  'point',
  'segment',
  'line',
  'ray',
  'circle',
  'circumcircle',
  'arc',
  'sector',
  'ellipse',
  'parabola',
  'hyperbola',
  'circularSegment',
  'vector',
  'vectorOperation',
  'locus',
  'trace',
  'text',
  'polygon',
  'midpoint',
  'intersection',
  'glider',
  'reflection',
  'translation',
  'rotation',
  'dilation',
  'perpendicular',
  'parallel',
  'perpendicularBisector',
  'angleBisector',
  'angle',
  'distance',
  'area',
]);

const REGRESSION_MODELS = new Set<RegressionModel>([
  'linear',
  'quadratic',
  'cubic',
  'exponential',
  'logarithmic',
  'power',
  'sinusoidal',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function text(value: unknown, fallback = '', max = 500): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

function color(value: unknown, fallback = '#D24A2B'): string {
  return typeof value === 'string' && (COLORS.has(value) || /^#[0-9a-f]{6}$/i.test(value)) ? value : fallback;
}

function viewport(value: unknown, fallback: ViewportState): ViewportState {
  if (!isRecord(value)) return { ...fallback };
  const xMin = finite(value.xMin, fallback.xMin);
  const xMax = finite(value.xMax, fallback.xMax);
  const yMin = finite(value.yMin, fallback.yMin);
  const yMax = finite(value.yMax, fallback.yMax);
  if (xMin >= xMax || yMin >= yMax) return { ...fallback };
  return { xMin, xMax, yMin, yMax };
}

function slider(value: unknown): SliderConfig | undefined {
  if (!isRecord(value)) return undefined;
  const name = text(value.name, '', 12);
  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) return undefined;
  const min = finite(value.min, -10);
  const max = finite(value.max, 10);
  const step = Math.max(0.0001, finite(value.step, 0.1));
  return {
    name,
    value: finite(value.value, 1),
    min: Math.min(min, max - step),
    max: Math.max(max, min + step),
    step,
    animate: bool(value.animate, false),
    speed: Math.min(4, Math.max(0.1, finite(value.speed, 1))),
    loop: bool(value.loop, true),
  };
}

function expression(value: unknown, index: number): GraphExpression | null {
  if (!isRecord(value)) return null;
  const source = text(value.source, '', 400);
  if (!source.trim() && !isRecord(value.slider)) return null;
  return {
    id: text(value.id, `expr_${index}`, 80),
    source,
    color: color(value.color),
    hidden: bool(value.hidden, false),
    ...(typeof value.label === 'string' ? { label: text(value.label, '', 60) } : {}),
    ...(slider(value.slider) ? { slider: slider(value.slider) } : {}),
  };
}

function geometryObject(value: unknown, index: number): GeometryObject | null {
  if (!isRecord(value)) return null;
  const type = text(value.type);
  if (!GEOMETRY_TYPES.has(type)) return null;
  const attrs: GeometryObject['attrs'] = {};
  if (isRecord(value.attrs)) {
    for (const [key, raw] of Object.entries(value.attrs).slice(0, 20)) {
      if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
        attrs[key] = raw;
      }
    }
  }
  const rawStyle = isRecord(value.style) ? value.style : {};
  const style: GeometryStyle = {
    color: color(rawStyle.color),
    hidden: bool(rawStyle.hidden, false),
    label: bool(rawStyle.label, true),
    fill: bool(
      rawStyle.fill,
      type === 'polygon' || type === 'circle' || type === 'ellipse' || type === 'circularSegment',
    ),
    width: Math.min(8, Math.max(1, finite(rawStyle.width, 2))),
  };
  const parents = Array.isArray(value.parents)
    ? value.parents.filter((p): p is string => typeof p === 'string').slice(0, 20)
    : [];
  return {
    id: text(value.id, `geo_${index}`, 80),
    type: type as GeometryObject['type'],
    name: text(value.name, `O${index + 1}`, 20),
    parents,
    attrs,
    style,
  };
}

function surface(value: unknown, index: number): SurfaceDefinition | null {
  if (!isRecord(value)) return null;
  const source = text(value.source, '', 300);
  if (!source.trim()) return null;
  return {
    id: text(value.id, `surf_${index}`, 80),
    source,
    color: color(value.color, '#D24A2B'),
    hidden: bool(value.hidden, false),
  };
}

function curve(value: unknown, index: number): CurveDefinition | null {
  if (!isRecord(value)) return null;
  const source = text(value.source, '', 300);
  if (!source.trim()) return null;
  const tMin = finite(value.tMin, 0);
  const tMax = finite(value.tMax, Math.PI * 2);
  return {
    id: text(value.id, `curve_${index}`, 80),
    source,
    color: color(value.color, '#2D5DA8'),
    hidden: bool(value.hidden, false),
    tMin: Math.min(tMin, tMax - 0.001),
    tMax: Math.max(tMax, tMin + 0.001),
    trace: bool(value.trace, false),
  };
}

function parametricSurface(value: unknown, index: number): ParametricSurfaceDefinition | null {
  if (!isRecord(value)) return null;
  const source = text(value.source, '', 400);
  if (!source.trim()) return null;
  const uMin = finite(value.uMin, 0);
  const uMax = finite(value.uMax, Math.PI * 2);
  const vMin = finite(value.vMin, 0);
  const vMax = finite(value.vMax, Math.PI * 2);
  return {
    id: text(value.id, `psurf_${index}`, 80),
    source,
    color: color(value.color, '#1F8A8A'),
    hidden: bool(value.hidden, false),
    uMin: Math.min(uMin, uMax - 0.001),
    uMax: Math.max(uMax, uMin + 0.001),
    vMin: Math.min(vMin, vMax - 0.001),
    vMax: Math.max(vMax, vMin + 0.001),
  };
}

function geometryMacro(value: unknown, index: number): GeometryMacro | null {
  if (!isRecord(value)) return null;
  const name = text(value.name, '', 40).trim();
  if (!name) return null;
  const objects = Array.isArray(value.objects)
    ? value.objects
        .slice(0, 80)
        .map(geometryObject)
        .filter((object): object is GeometryObject => object !== null)
    : [];
  if (!objects.length) return null;
  const ids = new Set(objects.map((object) => object.id));
  const rawInputs = Array.isArray(value.inputs)
    ? value.inputs.filter((id): id is string => typeof id === 'string' && ids.has(id))
    : [];
  const inputs = rawInputs.length
    ? rawInputs.slice(0, 20)
    : objects
        .filter((object) => object.type === 'point' && object.parents.length === 0)
        .map((object) => object.id)
        .slice(0, 20);
  if (!inputs.length) return null;
  return {
    id: text(value.id, `macro_${index}`, 80),
    name,
    uses: Math.round(Math.min(100000, Math.max(0, finite(value.uses, 0)))),
    inputs,
    objects,
  };
}

function backgroundImage(value: unknown): GeometryBackgroundImage | null {
  if (!isRecord(value)) return null;
  const dataUrl = text(value.dataUrl, '', 1_200_000);
  if (!/^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i.test(dataUrl)) return null;
  const width = finite(value.width, 8);
  const height = finite(value.height, 6);
  return {
    dataUrl,
    x: finite(value.x, 0),
    y: finite(value.y, 0),
    width: Math.min(100, Math.max(0.1, width)),
    height: Math.min(100, Math.max(0.1, height)),
    opacity: Math.min(1, Math.max(0.05, finite(value.opacity, 0.55))),
  };
}

function implicitSurface(value: unknown, index: number): ImplicitSurfaceDefinition | null {
  if (!isRecord(value)) return null;
  const source = text(value.source, '', 400);
  if (!source.trim()) return null;
  const xMin = finite(value.xMin, -5);
  const xMax = finite(value.xMax, 5);
  const yMin = finite(value.yMin, -5);
  const yMax = finite(value.yMax, 5);
  const zMin = finite(value.zMin, -5);
  const zMax = finite(value.zMax, 5);
  return {
    id: text(value.id, `implicit_${index}`, 80),
    source,
    color: color(value.color, '#9B4F96'),
    hidden: bool(value.hidden, false),
    xMin: Math.min(xMin, xMax - 0.001),
    xMax: Math.max(xMax, xMin + 0.001),
    yMin: Math.min(yMin, yMax - 0.001),
    yMax: Math.max(yMax, yMin + 0.001),
    zMin: Math.min(zMin, zMax - 0.001),
    zMax: Math.max(zMax, zMin + 0.001),
  };
}

function casEntry(value: unknown, index: number): CasEntry | null {
  if (!isRecord(value)) return null;
  const input = text(value.input, '', 500);
  if (!input) return null;
  return {
    id: text(value.id, `cas_${index}`, 80),
    operation: text(value.operation, 'simplify', 30),
    input,
    output: text(value.output, '', 2000),
    latex: text(value.latex, '', 4000),
    ...(Array.isArray(value.steps)
      ? {
          steps: value.steps
            .filter((step): step is string => typeof step === 'string')
            .slice(0, 20)
            .map((step) => text(step, '', 300)),
        }
      : {}),
    ok: bool(value.ok, true),
    ...(typeof value.error === 'string' ? { error: text(value.error, '', 500) } : {}),
    time: finite(value.time, Date.now()),
  };
}

/**
 * Rebuilds a document from unknown data using an allow-list. Unknown fields are
 * dropped, invalid nested values fall back to defaults, and hostile payloads can
 * never inject executable content or extra structure.
 */
export function normalizeDocument(value: unknown): GeometrixDocument {
  if (!isRecord(value)) throw new Error('Document must be a JSON object.');
  if (value.version !== 1) throw new Error('Unsupported document version.');

  const rawSettings = isRecord(value.settings) ? value.settings : {};
  const language = rawSettings.language === 'zh' ? 'zh' : 'en';
  const base = createDefaultDocument(language);
  const rawGraph = isRecord(value.graph) ? value.graph : {};
  const rawGeometry = isRecord(value.geometry) ? value.geometry : {};
  const rawThree = isRecord(value.three) ? value.three : {};
  const rawCas = isRecord(value.cas) ? value.cas : {};

  const expressions = Array.isArray(rawGraph.expressions)
    ? rawGraph.expressions
        .map(expression)
        .filter((e): e is GraphExpression => e !== null)
        .slice(0, 100)
    : base.graph.expressions;
  const data = Array.isArray(rawGraph.data)
    ? rawGraph.data
        .slice(0, 2000)
        .map((d, i): DataPoint | null => {
          if (!isRecord(d)) return null;
          const x = finite(d.x, NaN);
          const y = finite(d.y, NaN);
          return Number.isFinite(x) && Number.isFinite(y) ? { id: text(d.id, `data_${i}`, 60), x, y } : null;
        })
        .filter((d): d is DataPoint => d !== null)
    : [];

  const objects = Array.isArray(rawGeometry.objects)
    ? rawGeometry.objects
        .map(geometryObject)
        .filter((o): o is GeometryObject => o !== null)
        .slice(0, 500)
    : base.geometry.objects;
  const validIds = new Set(objects.map((o) => o.id));
  const pruned = objects.map((o) => ({
    ...o,
    parents: o.parents.filter((p) => validIds.has(p)),
  }));
  const macros = Array.isArray(rawGeometry.macros)
    ? rawGeometry.macros
        .map(geometryMacro)
        .filter((macro): macro is GeometryMacro => macro !== null)
        .slice(0, 30)
    : [];
  const backgroundImageValue = backgroundImage(rawGeometry.backgroundImage);

  const rawRegression = isRecord(rawGraph.regression) ? rawGraph.regression : {};
  const regressionModel = text(rawRegression.model, 'linear') as RegressionModel;
  const surfaced = Array.isArray(rawThree.surfaces)
    ? rawThree.surfaces
        .map(surface)
        .filter((s): s is SurfaceDefinition => s !== null)
        .slice(0, 20)
    : base.three.surfaces;
  const curves = Array.isArray(rawThree.curves)
    ? rawThree.curves
        .map(curve)
        .filter((c): c is CurveDefinition => c !== null)
        .slice(0, 20)
    : [];
  const parametricSurfaces = Array.isArray(rawThree.parametricSurfaces)
    ? rawThree.parametricSurfaces
        .map(parametricSurface)
        .filter((s): s is ParametricSurfaceDefinition => s !== null)
        .slice(0, 20)
    : [];
  const implicitSurfaces = Array.isArray(rawThree.implicitSurfaces)
    ? rawThree.implicitSurfaces
        .map(implicitSurface)
        .filter((s): s is ImplicitSurfaceDefinition => s !== null)
        .slice(0, 20)
    : [];
  const threeObjects = Array.isArray(rawThree.objects)
    ? rawThree.objects
        .map((object, index) => normalizeThreeObject(object, index))
        .filter((object): object is NonNullable<typeof object> => object !== null)
        .slice(0, 200)
    : [];
  const threeTransform = normalizeThreeTransform(rawThree.transform);
  const rawAnimation = isRecord(rawThree.animation) ? rawThree.animation : {};

  const zRangeRaw = rawThree.zRange;
  const zRange =
    Array.isArray(zRangeRaw) &&
    zRangeRaw.length === 2 &&
    Number.isFinite(zRangeRaw[0]) &&
    Number.isFinite(zRangeRaw[1]) &&
    zRangeRaw[0] < zRangeRaw[1]
      ? ([finite(zRangeRaw[0], -5), finite(zRangeRaw[1], 5)] as [number, number])
      : null;

  const history = Array.isArray(rawCas.history)
    ? rawCas.history
        .map(casEntry)
        .filter((e): e is CasEntry => e !== null)
        .slice(-50)
    : [];

  return {
    version: 1,
    id: text(value.id, base.id, 80),
    title: text(value.title, base.title, 120).trim() || base.title,
    createdAt: text(value.createdAt, base.createdAt, 40),
    updatedAt: new Date().toISOString(),
    graph: {
      expressions,
      viewport: viewport(rawGraph.viewport, base.graph.viewport),
      grid:
        rawGraph.grid === 'polar' || rawGraph.grid === 'none' || rawGraph.grid === 'cartesian'
          ? rawGraph.grid
          : base.graph.grid,
      data,
      regression: {
        model: REGRESSION_MODELS.has(regressionModel) ? regressionModel : 'linear',
        enabled: bool(rawRegression.enabled, false),
        showResiduals: bool(rawRegression.showResiduals, false),
      },
    },
    geometry: {
      objects: pruned,
      macros,
      backgroundImage: backgroundImageValue,
      viewport: viewport(rawGeometry.viewport, base.geometry.viewport),
      showGrid: bool(rawGeometry.showGrid, true),
    },
    three: {
      surfaces: surfaced,
      parametricSurfaces,
      implicitSurfaces,
      curves,
      objects: threeObjects,
      transform: threeTransform,
      animation: {
        duration: Math.min(60, Math.max(0.5, finite(rawAnimation.duration, 6))),
        speed: Math.min(10, Math.max(0.1, finite(rawAnimation.speed, 1))),
        loop: bool(rawAnimation.loop, true),
      },
      resolution: Math.round(Math.min(160, Math.max(12, finite(rawThree.resolution, 64)))),
      opacity: Math.min(1, Math.max(0.05, finite(rawThree.opacity, 0.9))),
      wireframe: bool(rawThree.wireframe, false),
      zScale: Math.min(10, Math.max(0.1, finite(rawThree.zScale, 1))),
      zRange,
    },
    cas: { history },
    settings: {
      theme: rawSettings.theme === 'dark' ? 'dark' : 'light',
      angleMode: rawSettings.angleMode === 'deg' ? 'deg' : 'rad',
      language,
      presentation: rawSettings.presentation === true,
      highContrast: rawSettings.highContrast === true,
    },
  };
}

export function serializeDocument(doc: GeometrixDocument, pretty = false): string {
  return JSON.stringify({ ...doc, version: 1, updatedAt: new Date().toISOString() }, null, pretty ? 2 : 0);
}

export function deserializeDocument(json: string): GeometrixDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  return normalizeDocument(parsed);
}
