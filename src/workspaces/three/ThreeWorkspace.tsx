import { useState } from 'react';
import type { CurveDefinition, SurfaceDefinition } from '../../core/document/types';
import { PALETTE } from '../../core/document/types';
import { createId } from '../../core/document/defaults';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { Button, IconButton, Switch } from '../../components/ui';
import { Icon } from '../../components/Icons';
import { formatNumber } from '../../core/math';
import { ThreeCanvas } from './ThreeCanvas';
import { compileSurface, parseCurve3D } from './threeUtils';

const SURFACE_PLACEHOLDER = 'sin(x) cos(y)';
const CURVE_PLACEHOLDER = '(cos(t), sin(t), t / 4)';

export function ThreeWorkspace() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const beginTransaction = useAppStore((state) => state.beginTransaction);
  const setDialog = useAppStore((state) => state.setDialog);
  const panelOpen = useAppStore((state) => state.panelOpen);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [autoRange, setAutoRange] = useState({ min: -1, max: 1 });
  const [resetSignal, setResetSignal] = useState(0);

  const three = doc.three;

  const updateThree = (
    updater: (current: typeof doc.three) => typeof doc.three,
    history = true,
  ) => {
    updateDoc(
      (current) => ({ ...current, three: updater(current.three) }),
      { history },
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

  const addCurve = () => {
    const curve: CurveDefinition = {
      id: createId('curve'),
      source: CURVE_PLACEHOLDER,
      color: PALETTE[(three.surfaces.length + three.curves.length + 2) % PALETTE.length] ?? PALETTE[2],
      hidden: false,
      tMin: 0,
      tMax: Math.PI * 2,
    };
    updateThree((current) => ({ ...current, curves: [...current.curves, curve] }));
  };

  const cycleColor = (kind: 'surface' | 'curve', id: string) => {
    updateThree((current) => {
      const list = kind === 'surface' ? current.surfaces : current.curves;
      const item = list.find((candidate) => candidate.id === id);
      if (!item) return current;
      const index = PALETTE.findIndex((color) => color === item.color);
      const color = PALETTE[(index + 1) % PALETTE.length] ?? PALETTE[0];
      return kind === 'surface'
        ? {
            ...current,
            surfaces: current.surfaces.map((candidate) =>
              candidate.id === id ? { ...candidate, color } : candidate,
            ),
          }
        : {
            ...current,
            curves: current.curves.map((candidate) =>
              candidate.id === id ? { ...candidate, color } : candidate,
            ),
          };
    });
  };

  const surfaceError = (surface: SurfaceDefinition) => {
    if (errors[surface.id]) return errors[surface.id];
    if (!compileSurface(surface.source)) return t('three.error');
    return null;
  };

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
              {three.surfaces.length + three.curves.length} objects
            </span>
          </div>
          <div className="panel__tabs">
            <span className="panel__tab" aria-selected="true">
              {t('three.view')}
            </span>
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
                {three.surfaces.map((surface) => {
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
                        <input
                          className="expr-input mono"
                          value={surface.source}
                          placeholder={t('three.surface.placeholder')}
                          spellCheck={false}
                          onFocus={beginTransaction}
                          onChange={(event) =>
                            updateThree(
                              (current) => ({
                                ...current,
                                surfaces: current.surfaces.map((candidate) =>
                                  candidate.id === surface.id
                                    ? { ...candidate, source: event.target.value }
                                    : candidate,
                                ),
                              }),
                              false,
                            )
                          }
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
              <h3>{t('three.curves')}</h3>
              <Button size="sm" variant="ghost" icon="plus" onClick={addCurve}>
                {t('three.addCurve')}
              </Button>
            </div>
            {three.curves.length ? (
              <div className="surface-list">
                {three.curves.map((curve) => {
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
                        <input
                          className="expr-input mono"
                          value={curve.source}
                          placeholder={t('three.curve.placeholder')}
                          spellCheck={false}
                          onFocus={beginTransaction}
                          onChange={(event) =>
                            updateThree(
                              (current) => ({
                                ...current,
                                curves: current.curves.map((candidate) =>
                                  candidate.id === curve.id
                                    ? { ...candidate, source: event.target.value }
                                    : candidate,
                                ),
                              }),
                              false,
                            )
                          }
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
              <p className="hint">{t('three.curve.placeholder')}</p>
            )}
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('three.view')}</h3>
              <Button size="sm" variant="ghost" icon="rotate" onClick={() => setResetSignal((value) => value + 1)}>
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
                    updateThree(
                      (current) => ({ ...current, resolution: Number(event.target.value) }),
                      false,
                    )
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
                    updateThree(
                      (current) => ({ ...current, opacity: Number(event.target.value) }),
                      false,
                    )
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
                    updateThree(
                      (current) => ({ ...current, zScale: Number(event.target.value) }),
                      false,
                    )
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
                <p className="hint mono">
                  z ∈ [{formatNumber(autoRange.min, 3)}, {formatNumber(autoRange.max, 3)}]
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
        curves={three.curves}
        resolution={three.resolution}
        opacity={three.opacity}
        wireframe={three.wireframe}
        zScale={three.zScale}
        zRange={three.zRange}
        theme={doc.settings.theme}
        resetSignal={resetSignal}
        onAutoRange={setAutoRange}
        onErrors={setErrors}
      />
    </>
  );
}
