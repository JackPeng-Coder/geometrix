import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GeometryMacro, GeometryObject, ViewportState } from '../../core/document/types';
import type { Vec2 } from '../../core/geometry/types';
import type { GeometryTool } from '../../core/geometry/tools';
import {
  appendTracePath,
  constructionSteps,
  createDerivedObject,
  createPointAt,
  describeObject,
  findShapeIntersections,
  GEOMETRY_TOOLS,
  nextName,
  projectToObject,
  recompute,
} from '../../core/geometry';
import { instantiateGeometryMacro, recordGeometryMacro } from '../../core/geometry/macros';
import { createGraphExpression, createId } from '../../core/document/defaults';
import {
  mergeGeometryWorkbook,
  parseGeometryWorkbook,
  serializeGeometryWorkbook,
} from '../../core/document/workbook';
import { copyText, downloadText, sanitizeFilename } from '../../core/export/png';
import { exportGeoJson, importGeoJson } from '../../core/geometry/geojson';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import type { TranslationKey } from '../../i18n';
import { Button, IconButton } from '../../components/ui';
import { Icon } from '../../components/Icons';
import StaticFormula from '../../components/StaticFormula';
import type { IconName } from '../../components/Icons';
import { GeometryCanvas } from './GeometryCanvas';
import { GeometryScriptDialog } from './GeometryScriptDialog';
import { fitBackgroundImage, importBackgroundImage } from './imageImport';
import type { GeometryPreview } from '../../render/geometryScene';

const LINE_LIKE = new Set([
  'line',
  'segment',
  'ray',
  'perpendicular',
  'parallel',
  'perpendicularBisector',
  'angleBisector',
]);
const CIRCLE_LIKE = new Set(['circle', 'circumcircle']);
const POINT_LIKE = new Set(['point', 'midpoint', 'intersection', 'glider', 'reflection', 'translation']);

const TOOL_ICONS: Record<GeometryTool, IconName> = {
  move: 'move',
  point: 'point',
  segment: 'line',
  line: 'line',
  ray: 'arrowRight',
  circle: 'circle',
  polygon: 'geometry',
  midpoint: 'target',
  intersection: 'target',
  perpendicular: 'angle',
  parallel: 'line',
  perpendicularBisector: 'ruler',
  angleBisector: 'angle',
  circumcircle: 'circle',
  arc: 'compass',
  sector: 'circle',
  ellipse: 'circle',
  parabola: 'compass',
  hyperbola: 'line',
  circularSegment: 'compass',
  vector: 'arrowRight',
  dotProduct: 'target',
  crossProduct: 'rotate',
  vectorMagnitude: 'ruler',
  vectorScale: 'zoomIn',
  glider: 'target',
  reflection: 'rotate',
  translation: 'move',
  rotation: 'rotate',
  dilation: 'zoomIn',
  locus: 'graph',
  trace: 'sparkle',
  text: 'book',
  dynamicText: 'function',
  angle: 'angle',
  distance: 'ruler',
  area: 'square',
  delete: 'trash',
};

function descendants(objects: GeometryObject[], id: string): Set<string> {
  const doomed = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const object of objects) {
      if (!doomed.has(object.id) && object.parents.some((parent) => doomed.has(parent))) {
        doomed.add(object.id);
        changed = true;
      }
    }
  }
  return doomed;
}

