import { useEffect, useRef, useState } from 'react';
import type {
  CurveDefinition,
  ImplicitSurfaceDefinition,
  ParametricSurfaceDefinition,
  SurfaceDefinition,
  ThreeGeometryObject,
  ThreeGeometryType,
  ThreePoint,
} from '../../core/document/types';
import { PALETTE } from '../../core/document/types';
import { createId } from '../../core/document/defaults';
import { applyThreeTransform, nextThreeName, triangleIndices } from '../../core/three/objects';
import { buildImplicitSurface } from '../../core/three/implicit';
import { buildParametricSurface, buildSurface } from '../../core/three/surface';
import { countTriangles, meshesToObj, meshesToStl } from '../../core/three/export';
import type { ExportMesh } from '../../core/three/export';
import { downloadText, sanitizeFilename } from '../../core/export/png';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { Button, IconButton, Switch } from '../../components/ui';
import { Icon } from '../../components/Icons';
import FormulaField from '../../components/FormulaField';
import StaticLatex from '../../components/StaticLatex';
import { formatNumber } from '../../core/math';
import { ThreeCanvas } from './ThreeCanvas';
import {
  compileImplicitSurface,
  compileSurface,
  defaultImplicitSurfaceSource,
  defaultParametricSurfaceSource,
  parseCurve3D,
  parseParametricSurface,
} from './threeUtils';

const SURFACE_PLACEHOLDER = 'sin(x) cos(y)';
const CURVE_PLACEHOLDER = '(cos(t), sin(t), t / 4)';