export function GeometryWorkspace() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const beginTransaction = useAppStore((state) => state.beginTransaction);
  const tool = useAppStore((state) => state.tool);
  const setTool = useAppStore((state) => state.setTool);
  const selectedObjectId = useAppStore((state) => state.selectedObjectId);
  const selectObject = useAppStore((state) => state.selectObject);
  const setCursor = useAppStore((state) => state.setCursor);
  const setDialog = useAppStore((state) => state.setDialog);
  const panelOpen = useAppStore((state) => state.panelOpen);
  const showToast = useAppStore((state) => state.showToast);

  const [tab, setTab] = useState<'objects' | 'steps'>('objects');
  const [selectedPoints, setSelectedPoints] = useState<string[]>([]);
  const [constructionLine, setConstructionLine] = useState<string | null>(null);
  const [constructionPoint, setConstructionPoint] = useState<string | null>(null);
  const [constructionVector, setConstructionVector] = useState<string | null>(null);
  const [rotationAngle, setRotationAngle] = useState(90);
  const [dilationFactor, setDilationFactor] = useState(2);
  const [vectorScaleFactor, setVectorScaleFactor] = useState(2);
  const [shapeSelection, setShapeSelection] = useState<string[]>([]);
  const [previewCursor, setPreviewCursor] = useState<Vec2 | null>(null);
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [scriptOpen, setScriptOpen] = useState(false);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const workbookInputRef = useRef<HTMLInputElement>(null);
  const geojsonInputRef = useRef<HTMLInputElement>(null);
  const ggbInputRef = useRef<HTMLInputElement>(null);
  const gspInputRef = useRef<HTMLInputElement>(null);

  const objects = doc.geometry.objects;
  const displayObjects = replayCount === null ? objects : objects.slice(0, replayCount);
  useEffect(() => {
    if (replayCount === null) return;
    if (replayCount >= objects.length) return;
    const timer = window.setTimeout(() => setReplayCount((count) => (count ?? 0) + 1), 420);
    return () => window.clearTimeout(timer);
  }, [replayCount, objects.length]);
  const computed = useMemo(
    () => recompute(objects, { angleMode: doc.settings.angleMode }),
    [objects, doc.settings.angleMode],
  );
  const shapeTypeOf = (object: GeometryObject): GeometryObject['type'] =>
    computed[object.id]?.shapeType ?? object.type;
  const isPointLike = (object: GeometryObject): boolean => POINT_LIKE.has(shapeTypeOf(object));
  const isLineLike = (object: GeometryObject): boolean => LINE_LIKE.has(shapeTypeOf(object));
  const isCircleLike = (object: GeometryObject): boolean => CIRCLE_LIKE.has(shapeTypeOf(object));
  const isVectorLike = (object: GeometryObject): boolean => shapeTypeOf(object) === 'vector';
  const selectedObject = selectedObjectId
    ? objects.find((object) => object.id === selectedObjectId)
    : undefined;
  const selectedComputed = selectedObject ? computed[selectedObject.id] : undefined;

  const updateSelectedStyle = (patch: Partial<GeometryObject['style']>) => {
    if (!selectedObject) return;
    updateDoc(
      (current) => ({
        ...current,
        geometry: {
          ...current.geometry,
          objects: current.geometry.objects.map((object) =>
            object.id === selectedObject.id ? { ...object, style: { ...object.style, ...patch } } : object,
          ),
        },
      }),
      { history: false },
    );
  };

  const updateSelectedAttrs = (patch: GeometryObject['attrs']) => {
    if (!selectedObject) return;
    updateDoc(
      (current) => ({
        ...current,
        geometry: {
          ...current.geometry,
          objects: current.geometry.objects.map((object) =>
            object.id === selectedObject.id ? { ...object, attrs: { ...object.attrs, ...patch } } : object,
          ),
        },
      }),
      { history: false },
    );
  };

  const setViewport = useCallback(
    (viewport: ViewportState) => {
      updateDoc((current) => ({ ...current, geometry: { ...current.geometry, viewport } }), {
        history: false,
      });
    },
    [updateDoc],
  );

  const addObjects = (added: GeometryObject[], selectedId?: string) => {
    if (!added.length) return;
    updateDoc(
      (current) => ({
        ...current,
        geometry: {
          ...current.geometry,
          objects: [...current.geometry.objects, ...added],
        },
      }),
      { history: true },
    );
    if (selectedId) selectObject(selectedId);
  };

  const importBackground = async (file: File | undefined) => {
    if (!file) return;
    try {
      const image = await importBackgroundImage(file);
      const fit = fitBackgroundImage(image, doc.geometry.viewport);
      updateDoc(
        (current) => ({
          ...current,
          geometry: {
            ...current.geometry,
            backgroundImage: { dataUrl: image.dataUrl, ...fit },
          },
        }),
        { history: true },
      );
      showToast(t('geometry.background.imported'), 'success');
    } catch {
      showToast(t('geometry.background.failed'), 'error');
    }
  };

  const updateBackground = (patch: Partial<NonNullable<typeof doc.geometry.backgroundImage>>) => {
    updateDoc(
      (current) => {
        if (!current.geometry.backgroundImage) return current;
        return {
          ...current,
          geometry: {
            ...current.geometry,
            backgroundImage: { ...current.geometry.backgroundImage, ...patch },
          },
        };
      },
      { history: false },
    );
  };

  const fitBackground = () => {
    const background = doc.geometry.backgroundImage;
    if (!background) return;
    updateDoc(
      (current) => {
        if (!current.geometry.backgroundImage) return current;
        const aspect = current.geometry.backgroundImage.height / current.geometry.backgroundImage.width;
        const viewWidth = current.geometry.viewport.xMax - current.geometry.viewport.xMin;
        const width = viewWidth * 0.8;
        return {
          ...current,
          geometry: {
            ...current.geometry,
            backgroundImage: {
              ...current.geometry.backgroundImage,
              x: (current.geometry.viewport.xMin + current.geometry.viewport.xMax) / 2,
              y: (current.geometry.viewport.yMin + current.geometry.viewport.yMax) / 2,
              width,
              height: width * aspect,
            },
          },
        };
      },
      { history: true },
    );
  };

  const importGgbFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { importGgb } = await import('../../core/import/ggb');
      const result = importGgb(new Uint8Array(await file.arrayBuffer()), objects);
      if (!result.ok) {
        showToast(t('geometry.ggb.failed'), 'error');
        return;
      }
      const knownSources = new Set(
        doc.graph.expressions.map((expression) => expression.source.trim()),
      );
      const addedExpressions = result.graphSources.filter(
        (source) => !knownSources.has(source),
      ).length;
      updateDoc(
        (current) => {
          const existingSources = new Set(
            current.graph.expressions.map((expression) => expression.source.trim()),
          );
          const additions = result.graphSources
            .filter((source) => !existingSources.has(source))
            .map((source, index) => createGraphExpression(source, current.graph.expressions.length + index));
          return {
            ...current,
            graph: {
              ...current.graph,
              expressions: [...current.graph.expressions, ...additions].slice(-100),
            },
            geometry: {
              ...current.geometry,
              objects: [...current.geometry.objects, ...result.objects].slice(0, 500),
            },
          };
        },
        { history: true },
      );
      showToast(
        t('geometry.ggb.imported', {
          objects: result.objects.length,
          expressions: addedExpressions,
          skipped: result.skipped,
        }),
        'success',
      );
    } catch {
      showToast(t('geometry.ggb.failed'), 'error');
    }
  };

  const importGspFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { importGsp } = await import('../../core/import/gsp');
      const result = importGsp(new Uint8Array(await file.arrayBuffer()), objects);
      if (!result.ok) {
        showToast(t('geometry.gsp.failed'), 'error');
        return;
      }
      updateDoc(
        (current) => ({
          ...current,
          geometry: {
            ...current.geometry,
            objects: [...current.geometry.objects, ...result.objects].slice(0, 500),
            ...(result.viewport ? { viewport: result.viewport } : {}),
          },
        }),
        { history: true },
      );
      showToast(
        t('geometry.gsp.imported', { objects: result.objects.length, skipped: result.skipped }),
        'success',
      );
    } catch {
      showToast(t('geometry.gsp.failed'), 'error');
    }
  };

  const exportGeoJsonNow = () => {
    try {
      const text = exportGeoJson({
        objects,
        computed,
        viewport: doc.geometry.viewport,
        title: doc.title,
      });
      downloadText(text, `${sanitizeFilename(doc.title)}.geojson`, 'application/geo+json');
      showToast(t('geometry.geojson.exported'), 'success');
    } catch {
      showToast(t('toast.exportFailed'), 'error');
    }
  };

  const importGeoJsonFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = importGeoJson(await file.text(), objects);
      if (!result.ok) {
        showToast(t('geometry.geojson.failed'), 'error');
        return;
      }
      updateDoc(
        (current) => ({
          ...current,
          geometry: { ...current.geometry, objects: result.objects },
        }),
        { history: true },
      );
      showToast(
        t('geometry.geojson.imported', { count: result.imported, skipped: result.skipped }),
        'success',
      );
    } catch {
      showToast(t('geometry.geojson.failed'), 'error');
    }
  };

  const copyScript = () => {
    const script = serializeGeometryWorkbook(doc);
    void copyText(script).then((ok) =>
      showToast(ok ? t('geometry.script.copied') : t('toast.shareFailed'), ok ? 'success' : 'error'),
    );
  };

  const importWorkbook = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = parseGeometryWorkbook(await file.text());
      if (!result.ok) {
        showToast(t('geometry.workbook.failed'), 'error');
        return;
      }
      const merged = mergeGeometryWorkbook(doc, result.workbook, (prefix) => createId(prefix));
      if (!merged.objects.length && !merged.macros.length) {
        showToast(t('geometry.workbook.empty'), 'error');
        return;
      }
      updateDoc(
        (current) => ({
          ...current,
          geometry: {
            ...current.geometry,
            objects: [...current.geometry.objects, ...merged.objects],
            macros: [...current.geometry.macros, ...merged.macros],
          },
        }),
        { history: true },
      );
      showToast(
        t('geometry.workbook.imported', {
          objects: merged.objects.length,
          macros: merged.macros.length,
        }),
        'success',
      );
    } catch {
      showToast(t('geometry.workbook.failed'), 'error');
    }
  };

  const toggleReplay = () => {
    setReplayCount((count) => (count === null ? Math.min(1, objects.length) : null));
  };

  const recordMacro = () => {
    if (!selectedObjectId) {
      showToast(t('geometry.macro.select'), 'error');
      return;
    }
    const name = t('geometry.macro.defaultName', { n: doc.geometry.macros.length + 1 });
    const macro = recordGeometryMacro(createId('macro'), name, objects, selectedObjectId);
    if (!macro) {
      showToast(t('geometry.macro.invalid'), 'error');
      return;
    }
    updateDoc(
      (current) => ({
        ...current,
        geometry: { ...current.geometry, macros: [...current.geometry.macros, macro] },
      }),
      { history: true },
    );
    showToast(t('geometry.macro.recorded', { name: macro.name }));
  };

  const insertMacro = (macro: GeometryMacro) => {
    const offset = 0.9 * (macro.uses + 1);
    const clones = instantiateGeometryMacro(
      macro,
      { x: offset, y: offset },
      (prefix) => createId(prefix),
      objects.map((object) => object.name),
    );
    updateDoc(
      (current) => ({
        ...current,
        geometry: {
          ...current.geometry,
          objects: [...current.geometry.objects, ...clones],
          macros: current.geometry.macros.map((candidate) =>
            candidate.id === macro.id ? { ...candidate, uses: candidate.uses + 1 } : candidate,
          ),
        },
      }),
      { history: true },
    );
    const output = clones[clones.length - 1];
    if (output) selectObject(output.id);
    showToast(t('geometry.macro.inserted', { name: macro.name }));
  };

  const updateObjects = (next: GeometryObject[]) => {
    updateDoc((current) => ({ ...current, geometry: { ...current.geometry, objects: next } }), {
      history: true,
    });
  };

  const resolvePoint = (
    hitId: string | null,
    world: Vec2,
    pool: GeometryObject[],
    additions: GeometryObject[],
  ): string | null => {
    if (hitId) {
      const object = pool.find((item) => item.id === hitId);
      return object && isPointLike(object) ? hitId : null;
    }
    const point = createPointAt(world.x, world.y, [...pool, ...additions]);
    additions.push(point);
    return point.id;
  };

  const createTransformed = (
    type: 'reflection' | 'translation' | 'rotation' | 'dilation',
    source: GeometryObject,
    parameterId: string,
    attrs: GeometryObject['attrs'] = {},
  ): GeometryObject => {
    const derived = createDerivedObject(type, [source.id, parameterId], objects, attrs);
    derived.name = nextName(objects, POINT_LIKE.has(shapeTypeOf(source)) ? 'point' : 'circle');
    derived.style = { ...source.style };
    return derived;
  };

  const finishPolygon = () => {
    if (selectedPoints.length < 3) return;
    const polygon = createDerivedObject('polygon', selectedPoints, objects);
    addObjects([polygon], polygon.id);
    setSelectedPoints([]);
  };

  const chooseTool = (next: GeometryTool) => {
    setSelectedPoints([]);
    setConstructionLine(null);
    setConstructionPoint(null);
    setConstructionVector(null);
    setShapeSelection([]);
    setPreviewCursor(null);
    setTool(next);
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedPoints([]);
        setConstructionLine(null);
        setConstructionPoint(null);
        setConstructionVector(null);
        setShapeSelection([]);
      }
      if (event.key === 'Enter' && tool === 'polygon' && selectedPoints.length >= 3) {
        finishPolygon();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, selectedPoints, objects]);

  const handleClick = (world: Vec2, hitId: string | null) => {
    const hitObject = hitId ? objects.find((object) => object.id === hitId) : null;

    if (tool === 'move') {
      selectObject(hitId);
      return;
    }

    if (tool === 'delete') {
      if (!hitObject) return;
      const doomed = descendants(objects, hitObject.id);
      updateDoc(
        (current) => ({
          ...current,
          geometry: {
            ...current.geometry,
            objects: current.geometry.objects.filter((object) => !doomed.has(object.id)),
          },
        }),
        { history: true },
      );
      if (selectedObjectId && doomed.has(selectedObjectId)) selectObject(null);
      return;
    }

    if (tool === 'point') {
      if (hitObject && isPointLike(hitObject)) {
        selectObject(hitObject.id);
        return;
      }
      const point = createPointAt(world.x, world.y, objects);
      addObjects([point], point.id);
      return;
    }

    if (tool === 'glider') {
      if (!hitObject) return;
      if (!isLineLike(hitObject) && !isCircleLike(hitObject)) return;
      const parent = computed[hitObject.id];
      const parameter = parent ? projectToObject(parent, world) : null;
      if (!parameter) {
        showToast(t('geometry.undefined'), 'error');
        return;
      }
      const attrs: GeometryObject['attrs'] = {};
      if (parameter.t !== undefined) attrs.t = parameter.t;
      if (parameter.angle !== undefined) attrs.angle = parameter.angle;
      const glider = createDerivedObject('glider', [hitObject.id], objects, attrs);
      addObjects([glider], glider.id);
      return;
    }

    if (tool === 'reflection') {
      if (!hitObject) return;
      if (!constructionPoint) {
        setConstructionPoint(hitObject.id);
        selectObject(hitObject.id);
        return;
      }
      if (hitObject.id === constructionPoint || !isLineLike(hitObject)) return;
      const source = objects.find((object) => object.id === constructionPoint);
      if (!source) {
        setConstructionPoint(null);
        return;
      }
      const derived = createTransformed('reflection', source, hitObject.id);
      addObjects([derived], derived.id);
      setConstructionPoint(null);
      return;
    }

    if (tool === 'translation') {
      if (!hitObject) return;
      if (!constructionPoint) {
        setConstructionPoint(hitObject.id);
        selectObject(hitObject.id);
        return;
      }
      if (hitObject.id === constructionPoint || !isVectorLike(hitObject)) return;
      const source = objects.find((object) => object.id === constructionPoint);
      if (!source) {
        setConstructionPoint(null);
        return;
      }
      const derived = createTransformed('translation', source, hitObject.id);
      addObjects([derived], derived.id);
      setConstructionPoint(null);
      return;
    }

    if (tool === 'rotation' || tool === 'dilation') {
      if (!constructionPoint) {
        if (!hitObject) return;
        setConstructionPoint(hitObject.id);
        selectObject(hitObject.id);
        return;
      }
      const additions: GeometryObject[] = [];
      const center = resolvePoint(hitId, world, objects, additions);
      if (additions.length) addObjects(additions);
      if (!center) return;
      const source = objects.find((object) => object.id === constructionPoint);
      if (!source) {
        setConstructionPoint(null);
        return;
      }
      const attrs: GeometryObject['attrs'] =
        tool === 'rotation'
          ? { angle: ((Number.isFinite(rotationAngle) ? rotationAngle : 90) * Math.PI) / 180 }
          : {
              factor: Number.isFinite(dilationFactor) && Math.abs(dilationFactor) > 1e-9 ? dilationFactor : 2,
            };
      const derived = createTransformed(tool, source, center, attrs);
      addObjects([derived], derived.id);
      setConstructionPoint(null);
      return;
    }

    if (tool === 'locus') {
      if (!hitObject) return;
      if (!constructionPoint) {
        if (!isPointLike(hitObject)) return;
        setConstructionPoint(hitObject.id);
        selectObject(hitObject.id);
        return;
      }
      if (hitObject.type !== 'glider') return;
      const target = objects.find((object) => object.id === constructionPoint);
      if (!target) {
        setConstructionPoint(null);
        return;
      }
      const locus = createDerivedObject('locus', [target.id, hitObject.id], objects);
      addObjects([locus], locus.id);
      setConstructionPoint(null);
      return;
    }

    if (tool === 'trace') {
      if (!hitObject || !isPointLike(hitObject)) return;
      const point = computed[hitObject.id]?.point;
      const trace = createDerivedObject(
        'trace',
        [hitObject.id],
        objects,
        point ? { path: `${point.x.toFixed(5)},${point.y.toFixed(5)}` } : {},
      );
      addObjects([trace], trace.id);
      return;
    }

    if (tool === 'dotProduct' || tool === 'crossProduct') {
      if (!hitObject || !isVectorLike(hitObject)) return;
      if (!constructionVector) {
        setConstructionVector(hitObject.id);
        selectObject(hitObject.id);
        return;
      }
      if (hitObject.id === constructionVector) return;
      const operation = tool === 'dotProduct' ? 'dot' : 'cross';
      const derived = createDerivedObject('vectorOperation', [constructionVector, hitObject.id], objects, {
        operation,
      });
      addObjects([derived], derived.id);
      setConstructionVector(null);
      return;
    }

    if (tool === 'vectorMagnitude' || tool === 'vectorScale') {
      if (!hitObject || !isVectorLike(hitObject)) return;
      const attrs: GeometryObject['attrs'] =
        tool === 'vectorScale'
          ? {
              operation: 'scale',
              factor: Number.isFinite(vectorScaleFactor) && vectorScaleFactor !== 0 ? vectorScaleFactor : 2,
            }
          : { operation: 'magnitude' };
      const derived = createDerivedObject('vectorOperation', [hitObject.id], objects, attrs);
      addObjects([derived], derived.id);
      return;
    }

    if (tool === 'text') {
      const text = createDerivedObject('text', [], objects, {
        x: world.x,
        y: world.y,
        text: 'Text',
        size: 14,
      });
      addObjects([text], text.id);
      return;
    }

    if (tool === 'dynamicText') {
      if (!hitObject) return;
      const text = createDerivedObject('text', [hitObject.id], objects, {
        dynamic: true,
        size: 14,
      });
      addObjects([text], text.id);
      return;
    }

    if (tool === 'polygon') {
      if (hitObject && isPointLike(hitObject)) {
        if (hitObject.id === selectedPoints[0] && selectedPoints.length >= 3) {
          finishPolygon();
          return;
        }
        if (!selectedPoints.includes(hitObject.id)) {
          setSelectedPoints([...selectedPoints, hitObject.id]);
          selectObject(hitObject.id);
        }
        return;
      }
      const point = createPointAt(world.x, world.y, objects);
      addObjects([point], point.id);
      setSelectedPoints([...selectedPoints, point.id]);
      return;
    }

    if (tool === 'intersection') {
      if (!hitObject) return;
      const valid = isLineLike(hitObject) || isCircleLike(hitObject);
      if (!valid) return;
      const next = [...shapeSelection, hitObject.id].slice(-2);
      if (next.length < 2) {
        setShapeSelection(next);
        selectObject(hitObject.id);
        return;
      }
      const first = computed[next[0]!];
      const second = computed[next[1]!];
      const points = first && second ? findShapeIntersections(first, second) : [];
      if (!points.length) {
        showToast(t('geometry.undefined'), 'error');
        setShapeSelection([]);
        return;
      }
      const created: GeometryObject[] = [];
      for (let index = 0; index < points.length; index += 1) {
        created.push(createDerivedObject('intersection', next, [...objects, ...created], { index }));
      }
      addObjects(created, created[0]?.id);
      setShapeSelection([]);
      return;
    }

    if (tool === 'area') {
      if (!hitObject || shapeTypeOf(hitObject) !== 'polygon') return;
      const area = createDerivedObject('area', [hitObject.id], objects);
      addObjects([area], area.id);
      return;
    }

    if (tool === 'perpendicular' || tool === 'parallel') {
      if (!hitObject) {
        const point = createPointAt(world.x, world.y, objects);
        if (constructionLine) {
          const derived = createDerivedObject(tool, [constructionLine, point.id], [...objects, point]);
          addObjects([point, derived], derived.id);
          setConstructionLine(null);
          setConstructionPoint(null);
        } else {
          addObjects([point], point.id);
          setConstructionPoint(point.id);
        }
        return;
      }
      if (isLineLike(hitObject)) {
        if (constructionPoint) {
          const derived = createDerivedObject(tool, [hitObject.id, constructionPoint], objects);
          addObjects([derived], derived.id);
          setConstructionLine(null);
          setConstructionPoint(null);
        } else {
          setConstructionLine(hitObject.id);
        }
        return;
      }
      if (isPointLike(hitObject)) {
        if (constructionLine) {
          const derived = createDerivedObject(tool, [constructionLine, hitObject.id], objects);
          addObjects([derived], derived.id);
          setConstructionLine(null);
          setConstructionPoint(null);
        } else {
          setConstructionPoint(hitObject.id);
        }
      }
      return;
    }

    // Two- and three-point constructions.
    const additions: GeometryObject[] = [];
    const selection = [...selectedPoints];
    const resolved = resolvePoint(hitId, world, objects, additions);
    if (!resolved || selection.includes(resolved)) {
      if (additions.length) addObjects(additions);
      return;
    }
    selection.push(resolved);

    const required =
      tool === 'angle' ||
      tool === 'angleBisector' ||
      tool === 'circumcircle' ||
      tool === 'arc' ||
      tool === 'sector' ||
      tool === 'ellipse' ||
      tool === 'hyperbola' ||
      tool === 'circularSegment'
        ? 3
        : 2;

    if (selection.length >= required) {
      const derived = createDerivedObject(
        tool as
          | 'segment'
          | 'line'
          | 'ray'
          | 'circle'
          | 'midpoint'
          | 'angle'
          | 'distance'
          | 'perpendicularBisector'
          | 'angleBisector'
          | 'circumcircle'
          | 'arc'
          | 'sector'
          | 'ellipse'
          | 'parabola'
          | 'hyperbola'
          | 'circularSegment'
          | 'vector',
        selection,
        [...objects, ...additions],
      );
      if (tool === 'circle' || tool === 'sector' || tool === 'ellipse' || tool === 'circularSegment') {
        derived.style.fill = true;
      }
      additions.push(derived);
      addObjects(additions, derived.id);
      setSelectedPoints([]);
    } else {
      addObjects(additions);
      setSelectedPoints(selection);
      if (resolved && hitId) selectObject(resolved);
    }
  };

  const onDragPoint = (id: string, point: Vec2) => {
    if (selectedObjectId !== id) selectObject(id);
    updateDoc(
      (current) => {
        const target = current.geometry.objects.find((object) => object.id === id);
        if (!target) return current;
        let attrs: GeometryObject['attrs'] = { ...target.attrs, x: point.x, y: point.y };
        if (target.type === 'glider') {
          const parentId = target.parents[0];
          const parentComputed = parentId
            ? recompute(current.geometry.objects, { angleMode: current.settings.angleMode })[parentId]
            : undefined;
          const parameter = parentComputed ? projectToObject(parentComputed, point) : null;
          if (!parameter) return current;
          attrs = { ...target.attrs, ...parameter };
        }
        const nextObjects = current.geometry.objects.map((object) =>
          object.id === id ? { ...object, attrs } : object,
        );
        if (!nextObjects.some((object) => object.type === 'trace')) {
          return { ...current, geometry: { ...current.geometry, objects: nextObjects } };
        }
        // Trace the actual (possibly constrained) positions after the drag
        // update, so gliders and derived points record their true path.
        const sampled = recompute(
          nextObjects.filter((object) => object.type !== 'locus'),
          { angleMode: current.settings.angleMode },
        );
        const traced = nextObjects.map((object) => {
          if (object.type !== 'trace') return object;
          const parentId = object.parents[0];
          const parentPoint = parentId ? sampled[parentId]?.point : null;
          if (!parentPoint) return object;
          const path = appendTracePath(object.attrs.path, parentPoint);
          return path === object.attrs.path ? object : { ...object, attrs: { ...object.attrs, path } };
        });
        return { ...current, geometry: { ...current.geometry, objects: traced } };
      },
      { history: false },
    );
  };

  const preview = useMemo<GeometryPreview | null>(() => {
    if (
      tool === 'move' ||
      tool === 'delete' ||
      tool === 'intersection' ||
      tool === 'perpendicular' ||
      tool === 'parallel' ||
      tool === 'glider' ||
      tool === 'reflection' ||
      tool === 'translation' ||
      tool === 'rotation' ||
      tool === 'dilation' ||
      tool === 'locus' ||
      tool === 'trace' ||
      tool === 'text' ||
      tool === 'dynamicText' ||
      tool === 'dotProduct' ||
      tool === 'crossProduct' ||
      tool === 'vectorMagnitude' ||
      tool === 'vectorScale' ||
      tool === 'area'
    ) {
      return null;
    }
    if (tool === 'point') {
      return previewCursor ? { tool, points: [previewCursor], cursor: null } : null;
    }
    const points = selectedPoints
      .map((id) => computed[id]?.point)
      .filter((point): point is Vec2 => Boolean(point));
    if (!points.length && !previewCursor) return null;
    return {
      tool,
      points: points.length ? points : previewCursor ? [previewCursor] : [],
      cursor: points.length ? previewCursor : null,
    };
  }, [tool, selectedPoints, computed, previewCursor]);

  const measurements = objects
    .map((object) => ({ object, computed: computed[object.id] }))
    .filter((item) => item.computed?.measurement)
    .slice(0, 8);

  const steps = constructionSteps(objects, computed);
  const hintKey = `geometry.hint.${tool}` as TranslationKey;

  return (
    <>
      <aside className={`workspace-panel ${panelOpen ? 'is-open' : ''}`}>
        <header className="panel__header">
          <div className="panel__eyebrow">
            <span className="eyebrow">{t('workspace.geometry.subtitle')}</span>
            <div className="panel__actions">
              <IconButton
                icon="code"
                label={t('geometry.script.open')}
                size={15}
                onClick={() => setScriptOpen(true)}
              />
              <IconButton
                icon="sparkle"
                label={t('examples.open')}
                size={15}
                onClick={() => setDialog('examples', true)}
              />
            </div>
          </div>
          <div className="panel__title-row">
            <h2 className="panel__title">{t('workspace.geometry')}</h2>
            <span className="panel__count mono">{t('status.objects', { count: objects.length })}</span>
          </div>
          <div className="panel__tabs" role="tablist" aria-label={t('workspace.geometry')}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'objects'}
              className="panel__tab"
              onClick={() => setTab('objects')}
            >
              {t('geometry.objects')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'steps'}
              className="panel__tab"
              onClick={() => setTab('steps')}
            >
              {t('geometry.protocol')}
            </button>
          </div>
        </header>

        <div className="panel__body panel__body--flush geometry-panel">
          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.tools')}</h3>
              <span className="eyebrow">{t('status.tool')}</span>
            </div>
            <div className="tool-grid" role="toolbar" aria-label={t('geometry.tools')}>
              {GEOMETRY_TOOLS.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  className={`tool-button ${tool === spec.id ? 'is-active' : ''}`}
                  aria-pressed={tool === spec.id}
                  onClick={() => chooseTool(spec.id)}
                  title={`${t(`geometry.tool.${spec.id}` as TranslationKey)} · ${spec.short}`}
                >
                  <Icon name={TOOL_ICONS[spec.id]} size={17} />
                  <span>{t(`geometry.tool.${spec.id}` as TranslationKey)}</span>
                </button>
              ))}
            </div>
          </section>

          {tab === 'objects' ? (
            <>
              {measurements.length ? (
                <section className="panel__section">
                  <div className="section-title">
                    <h3>{t('geometry.measurements')}</h3>
                  </div>
                  <div className="measurement-list">
                    {measurements.map(({ object, computed: item }) => (
                      <button
                        key={object.id}
                        type="button"
                        className="measurement"
                        onClick={() => selectObject(object.id)}
                      >
                        <span
                          className="measurement__name"
                          style={{ color: `color-mix(in srgb, ${object.style.color} 70%, var(--text))` }}
                        >
                          {object.name}
                        </span>
                        <span className="mono">{item?.measurement?.text}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="panel__section">
                <div className="section-title">
                  <h3>{t('geometry.objects')}</h3>
                  <span className="eyebrow">{objects.length}</span>
                </div>
                {objects.length === 0 ? (
                  <div className="empty-state">
                    <h3>{t('geometry.empty')}</h3>
                    <p>{t('geometry.help.body')}</p>
                  </div>
                ) : (
                  <div className="object-list">
                    {objects.map((object) => {
                      const item = computed[object.id];
                      return (
                        <div
                          key={object.id}
                          className={`object-row ${selectedObjectId === object.id ? 'is-selected' : ''} ${
                            object.style.hidden ? 'is-hidden' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="object-row__main"
                            onClick={() => selectObject(object.id)}
                          >
                            <span className="object-dot" style={{ background: object.style.color }} />
                            <span className="object-name">{object.name}</span>
                            <span className="object-detail">
                              {item ? (
                                object.type === 'text' ? (
                                  describeObject(item)
                                ) : (
                                  <StaticFormula source={describeObject(item)} />
                                )
                              ) : (
                                t('geometry.undefined')
                              )}
                            </span>
                          </button>
                          <div className="object-row__actions">
                            <button
                              type="button"
                              className="expr-action"
                              title={object.style.hidden ? t('common.show') : t('geometry.object.hide')}
                              aria-label={object.style.hidden ? t('common.show') : t('geometry.object.hide')}
                              onClick={() => {
                                updateObjects(
                                  objects.map((candidate) =>
                                    candidate.id === object.id
                                      ? {
                                          ...candidate,
                                          style: { ...candidate.style, hidden: !candidate.style.hidden },
                                        }
                                      : candidate,
                                  ),
                                );
                              }}
                            >
                              <Icon name={object.style.hidden ? 'eyeOff' : 'eye'} size={13} />
                            </button>
                            <button
                              type="button"
                              className="expr-action expr-action--danger"
                              title={t('geometry.object.delete')}
                              aria-label={t('geometry.object.delete')}
                              onClick={() => {
                                const doomed = descendants(objects, object.id);
                                updateObjects(objects.filter((candidate) => !doomed.has(candidate.id)));
                                if (selectedObjectId && doomed.has(selectedObjectId)) selectObject(null);
                              }}
                            >
                              <Icon name="trash" size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {selectedObject ? (
                <section className="panel__section">
                  <div className="section-title">
                    <h3>{t('geometry.style')}</h3>
                    <span className="eyebrow">{selectedObject.name}</span>
                  </div>
                  <div className="style-editor">
                    <label className="style-row">
                      <span>{t('geometry.style.color')}</span>
                      <input
                        type="color"
                        value={selectedObject.style.color}
                        onFocus={beginTransaction}
                        onChange={(event) => updateSelectedStyle({ color: event.target.value })}
                        aria-label={t('geometry.style.color')}
                      />
                    </label>
                    <label className="style-row">
                      <span>{t('geometry.style.width')}</span>
                      <input
                        type="range"
                        min="1"
                        max="8"
                        step="0.5"
                        value={selectedObject.style.width}
                        onFocus={beginTransaction}
                        onChange={(event) => updateSelectedStyle({ width: Number(event.target.value) })}
                        aria-label={t('geometry.style.width')}
                      />
                    </label>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={selectedObject.style.label}
                        onChange={(event) => updateSelectedStyle({ label: event.target.checked })}
                      />
                      <span>{t('geometry.style.label')}</span>
                    </label>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={selectedObject.style.fill}
                        onChange={(event) => updateSelectedStyle({ fill: event.target.checked })}
                      />
                      <span>{t('geometry.style.fill')}</span>
                    </label>
                  </div>
                  {selectedObject.type === 'text' ? (
                    <div className="style-editor">
                      {selectedObject.attrs.dynamic === true ? (
                        <p className="hint">{selectedComputed?.text?.content ?? t('geometry.undefined')}</p>
                      ) : (
                        <label className="style-row style-row--stack">
                          <span>{t('geometry.text.content')}</span>
                          <textarea
                            className="textarea"
                            rows={2}
                            value={
                              typeof selectedObject.attrs.text === 'string' ? selectedObject.attrs.text : ''
                            }
                            onFocus={beginTransaction}
                            onChange={(event) => updateSelectedAttrs({ text: event.target.value })}
                          />
                        </label>
                      )}
                      <label className="style-row">
                        <span>{t('geometry.text.size')}</span>
                        <input
                          className="input input--mono"
                          type="number"
                          min="8"
                          max="48"
                          value={
                            typeof selectedObject.attrs.size === 'number' ? selectedObject.attrs.size : 14
                          }
                          onFocus={beginTransaction}
                          onChange={(event) => updateSelectedAttrs({ size: Number(event.target.value) })}
                          aria-label={t('geometry.text.size')}
                        />
                      </label>
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          ) : (
            <section className="panel__section">
              <input
                ref={workbookInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                aria-label={t('geometry.workbook.import')}
                onChange={(event) => {
                  void importWorkbook(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <div className="section-title">
                <h3>{t('geometry.protocol')}</h3>
                <div className="protocol-actions">
                  <IconButton
                    icon="copy"
                    size={14}
                    label={t('geometry.script.copy')}
                    onClick={copyScript}
                    disabled={!objects.length}
                  />
                  <IconButton
                    icon="folder"
                    size={14}
                    label={t('geometry.workbook.import')}
                    onClick={() => workbookInputRef.current?.click()}
                  />
                  <IconButton
                    icon={replayCount === null ? 'play' : 'pause'}
                    size={14}
                    label={replayCount === null ? t('geometry.replay.start') : t('geometry.replay.stop')}
                    onClick={toggleReplay}
                    disabled={!objects.length}
                  />
                  <span className="eyebrow">
                    {replayCount === null ? steps.length : `${replayCount}/${objects.length}`}
                  </span>
                </div>
              </div>
              {steps.length === 0 ? (
                <p className="hint">{t('geometry.protocol.empty')}</p>
              ) : (
                <ol className="protocol-list">
                  {steps.map((step) => (
                    <li key={step.id} className={selectedObjectId === step.id ? 'is-selected' : ''}>
                      <button type="button" onClick={() => selectObject(step.id)}>
                        <span className="protocol-index mono">{step.index}</span>
                        <span className="protocol-name">{step.name}</span>
                        <span className="protocol-detail">
                          {step.type === 'text' ? step.detail : <StaticFormula source={step.detail} />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.geojson')}</h3>
              <span className="eyebrow">RFC 7946</span>
            </div>
            <input
              ref={geojsonInputRef}
              type="file"
              accept=".geojson,application/geo+json"
              className="sr-only"
              aria-label={t('geometry.geojson.import')}
              onChange={(event) => {
                void importGeoJsonFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <div className="geometry-background-actions">
              <Button size="sm" variant="secondary" icon="download" onClick={exportGeoJsonNow}>
                {t('geometry.geojson.export')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon="folder"
                onClick={() => geojsonInputRef.current?.click()}
              >
                {t('geometry.geojson.import')}
              </Button>
            </div>
            <p className="hint">{t('geometry.geojson.hint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.ggb')}</h3>
              <span className="eyebrow">.ggb</span>
            </div>
            <input
              ref={ggbInputRef}
              type="file"
              accept=".ggb,application/zip"
              className="sr-only"
              aria-label={t('geometry.ggb.import')}
              onChange={(event) => {
                void importGgbFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button size="sm" variant="secondary" icon="folder" onClick={() => ggbInputRef.current?.click()}>
              {t('geometry.ggb.import')}
            </Button>
            <p className="hint">{t('geometry.ggb.hint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.gsp')}</h3>
              <span className="eyebrow">.gsp</span>
            </div>
            <input
              ref={gspInputRef}
              type="file"
              accept=".gsp,application/octet-stream"
              className="sr-only"
              aria-label={t('geometry.gsp.import')}
              onChange={(event) => {
                void importGspFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button size="sm" variant="secondary" icon="folder" onClick={() => gspInputRef.current?.click()}>
              {t('geometry.gsp.import')}
            </Button>
            <p className="hint">{t('geometry.gsp.hint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.background')}</h3>
              {doc.geometry.backgroundImage ? (
                <IconButton
                  icon="trash"
                  size={14}
                  label={t('geometry.background.remove')}
                  onClick={() =>
                    updateDoc(
                      (current) => ({
                        ...current,
                        geometry: { ...current.geometry, backgroundImage: null },
                      }),
                      { history: true },
                    )
                  }
                />
              ) : null}
            </div>
            <input
              ref={backgroundInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t('geometry.background.import')}
              onChange={(event) => {
                void importBackground(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            {doc.geometry.backgroundImage ? (
              <>
                <img
                  className="geometry-background-thumb"
                  src={doc.geometry.backgroundImage.dataUrl}
                  alt={t('geometry.background.preview')}
                />
                <div className="geometry-background-grid">
                  {(
                    [
                      ['x', t('geometry.background.x')],
                      ['y', t('geometry.background.y')],
                      ['width', t('geometry.background.width')],
                      ['height', t('geometry.background.height')],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="geometry-background-field">
                      <span>{label}</span>
                      <input
                        className="input input--mono"
                        type="number"
                        step="0.1"
                        value={doc.geometry.backgroundImage![key]}
                        onFocus={beginTransaction}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          updateBackground({
                            [key]:
                              key === 'width' || key === 'height'
                                ? Math.min(100, Math.max(0.1, value || 0.1))
                                : Number.isFinite(value)
                                  ? value
                                  : 0,
                          });
                        }}
                        aria-label={label}
                      />
                    </label>
                  ))}
                </div>
                <label className="geometry-background-opacity">
                  <span>{t('geometry.background.opacity')}</span>
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.05"
                    value={doc.geometry.backgroundImage.opacity}
                    onChange={(event) => updateBackground({ opacity: Number(event.target.value) })}
                    aria-label={t('geometry.background.opacity')}
                  />
                </label>
                <div className="geometry-background-actions">
                  <Button size="sm" variant="ghost" onClick={fitBackground}>
                    {t('geometry.background.fit')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => backgroundInputRef.current?.click()}>
                    {t('geometry.background.replace')}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="hint">{t('geometry.background.hint')}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  icon="image"
                  onClick={() => backgroundInputRef.current?.click()}
                >
                  {t('geometry.background.import')}
                </Button>
              </>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('geometry.macros')}</h3>
              <Button
                size="sm"
                variant="ghost"
                icon="copy"
                onClick={recordMacro}
                disabled={!selectedObjectId}
              >
                {t('geometry.macro.record')}
              </Button>
            </div>
            {doc.geometry.macros.length ? (
              <div className="macro-list">
                {doc.geometry.macros.map((macro) => (
                  <div key={macro.id} className="macro-row">
                    <div className="macro-row__info">
                      <strong>{macro.name}</strong>
                      <span className="mono">
                        {t('geometry.macro.meta', {
                          objects: macro.objects.length,
                          uses: macro.uses,
                        })}
                      </span>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => insertMacro(macro)}>
                      {t('geometry.macro.insert')}
                    </Button>
                    <IconButton
                      icon="trash"
                      size={14}
                      label={t('geometry.macro.delete')}
                      onClick={() =>
                        updateDoc(
                          (current) => ({
                            ...current,
                            geometry: {
                              ...current.geometry,
                              macros: current.geometry.macros.filter(
                                (candidate) => candidate.id !== macro.id,
                              ),
                            },
                          }),
                          { history: true },
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint">{t('geometry.macro.empty')}</p>
            )}
          </section>
        </div>

        <footer className="panel__footer">
          <label className="check-row">
            <input
              type="checkbox"
              checked={doc.geometry.showGrid}
              onChange={(event) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    geometry: { ...current.geometry, showGrid: event.target.checked },
                  }),
                  { history: true },
                )
              }
            />
            <span>{t('geometry.showGrid')}</span>
          </label>
          <span className="mono">{t('geometry.snap')}</span>
        </footer>
      </aside>

      <div className="geometry-hint canvas-badge canvas-hint">
        <span className="canvas-hint__dot" />
        <span>
          <strong>{t(`geometry.tool.${tool}` as TranslationKey)}</strong> · {t(hintKey)}
        </span>
        {tool === 'rotation' ? (
          <label className="geometry-hint__field">
            <span>{t('geometry.rotation.angle')}</span>
            <input
              className="input input--mono"
              type="number"
              step="15"
              value={rotationAngle}
              onChange={(event) => setRotationAngle(Number(event.target.value))}
              aria-label={t('geometry.rotation.angle')}
            />
          </label>
        ) : null}
        {tool === 'dilation' ? (
          <label className="geometry-hint__field">
            <span>{t('geometry.dilation.factor')}</span>
            <input
              className="input input--mono"
              type="number"
              step="0.1"
              value={dilationFactor}
              onChange={(event) => setDilationFactor(Number(event.target.value))}
              aria-label={t('geometry.dilation.factor')}
            />
          </label>
        ) : null}
        {tool === 'vectorScale' ? (
          <label className="geometry-hint__field">
            <span>{t('geometry.vectorScale.factor')}</span>
            <input
              className="input input--mono"
              type="number"
              step="0.1"
              value={vectorScaleFactor}
              onChange={(event) => setVectorScaleFactor(Number(event.target.value))}
              aria-label={t('geometry.vectorScale.factor')}
            />
          </label>
        ) : null}
        {replayCount !== null ? (
          <span className="geometry-hint__count mono">
            {replayCount}/{objects.length}
          </span>
        ) : selectedPoints.length ? (
          <span className="geometry-hint__count mono">{selectedPoints.length}</span>
        ) : null}
        {tool === 'polygon' && selectedPoints.length >= 3 ? (
          <Button size="sm" variant="secondary" onClick={finishPolygon}>
            {t('common.confirm')}
          </Button>
        ) : null}
        {selectedPoints.length || constructionLine || constructionPoint || shapeSelection.length ? (
          <button
            type="button"
            className="geometry-hint__cancel"
            onClick={() => {
              setSelectedPoints([]);
              setConstructionLine(null);
              setConstructionPoint(null);
              setConstructionVector(null);
              setShapeSelection([]);
            }}
          >
            {t('common.cancel')}
          </button>
        ) : null}
      </div>

      <GeometryCanvas
        objects={displayObjects}
        computed={computed}
        backgroundImage={doc.geometry.backgroundImage}
        viewport={doc.geometry.viewport}
        theme={doc.settings.theme}
        contrast={doc.settings.highContrast}
        presentation={doc.settings.presentation}
        selectedId={selectedObjectId}
        tool={tool}
        ignoreHitId={tool === 'intersection' && shapeSelection.length === 1 ? shapeSelection[0] : null}
        showGrid={doc.geometry.showGrid}
        preview={preview}
        onClick={handleClick}
        onDragStart={beginTransaction}
        onDragPoint={onDragPoint}
        onViewportChange={setViewport}
        onCursor={(point) => {
          setCursor(point);
          if (tool !== 'move' && tool !== 'delete') setPreviewCursor(point);
        }}
      />
      <GeometryScriptDialog open={scriptOpen} onClose={() => setScriptOpen(false)} />
    </>
  );
}