export function ThreeWorkspace() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const beginTransaction = useAppStore((state) => state.beginTransaction);
  const setDialog = useAppStore((state) => state.setDialog);
  const showToast = useAppStore((state) => state.showToast);
  const panelOpen = useAppStore((state) => state.panelOpen);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [autoRange, setAutoRange] = useState({ min: -1, max: 1 });
  const [resetSignal, setResetSignal] = useState(0);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timeRef = useRef(0);

  const three = doc.three;

  const setTimeline = (value: number) => {
    timeRef.current = value;
    setTime(value);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      let next = timeRef.current + three.animation.speed * 0.1;
      if (next >= three.animation.duration) {
        if (three.animation.loop) {
          next %= three.animation.duration;
        } else {
          next = three.animation.duration;
          setPlaying(false);
        }
      }
      timeRef.current = next;
      setTime(next);
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, three.animation.duration, three.animation.loop, three.animation.speed]);

  const updateThree = (updater: (current: typeof doc.three) => typeof doc.three, history = true) => {
    updateDoc((current) => ({ ...current, three: updater(current.three) }), { history });
  };

  const updateSurfaceSource = (id: string, source: string) => {
    updateThree(
      (current) => ({
        ...current,
        surfaces: current.surfaces.map((surface) => (surface.id === id ? { ...surface, source } : surface)),
      }),
      false,
    );
  };

  const updateCurveSource = (id: string, source: string) => {
    updateThree(
      (current) => ({
        ...current,
        curves: current.curves.map((curve) => (curve.id === id ? { ...curve, source } : curve)),
      }),
      false,
    );
  };

  const addSurface = () => {
    const surface: SurfaceDefinition = {
      id: createId('surf'),
      source: SURFACE_PLACEHOLDER,
      color: PALETTE[three.surfaces.length % PALETTE.length] ?? PALETTE[0],
      hidden: false,
    };
    updateThree((current) => ({ ...current, surfaces: [...current.surfaces, surface] }));
  };

  const addParametricSurface = () => {
    const surface: ParametricSurfaceDefinition = {
      id: createId('psurf'),
      source: defaultParametricSurfaceSource(),
      color:
        PALETTE[(three.surfaces.length + three.parametricSurfaces.length + 4) % PALETTE.length] ?? PALETTE[4],
      hidden: false,
      uMin: 0,
      uMax: Math.PI * 2,
      vMin: 0,
      vMax: Math.PI * 2,
    };
    updateThree((current) => ({
      ...current,
      parametricSurfaces: [...current.parametricSurfaces, surface],
    }));
  };

  const updateParametricSource = (id: string, source: string) => {
    updateThree(
      (current) => ({
        ...current,
        parametricSurfaces: current.parametricSurfaces.map((surface) =>
          surface.id === id ? { ...surface, source } : surface,
        ),
      }),
      false,
    );
  };

  const updateParametricRange = (id: string, key: 'uMin' | 'uMax' | 'vMin' | 'vMax', value: number) => {
    updateThree(
      (current) => ({
        ...current,
        parametricSurfaces: current.parametricSurfaces.map((surface) => {
          if (surface.id !== id) return surface;
          const next = { ...surface, [key]: Number.isFinite(value) ? value : 0 };
          if (key === 'uMin') next.uMax = Math.max(next.uMax, next.uMin + 0.001);
          if (key === 'uMax') next.uMin = Math.min(next.uMin, next.uMax - 0.001);
          if (key === 'vMin') next.vMax = Math.max(next.vMax, next.vMin + 0.001);
          if (key === 'vMax') next.vMin = Math.min(next.vMin, next.vMax - 0.001);
          return next;
        }),
      }),
      false,
    );
  };

  const addImplicitSurface = () => {
    const surface: ImplicitSurfaceDefinition = {
      id: createId('implicit'),
      source: defaultImplicitSurfaceSource(),
      color:
        PALETTE[(three.surfaces.length + three.implicitSurfaces.length + 3) % PALETTE.length] ?? PALETTE[3],
      hidden: false,
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
      zMin: -5,
      zMax: 5,
    };
    updateThree((current) => ({
      ...current,
      implicitSurfaces: [...current.implicitSurfaces, surface],
    }));
  };

  const updateImplicitSource = (id: string, source: string) => {
    updateThree(
      (current) => ({
        ...current,
        implicitSurfaces: current.implicitSurfaces.map((surface) =>
          surface.id === id ? { ...surface, source } : surface,
        ),
      }),
      false,
    );
  };

  const updateImplicitRange = (
    id: string,
    key: 'xMin' | 'xMax' | 'yMin' | 'yMax' | 'zMin' | 'zMax',
    value: number,
  ) => {
    updateThree(
      (current) => ({
        ...current,
        implicitSurfaces: current.implicitSurfaces.map((surface) => {
          if (surface.id !== id) return surface;
          const next = { ...surface, [key]: Number.isFinite(value) ? value : 0 };
          if (key === 'xMin') next.xMax = Math.max(next.xMax, next.xMin + 0.001);
          if (key === 'xMax') next.xMin = Math.min(next.xMin, next.xMax - 0.001);
          if (key === 'yMin') next.yMax = Math.max(next.yMax, next.yMin + 0.001);
          if (key === 'yMax') next.yMin = Math.min(next.yMin, next.yMax - 0.001);
          if (key === 'zMin') next.zMax = Math.max(next.zMax, next.zMin + 0.001);
          if (key === 'zMax') next.zMin = Math.min(next.zMin, next.zMax - 0.001);
          return next;
        }),
      }),
      false,
    );
  };

  const addCurve = () => {
    const curve: CurveDefinition = {
      id: createId('curve'),
      source: CURVE_PLACEHOLDER,
      color: PALETTE[(three.surfaces.length + three.curves.length + 2) % PALETTE.length] ?? PALETTE[2],
      hidden: false,
      tMin: 0,
      tMax: Math.PI * 2,
      trace: false,
    };
    updateThree((current) => ({ ...current, curves: [...current.curves, curve] }));
  };

  const cycleColor = (kind: 'surface' | 'parametric' | 'implicit' | 'curve', id: string) => {
    updateThree((current) => {
      const list =
        kind === 'surface'
          ? current.surfaces
          : kind === 'parametric'
            ? current.parametricSurfaces
            : kind === 'implicit'
              ? current.implicitSurfaces
              : current.curves;
      const item = list.find((candidate) => candidate.id === id);
      if (!item) return current;
      const index = PALETTE.findIndex((color) => color === item.color);
      const color = PALETTE[(index + 1) % PALETTE.length] ?? PALETTE[0];
      if (kind === 'surface') {
        return {
          ...current,
          surfaces: current.surfaces.map((candidate) =>
            candidate.id === id ? { ...candidate, color } : candidate,
          ),
        };
      }
      if (kind === 'parametric') {
        return {
          ...current,
          parametricSurfaces: current.parametricSurfaces.map((candidate) =>
            candidate.id === id ? { ...candidate, color } : candidate,
          ),
        };
      }
      if (kind === 'implicit') {
        return {
          ...current,
          implicitSurfaces: current.implicitSurfaces.map((candidate) =>
            candidate.id === id ? { ...candidate, color } : candidate,
          ),
        };
      }
      return {
        ...current,
        curves: current.curves.map((candidate) =>
          candidate.id === id ? { ...candidate, color } : candidate,
        ),
      };
    });
  };

  const addGeometryObject = (type: ThreeGeometryType) => {
    const points: ThreePoint[] =
      type === 'point'
        ? [[0, 1, 0]]
        : type === 'segment'
          ? [
              [-2, 0.5, 0],
              [2, 0.5, 0],
            ]
          : type === 'line'
            ? [
                [-3, 0, -2],
                [3, 0, 2],
              ]
            : type === 'vector'
              ? [
                  [0, 0, 0],
                  [2, 2, 1],
                ]
              : [
                  [0, 0, 0],
                  [3, 0, 0],
                  [0, 0, 3],
                ];
    const object: ThreeGeometryObject = {
      id: createId('three'),
      type,
      name: nextThreeName(three.objects, type),
      color:
        PALETTE[(three.surfaces.length + three.curves.length + three.objects.length) % PALETTE.length] ??
        PALETTE[0],
      hidden: false,
      points,
    };
    updateThree((current) => ({ ...current, objects: [...current.objects, object] }));
    setSelectedObjectId(object.id);
  };

  const updateGeometryObject = (
    id: string,
    updater: (object: ThreeGeometryObject) => ThreeGeometryObject,
  ) => {
    updateThree(
      (current) => ({
        ...current,
        objects: current.objects.map((object) => (object.id === id ? updater(object) : object)),
      }),
      false,
    );
  };

  const updateGeometryPoint = (id: string, pointIndex: number, axis: 0 | 1 | 2, value: number) => {
    updateGeometryObject(id, (object) => ({
      ...object,
      points: object.points.map((point, index) => {
        if (index !== pointIndex) return point;
        const next: ThreePoint = [...point];
        next[axis] = Number.isFinite(value) ? value : 0;
        return next;
      }),
    }));
  };

  const updateTransform = (kind: 'translate' | 'rotate', axis: 0 | 1 | 2, value: number) => {
    updateThree((current) => {
      const next: ThreePoint = [...current.transform[kind]];
      next[axis] = Number.isFinite(value) ? value : 0;
      return { ...current, transform: { ...current.transform, [kind]: next } };
    }, false);
  };

  const mapHeights = (positions: Float32Array, zMin: number, zMax: number): Float32Array => {
    const mapped = new Float32Array(positions);
    for (let index = 0; index < mapped.length; index += 3) {
      const z = mapped[index + 1] ?? 0;
      let value = z;
      if (three.zRange) {
        const span = zMax - zMin;
        const ratio = span < 1e-9 ? 0.5 : (z - zMin) / span;
        value = three.zRange[0] + ratio * (three.zRange[1] - three.zRange[0]);
      }
      mapped[index + 1] = value * three.zScale;
    }
    return mapped;
  };

  const buildExportMeshes = (): ExportMesh[] => {
    const meshes: ExportMesh[] = [];
    three.surfaces.forEach((surface, index) => {
      if (surface.hidden) return;
      const compiled = compileSurface(surface.source);
      if (!compiled) return;
      const mesh = buildSurface(compiled, { xMin: -7, xMax: 7, yMin: -7, yMax: 7 }, three.resolution, {
        time,
      });
      if (!mesh.validCells) return;
      meshes.push({
        name: `${surface.source || `surface_${index + 1}`}`,
        positions: mapHeights(mesh.positions, mesh.zMin, mesh.zMax),
        indices: mesh.indices,
      });
    });
    three.parametricSurfaces.forEach((surface, index) => {
      if (surface.hidden) return;
      const parsed = parseParametricSurface(surface.source);
      if (!parsed) return;
      const mesh = buildParametricSurface(
        parsed.x,
        parsed.y,
        parsed.z,
        [surface.uMin, surface.uMax],
        [surface.vMin, surface.vMax],
        Math.min(120, three.resolution),
        { time },
      );
      if (!mesh.validCells) return;
      meshes.push({
        name: `parametric_${index + 1}`,
        positions: mapHeights(mesh.positions, mesh.zMin, mesh.zMax),
        indices: mesh.indices,
      });
    });
    three.implicitSurfaces.forEach((surface, index) => {
      if (surface.hidden) return;
      const compiled = compileImplicitSurface(surface.source);
      if (!compiled) return;
      const mesh = buildImplicitSurface(
        compiled,
        {
          xMin: surface.xMin,
          xMax: surface.xMax,
          yMin: surface.yMin,
          yMax: surface.yMax,
          zMin: surface.zMin,
          zMax: surface.zMax,
        },
        Math.min(48, three.resolution),
        { time },
      );
      if (!mesh.triangles) return;
      meshes.push({
        name: `implicit_${index + 1}`,
        positions: mapHeights(mesh.positions, surface.zMin, surface.zMax),
        indices: mesh.indices,
      });
    });
    three.objects.forEach((object) => {
      if (object.hidden || object.type !== 'polygon') return;
      const points = object.points.map((point) => applyThreeTransform(point, three.transform));
      const positions = new Float32Array(points.length * 3);
      points.forEach((point, index) => {
        positions[index * 3] = point[0];
        positions[index * 3 + 1] = point[1];
        positions[index * 3 + 2] = point[2];
      });
      meshes.push({ name: object.name, positions, indices: triangleIndices(points.length) });
    });
    return meshes;
  };

  const exportThree = (format: 'stl' | 'obj') => {
    const meshes = buildExportMeshes();
    if (!meshes.length) {
      showToast(t('three.export.empty'), 'error');
      return;
    }
    const text = format === 'stl' ? meshesToStl(meshes, doc.title) : meshesToObj(meshes, doc.title);
    downloadText(
      text,
      `${sanitizeFilename(doc.title)}.${format}`,
      format === 'stl' ? 'model/stl' : 'text/plain',
    );
    showToast(
      t('toast.threeExported', { format: format.toUpperCase(), triangles: countTriangles(meshes) }),
      'success',
    );
  };

  const selectedObject = three.objects.find((object) => object.id === selectedObjectId);

  const surfaceError = (surface: SurfaceDefinition) => {
    if (errors[surface.id]) return errors[surface.id];
    if (!compileSurface(surface.source)) return t('three.error');
    return null;
  };

  const parametricError = (surface: ParametricSurfaceDefinition) =>
    errors[surface.id] ?? (parseParametricSurface(surface.source) ? null : t('three.error.parametric'));

  const implicitError = (surface: ImplicitSurfaceDefinition) =>
    errors[surface.id] ?? (compileImplicitSurface(surface.source) ? null : t('three.error.implicit'));

  const curveError = (curve: CurveDefinition) => (parseCurve3D(curve.source) ? null : t('three.error'));

  return (
    <>
      <aside className={`workspace-panel ${panelOpen ? 'is-open' : ''}`}>
        <header className="panel__header">
          <div className="panel__eyebrow">
            <span className="eyebrow">{t('workspace.three.subtitle')}</span>
            <div className="panel__actions">
              <IconButton
                icon="sparkle"
                label={t('examples.open')}
                size={15}
                onClick={() => setDialog('examples', true)}
              />
              <IconButton icon="plus" label={t('three.addSurface')} size={16} onClick={addSurface} />
            </div>
          </div>
          <div className="panel__title-row">
            <h2 className="panel__title">{t('workspace.three')}</h2>
            <span className="panel__count mono">
              {t('three.objectCount', {
                count:
                  three.surfaces.length +
                  three.parametricSurfaces.length +
                  three.implicitSurfaces.length +
                  three.curves.length +
                  three.objects.length,
              })}
            </span>
          </div>
          <div className="panel__tabs">
            <span className="panel__tab">{t('three.view')}</span>
          </div>
        </header>

        <div className="panel__body panel__body--flush three-panel">
          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.surfaces')}</h3>
              <Button size="sm" variant="ghost" icon="plus" onClick={addSurface}>
                {t('three.addSurface')}
              </Button>
            </div>
            {three.surfaces.length === 0 ? (
              <div className="empty-state">
                <h3>{t('three.empty')}</h3>
                <p>{t('three.orbitHint')}</p>
                <Button size="sm" variant="primary" icon="plus" onClick={addSurface}>
                  {t('three.addSurface')}
                </Button>
              </div>
            ) : (
              <div className="surface-list">
                {three.surfaces.map((surface, index) => {
                  const error = surfaceError(surface);
                  return (
                    <div key={surface.id} className={`surface-row ${surface.hidden ? 'is-hidden' : ''}`}>
                      <button
                        type="button"
                        className="color-dot"
                        style={{ background: surface.color }}
                        onClick={() => cycleColor('surface', surface.id)}
                        aria-label={t('common.color')}
                      />
                      <div className="surface-row__main">
                        <span className="surface-row__eq mono">z =</span>
                        <FormulaField
                          className="formula-field--compact"
                          value={surface.source}
                          onChange={(source) => updateSurfaceSource(surface.id, source)}
                          onFocus={beginTransaction}
                          placeholder={t('three.surface.placeholder')}
                          ariaLabel={`${t('three.surfaces')} ${index + 1}`}
                        />
                        <button
                          type="button"
                          className="expr-action"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              surfaces: current.surfaces.map((candidate) =>
                                candidate.id === surface.id
                                  ? { ...candidate, hidden: !candidate.hidden }
                                  : candidate,
                              ),
                            }))
                          }
                          aria-label={surface.hidden ? t('common.show') : t('common.hide')}
                          title={surface.hidden ? t('common.show') : t('common.hide')}
                        >
                          <Icon name={surface.hidden ? 'eyeOff' : 'eye'} size={14} />
                        </button>
                        <button
                          type="button"
                          className="expr-action expr-action--danger"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              surfaces: current.surfaces.filter((candidate) => candidate.id !== surface.id),
                            }))
                          }
                          aria-label={t('three.surface.delete')}
                          title={t('three.surface.delete')}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                      {error ? <div className="surface-row__error">{error}</div> : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.parametric')}</h3>
              <Button size="sm" variant="ghost" icon="plus" onClick={addParametricSurface}>
                {t('three.addParametric')}
              </Button>
            </div>
            {three.parametricSurfaces.length ? (
              <div className="surface-list">
                {three.parametricSurfaces.map((surface, index) => {
                  const error = parametricError(surface);
                  return (
                    <div
                      key={surface.id}
                      className={`surface-row surface-row--parametric ${surface.hidden ? 'is-hidden' : ''}`}
                    >
                      <button
                        type="button"
                        className="color-dot"
                        style={{ background: surface.color }}
                        onClick={() => cycleColor('parametric', surface.id)}
                        aria-label={t('common.color')}
                      />
                      <div className="surface-row__main">
                        <FormulaField
                          className="formula-field--compact"
                          value={surface.source}
                          onChange={(source) => updateParametricSource(surface.id, source)}
                          onFocus={beginTransaction}
                          placeholder={t('three.parametric.placeholder')}
                          ariaLabel={`${t('three.parametric')} ${index + 1}`}
                        />
                        <button
                          type="button"
                          className="expr-action"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              parametricSurfaces: current.parametricSurfaces.map((candidate) =>
                                candidate.id === surface.id
                                  ? { ...candidate, hidden: !candidate.hidden }
                                  : candidate,
                              ),
                            }))
                          }
                          aria-label={surface.hidden ? t('common.show') : t('common.hide')}
                        >
                          <Icon name={surface.hidden ? 'eyeOff' : 'eye'} size={14} />
                        </button>
                        <button
                          type="button"
                          className="expr-action expr-action--danger"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              parametricSurfaces: current.parametricSurfaces.filter(
                                (candidate) => candidate.id !== surface.id,
                              ),
                            }))
                          }
                          aria-label={t('three.parametric.delete')}
                          title={t('three.parametric.delete')}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                      <div className="three-param-ranges">
                        {(
                          [
                            ['uMin', 'uMax', 'u'],
                            ['vMin', 'vMax', 'v'],
                          ] as const
                        ).map(([minKey, maxKey, label]) => (
                          <label key={label} className="three-param-range">
                            <span className="mono">{label}</span>
                            <input
                              className="input input--mono"
                              type="number"
                              step="0.1"
                              value={surface[minKey]}
                              onFocus={beginTransaction}
                              onChange={(event) =>
                                updateParametricRange(surface.id, minKey, Number(event.target.value))
                              }
                              aria-label={`${label} minimum`}
                            />
                            <span>–</span>
                            <input
                              className="input input--mono"
                              type="number"
                              step="0.1"
                              value={surface[maxKey]}
                              onFocus={beginTransaction}
                              onChange={(event) =>
                                updateParametricRange(surface.id, maxKey, Number(event.target.value))
                              }
                              aria-label={`${label} maximum`}
                            />
                          </label>
                        ))}
                      </div>
                      {error ? <div className="surface-row__error">{error}</div> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="hint">
                <StaticLatex latex="(x(u,v),\\; y(u,v),\\; z(u,v))" />
              </p>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.implicit')}</h3>
              <Button size="sm" variant="ghost" icon="plus" onClick={addImplicitSurface}>
                {t('three.addImplicit')}
              </Button>
            </div>
            {three.implicitSurfaces.length ? (
              <div className="surface-list">
                {three.implicitSurfaces.map((surface, index) => {
                  const error = implicitError(surface);
                  return (
                    <div
                      key={surface.id}
                      className={`surface-row surface-row--parametric ${surface.hidden ? 'is-hidden' : ''}`}
                    >
                      <button
                        type="button"
                        className="color-dot"
                        style={{ background: surface.color }}
                        onClick={() => cycleColor('implicit', surface.id)}
                        aria-label={t('common.color')}
                      />
                      <div className="surface-row__main">
                        <span className="surface-row__eq mono">F = 0</span>
                        <FormulaField
                          className="formula-field--compact"
                          value={surface.source}
                          onChange={(source) => updateImplicitSource(surface.id, source)}
                          onFocus={beginTransaction}
                          placeholder={t('three.implicit.placeholder')}
                          ariaLabel={`${t('three.implicit')} ${index + 1}`}
                        />
                        <button
                          type="button"
                          className="expr-action"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              implicitSurfaces: current.implicitSurfaces.map((candidate) =>
                                candidate.id === surface.id
                                  ? { ...candidate, hidden: !candidate.hidden }
                                  : candidate,
                              ),
                            }))
                          }
                          aria-label={surface.hidden ? t('common.show') : t('common.hide')}
                        >
                          <Icon name={surface.hidden ? 'eyeOff' : 'eye'} size={14} />
                        </button>
                        <button
                          type="button"
                          className="expr-action expr-action--danger"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              implicitSurfaces: current.implicitSurfaces.filter(
                                (candidate) => candidate.id !== surface.id,
                              ),
                            }))
                          }
                          aria-label={t('three.implicit.delete')}
                          title={t('three.implicit.delete')}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                      <div className="three-param-ranges">
                        {(
                          [
                            ['xMin', 'xMax', 'x'],
                            ['yMin', 'yMax', 'y'],
                            ['zMin', 'zMax', 'z'],
                          ] as const
                        ).map(([minKey, maxKey, label]) => (
                          <label key={label} className="three-param-range">
                            <span className="mono">{label}</span>
                            <input
                              className="input input--mono"
                              type="number"
                              step="0.5"
                              value={surface[minKey]}
                              onFocus={beginTransaction}
                              onChange={(event) =>
                                updateImplicitRange(surface.id, minKey, Number(event.target.value))
                              }
                              aria-label={`${label} minimum`}
                            />
                            <span>–</span>
                            <input
                              className="input input--mono"
                              type="number"
                              step="0.5"
                              value={surface[maxKey]}
                              onFocus={beginTransaction}
                              onChange={(event) =>
                                updateImplicitRange(surface.id, maxKey, Number(event.target.value))
                              }
                              aria-label={`${label} maximum`}
                            />
                          </label>
                        ))}
                      </div>
                      {error ? <div className="surface-row__error">{error}</div> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="hint">
                <StaticLatex latex="F(x,y,z)=0" />
              </p>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.curves')}</h3>
              <Button size="sm" variant="ghost" icon="plus" onClick={addCurve}>
                {t('three.addCurve')}
              </Button>
            </div>
            {three.curves.length ? (
              <div className="surface-list">
                {three.curves.map((curve, index) => {
                  const error = curveError(curve);
                  return (
                    <div key={curve.id} className={`surface-row ${curve.hidden ? 'is-hidden' : ''}`}>
                      <button
                        type="button"
                        className="color-dot"
                        style={{ background: curve.color }}
                        onClick={() => cycleColor('curve', curve.id)}
                        aria-label={t('common.color')}
                      />
                      <div className="surface-row__main">
                        <FormulaField
                          className="formula-field--compact"
                          value={curve.source}
                          onChange={(source) => updateCurveSource(curve.id, source)}
                          onFocus={beginTransaction}
                          placeholder={t('three.curve.placeholder')}
                          ariaLabel={`${t('three.curves')} ${index + 1}`}
                        />
                        <button
                          type="button"
                          className="expr-action"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              curves: current.curves.map((candidate) =>
                                candidate.id === curve.id
                                  ? { ...candidate, hidden: !candidate.hidden }
                                  : candidate,
                              ),
                            }))
                          }
                          aria-label={curve.hidden ? t('common.show') : t('common.hide')}
                        >
                          <Icon name={curve.hidden ? 'eyeOff' : 'eye'} size={14} />
                        </button>
                        <button
                          type="button"
                          className={`expr-action ${curve.trace ? 'is-active' : ''}`}
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              curves: current.curves.map((candidate) =>
                                candidate.id === curve.id
                                  ? { ...candidate, trace: !candidate.trace }
                                  : candidate,
                              ),
                            }))
                          }
                          aria-pressed={curve.trace}
                          aria-label={t('three.trace')}
                          title={t('three.trace')}
                        >
                          <Icon name="layers" size={14} />
                        </button>
                        <button
                          type="button"
                          className="expr-action expr-action--danger"
                          onClick={() =>
                            updateThree((current) => ({
                              ...current,
                              curves: current.curves.filter((candidate) => candidate.id !== curve.id),
                            }))
                          }
                          aria-label={t('three.curve.delete')}
                          title={t('three.curve.delete')}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                      {error ? <div className="surface-row__error">{error}</div> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="hint">
                <StaticLatex latex="(x(t),\\; y(t),\\; z(t))" />
              </p>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.objects')}</h3>
              <span className="eyebrow">{three.objects.length}</span>
            </div>
            <div className="three-object-actions">
              {(['point', 'segment', 'line', 'vector', 'polygon'] as const).map((type) => (
                <Button
                  key={type}
                  size="sm"
                  variant="ghost"
                  icon={
                    type === 'point'
                      ? 'point'
                      : type === 'vector'
                        ? 'arrowRight'
                        : type === 'polygon'
                          ? 'geometry'
                          : 'line'
                  }
                  onClick={() => addGeometryObject(type)}
                >
                  {t(
                    type === 'point'
                      ? 'three.addPoint'
                      : type === 'segment'
                        ? 'three.addSegment'
                        : type === 'line'
                          ? 'three.addLine'
                          : type === 'vector'
                            ? 'three.addVector'
                            : 'three.addPolygon',
                  )}
                </Button>
              ))}
            </div>
            {three.objects.length ? (
              <div className="surface-list">
                {three.objects.map((object) => (
                  <div
                    key={object.id}
                    className={`surface-row three-object-row ${
                      object.hidden ? 'is-hidden' : ''
                    } ${selectedObjectId === object.id ? 'is-selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="color-dot"
                      style={{ background: object.color }}
                      aria-label={t('common.color')}
                      onClick={() => {
                        const index = PALETTE.findIndex((color) => color === object.color);
                        updateGeometryObject(object.id, (current) => ({
                          ...current,
                          color: PALETTE[(index + 1) % PALETTE.length] ?? PALETTE[0],
                        }));
                      }}
                    />
                    <button
                      type="button"
                      className="three-object-row__name"
                      onClick={() => setSelectedObjectId(object.id)}
                    >
                      <span className="mono">{object.name}</span>
                      <span>{t(`three.object.${object.type}`)}</span>
                    </button>
                    <button
                      type="button"
                      className="expr-action"
                      aria-label={object.hidden ? t('common.show') : t('common.hide')}
                      onClick={() =>
                        updateGeometryObject(object.id, (current) => ({
                          ...current,
                          hidden: !current.hidden,
                        }))
                      }
                    >
                      <Icon name={object.hidden ? 'eyeOff' : 'eye'} size={14} />
                    </button>
                    <button
                      type="button"
                      className="expr-action expr-action--danger"
                      aria-label={t('common.delete')}
                      onClick={() => {
                        updateThree((current) => ({
                          ...current,
                          objects: current.objects.filter((candidate) => candidate.id !== object.id),
                        }));
                        if (selectedObjectId === object.id) setSelectedObjectId(null);
                      }}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint">{t('three.objects.empty')}</p>
            )}

            {selectedObject ? (
              <div className="three-object-editor">
                <div className="section-title">
                  <h4>{t('three.coordinates')}</h4>
                  <span className="mono">{selectedObject.name}</span>
                </div>
                {selectedObject.points.map((point, index) => {
                  const label =
                    selectedObject.type === 'polygon'
                      ? `P${index + 1}`
                      : selectedObject.type === 'point'
                        ? t('three.point')
                        : index === 0
                          ? t('three.start')
                          : t('three.end');
                  return (
                    <div className="three-point-row" key={`${selectedObject.id}-${index}`}>
                      <span>{label}</span>
                      {([0, 1, 2] as const).map((axis) => (
                        <input
                          key={axis}
                          className="input input--mono"
                          type="number"
                          step="0.1"
                          value={point[axis]}
                          onFocus={beginTransaction}
                          onChange={(event) =>
                            updateGeometryPoint(selectedObject.id, index, axis, Number(event.target.value))
                          }
                          aria-label={`${label} ${axis === 0 ? 'X' : axis === 1 ? 'Y' : 'Z'}`}
                        />
                      ))}
                    </div>
                  );
                })}
                {selectedObject.type === 'polygon' ? (
                  <div className="three-object-editor__actions">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="plus"
                      onClick={() =>
                        updateGeometryObject(selectedObject.id, (current) => {
                          const last = current.points[current.points.length - 1] ?? [0, 0, 0];
                          return {
                            ...current,
                            points: [...current.points, [last[0] + 1, last[1], last[2]] as ThreePoint],
                          };
                        })
                      }
                    >
                      {t('three.addVertex')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="minus"
                      disabled={selectedObject.points.length <= 3}
                      onClick={() =>
                        updateGeometryObject(selectedObject.id, (current) => ({
                          ...current,
                          points: current.points.slice(0, -1),
                        }))
                      }
                    >
                      {t('three.removeVertex')}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.transform')}</h3>
              <span className="eyebrow">XYZ</span>
            </div>
            <div className="three-transform">
              <div className="three-axis-row three-axis-row--head">
                <span />
                <span>X</span>
                <span>Y</span>
                <span>Z</span>
              </div>
              {(['translate', 'rotate'] as const).map((kind) => (
                <div className="three-axis-row" key={kind}>
                  <span>{kind === 'translate' ? t('three.translate') : t('three.rotate')}</span>
                  {([0, 1, 2] as const).map((axis) => (
                    <input
                      key={axis}
                      className="input input--mono"
                      type="number"
                      step={kind === 'rotate' ? 15 : 0.1}
                      value={three.transform[kind][axis]}
                      onFocus={beginTransaction}
                      onChange={(event) => updateTransform(kind, axis, Number(event.target.value))}
                      aria-label={`${kind === 'translate' ? t('three.translate') : t('three.rotate')} ${
                        axis === 0 ? 'X' : axis === 1 ? 'Y' : 'Z'
                      }`}
                    />
                  ))}
                </div>
              ))}
              <label className="three-scale-row">
                <span>{t('three.scale')}</span>
                <input
                  className="input input--mono"
                  type="number"
                  min="0.05"
                  max="10"
                  step="0.1"
                  value={three.transform.scale}
                  onFocus={beginTransaction}
                  onChange={(event) =>
                    updateThree(
                      (current) => ({
                        ...current,
                        transform: {
                          ...current.transform,
                          scale: Math.min(10, Math.max(0.05, Number(event.target.value) || 1)),
                        },
                      }),
                      false,
                    )
                  }
                  aria-label={t('three.scale')}
                />
              </label>
            </div>
            <p className="hint">{t('three.transformHint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.animation')}</h3>
              <div className="protocol-actions">
                <IconButton
                  icon={playing ? 'pause' : 'play'}
                  size={15}
                  label={playing ? t('three.animation.pause') : t('three.animation.play')}
                  onClick={() => setPlaying((value) => !value)}
                />
                <IconButton
                  icon="reset"
                  size={15}
                  label={t('three.animation.reset')}
                  onClick={() => {
                    setPlaying(false);
                    setTimeline(0);
                  }}
                />
              </div>
            </div>
            <label className="three-animation-scrub">
              <input
                type="range"
                min={0}
                max={three.animation.duration}
                step={0.01}
                value={time}
                onChange={(event) => setTimeline(Number(event.target.value))}
                aria-label={t('three.animation.time')}
              />
              <span className="mono">
                {formatNumber(time, 2)} s / {formatNumber(three.animation.duration, 2)} s
              </span>
            </label>
            <div className="three-settings">
              <label className="three-setting">
                <span>{t('three.animation.duration')}</span>
                <input
                  className="input input--mono"
                  type="number"
                  min="0.5"
                  max="60"
                  step="0.5"
                  value={three.animation.duration}
                  onFocus={beginTransaction}
                  onChange={(event) => {
                    const duration = Math.min(60, Math.max(0.5, Number(event.target.value) || 0.5));
                    updateThree(
                      (current) => ({
                        ...current,
                        animation: { ...current.animation, duration },
                      }),
                      false,
                    );
                    if (timeRef.current > duration) setTimeline(duration);
                  }}
                />
              </label>
              <label className="three-setting">
                <span>{t('three.animation.speed')}</span>
                <input
                  className="input input--mono"
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.1"
                  value={three.animation.speed}
                  onFocus={beginTransaction}
                  onChange={(event) =>
                    updateThree(
                      (current) => ({
                        ...current,
                        animation: {
                          ...current.animation,
                          speed: Math.min(10, Math.max(0.1, Number(event.target.value) || 0.1)),
                        },
                      }),
                      false,
                    )
                  }
                />
              </label>
              <div className="three-toggle-row">
                <span>{t('three.animation.loop')}</span>
                <Switch
                  checked={three.animation.loop}
                  label={t('three.animation.loop')}
                  onChange={(loop) =>
                    updateThree(
                      (current) => ({
                        ...current,
                        animation: { ...current.animation, loop },
                      }),
                      false,
                    )
                  }
                />
              </div>
            </div>
            <p className="hint">{t('three.animation.hint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.export')}</h3>
              <span className="eyebrow">STL / OBJ</span>
            </div>
            <div className="three-export-actions">
              <Button size="sm" variant="secondary" icon="download" onClick={() => exportThree('stl')}>
                {t('three.export.stl')}
              </Button>
              <Button size="sm" variant="secondary" icon="download" onClick={() => exportThree('obj')}>
                {t('three.export.obj')}
              </Button>
            </div>
            <p className="hint">{t('three.export.hint')}</p>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.view')}</h3>
              <Button
                size="sm"
                variant="ghost"
                icon="rotate"
                onClick={() => setResetSignal((value) => value + 1)}
              >
                {t('three.reset')}
              </Button>
            </div>
            <div className="three-settings">
              <label className="three-setting">
                <span>
                  {t('three.resolution')} <strong className="mono">{three.resolution}</strong>
                </span>
                <input
                  type="range"
                  min={16}
                  max={160}
                  step={4}
                  value={three.resolution}
                  onChange={(event) =>
                    updateThree((current) => ({ ...current, resolution: Number(event.target.value) }), false)
                  }
                />
              </label>
              <label className="three-setting">
                <span>
                  {t('three.opacity')} <strong className="mono">{formatNumber(three.opacity, 2)}</strong>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={three.opacity}
                  onChange={(event) =>
                    updateThree((current) => ({ ...current, opacity: Number(event.target.value) }), false)
                  }
                />
              </label>
              <label className="three-setting">
                <span>
                  {t('three.zscale')} <strong className="mono">{formatNumber(three.zScale, 2)}</strong>
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.1}
                  value={three.zScale}
                  onChange={(event) =>
                    updateThree((current) => ({ ...current, zScale: Number(event.target.value) }), false)
                  }
                />
              </label>
              <div className="three-toggle-row">
                <span>{t('three.wireframe')}</span>
                <Switch
                  checked={three.wireframe}
                  onChange={(wireframe) => updateThree((current) => ({ ...current, wireframe }))}
                  label={t('three.wireframe')}
                />
              </div>
              <div className="three-toggle-row">
                <span>{t('three.autorange')}</span>
                <Switch
                  checked={!three.zRange}
                  onChange={(auto) =>
                    updateThree((current) => ({
                      ...current,
                      zRange: auto ? null : [autoRange.min, autoRange.max],
                    }))
                  }
                  label={t('three.autorange')}
                />
              </div>
              {three.zRange ? (
                <div className="three-range">
                  <span>{t('three.range')}</span>
                  <input
                    className="input input--mono"
                    type="number"
                    value={three.zRange[0]}
                    step={0.5}
                    onChange={(event) =>
                      updateThree((current) => ({
                        ...current,
                        zRange: [Number(event.target.value), current.zRange?.[1] ?? 1],
                      }))
                    }
                  />
                  <span>…</span>
                  <input
                    className="input input--mono"
                    type="number"
                    value={three.zRange[1]}
                    step={0.5}
                    onChange={(event) =>
                      updateThree((current) => ({
                        ...current,
                        zRange: [current.zRange?.[0] ?? 0, Number(event.target.value)],
                      }))
                    }
                  />
                </div>
              ) : (
                <p className="hint">
                  <StaticLatex
                    latex={`z \\in [${formatNumber(autoRange.min, 3)},\\; ${formatNumber(autoRange.max, 3)}]`}
                  />
                </p>
              )}
            </div>
          </section>
        </div>

        <footer className="panel__footer">
          <span>{t('three.orbitHint')}</span>
          <span className="mono">{three.resolution}²</span>
        </footer>
      </aside>

      <ThreeCanvas
        surfaces={three.surfaces}
        parametricSurfaces={three.parametricSurfaces}
        implicitSurfaces={three.implicitSurfaces}
        curves={three.curves}
        objects={three.objects}
        transform={three.transform}
        time={time}
        resolution={three.resolution}
        opacity={three.opacity}
        wireframe={three.wireframe}
        zScale={three.zScale}
        zRange={three.zRange}
        theme={doc.settings.theme}
        contrast={doc.settings.highContrast}
        presentation={doc.settings.presentation}
        resetSignal={resetSignal}
        onAutoRange={setAutoRange}
        onErrors={setErrors}
      />
    </>
  );
}
