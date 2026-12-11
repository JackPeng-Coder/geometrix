import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DataPoint,
  GraphExpression,
  RegressionModel,
  SliderConfig,
  ViewportState,
} from '../../core/document/types';
import { PALETTE } from '../../core/document/types';
import { createGraphExpression, createId } from '../../core/document/defaults';
import { detectExpression } from '../../core/graph/detect';
import type { DetectedExpression } from '../../core/graph/types';
import { analyzeExpression, findIntersections } from '../../core/graph/analysis';
import { regress } from '../../core/graph/regression';
import { evaluateCompiled } from '../../core/graph/sample';
import { collectFunctionDefinitions } from '../../core/graph/functions';
import { formatNumber } from '../../core/math';
import { dataToCsv } from '../../core/export/csv';
import { downloadText, sanitizeFilename } from '../../core/export/png';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { Button, IconButton } from '../../components/ui';
import { Icon } from '../../components/Icons';
import { ExpressionRow } from './ExpressionRow';
import { DataPanel } from './DataPanel';
import { GraphCanvas } from './GraphCanvas';
import { AnalysisCard } from './AnalysisCard';
import { ExpressionImportDialog } from './ExpressionImportDialog';
import { DesmosImportDialog } from './DesmosImportDialog';
import { AudioPlayer } from './AudioPlayer';

const DEFAULT_SLIDER = (name: string, value = 1): SliderConfig => {
  const magnitude = Math.max(5, Math.abs(value) * 2);
  return {
    name,
    value,
    min: -magnitude,
    max: magnitude,
    step: 0.1,
    animate: false,
    speed: 1,
    loop: true,
  };
};

function sliderFromValue(name: string, value: number): SliderConfig {
  const magnitude = Math.max(5, Math.abs(value) * 2);
  return {
    name,
    value,
    min: -magnitude,
    max: magnitude,
    step: Math.abs(value) >= 10 ? 1 : 0.1,
    animate: false,
    speed: 1,
    loop: true,
  };
}

function parseDataText(text: string): DataPoint[] {
  const points: DataPoint[] = [];
  for (const line of text.split(/\r?\n/)) {
    const numbers = line
      .replace(/[;,]/g, ' ')
      .replace(/\t/g, ' ')
      .trim()
      .split(/\s+/)
      .map(Number)
      .filter((value) => Number.isFinite(value));
    if (numbers.length >= 2) {
      points.push({ id: createId('data'), x: numbers[0]!, y: numbers[1]! });
    }
  }
  return points;
}

export function GraphWorkspace() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const beginTransaction = useAppStore((state) => state.beginTransaction);
  const selectedId = useAppStore((state) => state.selectedExpressionId);
  const selectExpression = useAppStore((state) => state.selectExpression);
  const setCursor = useAppStore((state) => state.setCursor);
  const showToast = useAppStore((state) => state.showToast);
  const setDialog = useAppStore((state) => state.setDialog);
  const panelOpen = useAppStore((state) => state.panelOpen);

  const [tab, setTab] = useState<'expressions' | 'data'>('expressions');
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisPoints, setAnalysisPoints] = useState<ReturnType<typeof analyzeExpression>['roots']>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [desmosOpen, setDesmosOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const deletedParams = useRef(new Set<string>());

  const graph = doc.graph;
  const angleMode = doc.settings.angleMode;

  const functionDefinitions = useMemo(
    () => collectFunctionDefinitions(graph.expressions),
    [graph.expressions],
  );
  const functionArities = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(functionDefinitions).map(([name, definition]) => [name, definition.parameters.length]),
      ),
    [functionDefinitions],
  );

  const detected = useMemo(() => {
    const map: Record<string, DetectedExpression> = {};
    for (const expression of graph.expressions) {
      map[expression.id] = detectExpression(expression.source, {
        angleMode,
        functions: functionDefinitions,
      });
    }
    return map;
  }, [graph.expressions, angleMode, functionDefinitions]);

  const params = useMemo(() => {
    const map: Record<string, number> = {};
    for (const expression of graph.expressions) {
      const detection = detected[expression.id];
      if (expression.slider) map[expression.slider.name] = expression.slider.value;
      else if (detection?.kind === 'slider' && detection.slider) {
        map[detection.slider.name] = detection.slider.value;
      }
    }
    return map;
  }, [graph.expressions, detected]);

  const fit = useMemo(
    () => (graph.data.length >= 2 ? regress(graph.data, graph.regression.model) : null),
    [graph.data, graph.regression.model],
  );

  // Attach slider configuration to `a = 2` style rows and create sliders for
  // undefined parameters the first time they are used.
  useEffect(() => {
    let changed = false;
    const next = graph.expressions.map((expression) => {
      const detection = detected[expression.id];
      if (detection?.kind === 'slider' && detection.slider && !expression.slider) {
        changed = true;
        return {
          ...expression,
          slider: sliderFromValue(detection.slider.name, detection.slider.value),
        };
      }
      return expression;
    });
    const defined = new Set(
      next.flatMap((expression) => (expression.slider ? [expression.slider.name] : [])),
    );
    const missing = new Set<string>();
    for (const expression of next) {
      // Do not turn partial input such as "s", "si", or "sin" into sliders
      // while the row is still being edited.
      if (expression.id === editingId) continue;
      const detection = detected[expression.id];
      if (
        !detection ||
        detection.kind === 'slider' ||
        detection.kind === 'empty' ||
        detection.kind === 'invalid'
      ) {
        continue;
      }
      for (const name of detection.params) {
        if (name.length !== 1) continue;
        if (!defined.has(name) && !deletedParams.current.has(name)) missing.add(name);
      }
    }
    const additions: GraphExpression[] = [];
    let colorIndex = next.length;
    for (const name of [...missing].slice(0, 4)) {
      additions.push(
        createGraphExpression(`${name} = 1`, colorIndex, {
          slider: DEFAULT_SLIDER(name, 1),
        }),
      );
      colorIndex += 1;
    }
    if (changed || additions.length) {
      updateDoc(
        (current) => ({
          ...current,
          graph: {
            ...current.graph,
            expressions: [...next, ...additions],
          },
        }),
        { history: true },
      );
      if (additions.length) {
        showToast(t('toast.sliderAdded', { name: additions.map((item) => item.slider?.name).join(', ') }));
      }
    }
  }, [detected, editingId, graph.expressions, showToast, t, updateDoc]);

  const animating = graph.expressions.some((expression) => expression.slider?.animate);

  useEffect(() => {
    if (!animating) return;
    let frame = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last > 33) {
        const elapsed = last === 0 ? 0.033 : Math.min(0.12, (time - last) / 1000);
        last = time;
        updateDoc(
          (current) => {
            let stopped = false;
            const expressions = current.graph.expressions.map((expression) => {
              if (!expression.slider?.animate) return expression;
              const slider = expression.slider;
              const span = slider.max - slider.min;
              const delta = (span / 8) * slider.speed * elapsed;
              let value = slider.value + delta;
              let animate = true;
              if (value > slider.max) {
                if (slider.loop) {
                  value = slider.min + ((value - slider.min) % span);
                } else {
                  value = slider.max;
                  animate = false;
                  stopped = true;
                }
              }
              return { ...expression, slider: { ...slider, value, animate } };
            });
            if (stopped) {
              // One final update stops the loop after all active sliders finish.
            }
            return { ...current, graph: { ...current.graph, expressions } };
          },
          { history: false },
        );
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animating, updateDoc]);

  const updateExpression = (id: string, patch: Partial<GraphExpression>, history = true) => {
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          expressions: current.graph.expressions.map((expression) =>
            expression.id === id ? { ...expression, ...patch } : expression,
          ),
        },
      }),
      { history },
    );
  };

  const changeSource = (id: string, source: string) => {
    const detection = detectExpression(source, { angleMode, functions: functionDefinitions });
    const current = graph.expressions.find((expression) => expression.id === id);
    let slider: SliderConfig | undefined;
    if (detection.kind === 'slider' && detection.slider) {
      slider =
        current?.slider && current.slider.name === detection.slider.name
          ? { ...current.slider, value: detection.slider.value }
          : sliderFromValue(detection.slider.name, detection.slider.value);
    }
    updateExpression(id, { source, slider }, false);
  };

  const addExpression = (afterId?: string) => {
    const expression = createGraphExpression('', graph.expressions.length, {
      id: createId('expr'),
    });
    updateDoc(
      (current) => {
        const expressions = [...current.graph.expressions];
        const index = afterId ? expressions.findIndex((item) => item.id === afterId) : -1;
        if (index >= 0) expressions.splice(index + 1, 0, expression);
        else expressions.push(expression);
        return { ...current, graph: { ...current.graph, expressions } };
      },
      { history: true },
    );
    selectExpression(expression.id);
  };

  const deleteExpression = (id: string) => {
    const target = graph.expressions.find((expression) => expression.id === id);
    if (target?.slider) deletedParams.current.add(target.slider.name);
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          expressions: current.graph.expressions.filter((expression) => expression.id !== id),
        },
      }),
      { history: true },
    );
    if (selectedId === id) selectExpression(null);
  };

  const duplicateExpression = (id: string) => {
    const source = graph.expressions.find((expression) => expression.id === id);
    if (!source) return;
    const copy: GraphExpression = {
      ...source,
      id: createId('expr'),
      color: PALETTE[graph.expressions.length % PALETTE.length] ?? PALETTE[0],
      slider: source.slider ? { ...source.slider } : undefined,
    };
    updateDoc(
      (current) => {
        const expressions = [...current.graph.expressions];
        const index = expressions.findIndex((expression) => expression.id === id);
        expressions.splice(index + 1, 0, copy);
        return { ...current, graph: { ...current.graph, expressions } };
      },
      { history: true },
    );
    selectExpression(copy.id);
  };

  const moveExpression = (id: string, direction: -1 | 1) => {
    updateDoc(
      (current) => {
        const expressions = [...current.graph.expressions];
        const index = expressions.findIndex((expression) => expression.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= expressions.length) return current;
        const [item] = expressions.splice(index, 1);
        if (item) expressions.splice(target, 0, item);
        return { ...current, graph: { ...current.graph, expressions } };
      },
      { history: true },
    );
  };

  const reorder = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    updateDoc(
      (current) => {
        const expressions = [...current.graph.expressions];
        const fromIndex = expressions.findIndex((expression) => expression.id === fromId);
        const toIndex = expressions.findIndex((expression) => expression.id === toId);
        if (fromIndex < 0 || toIndex < 0) return current;
        const [item] = expressions.splice(fromIndex, 1);
        if (item) expressions.splice(toIndex, 0, item);
        return { ...current, graph: { ...current.graph, expressions } };
      },
      { history: true },
    );
  };

  const cycleColor = (id: string) => {
    const expression = graph.expressions.find((item) => item.id === id);
    if (!expression) return;
    const index = PALETTE.findIndex((color) => color === expression.color);
    updateExpression(id, { color: PALETTE[(index + 1) % PALETTE.length] ?? PALETTE[0] });
  };

  const setViewport = useCallback(
    (viewport: ViewportState, history = false) => {
      updateDoc((current) => ({ ...current, graph: { ...current.graph, viewport } }), { history });
    },
    [updateDoc],
  );

  const runAnalysis = () => {
    if (analysisOpen) {
      setAnalysisOpen(false);
      setAnalysisPoints([]);
      return;
    }
    const visible = graph.expressions.filter(
      (expression) => !expression.hidden && detected[expression.id]?.kind === 'explicit',
    );
    const points: ReturnType<typeof analyzeExpression>['roots'] = [];
    for (const expression of visible.slice(0, 6)) {
      const detection = detected[expression.id];
      if (!detection) continue;
      const result = analyzeExpression(detection, graph.viewport, params);
      for (const point of [...result.roots, ...result.extrema]) {
        points.push({ ...point, expressionIds: [expression.id] });
      }
    }
    for (let first = 0; first < Math.min(visible.length, 5); first += 1) {
      for (let second = first + 1; second < Math.min(visible.length, 5); second += 1) {
        const a = detected[visible[first]!.id];
        const b = detected[visible[second]!.id];
        if (!a || !b) continue;
        const intersections = findIntersections(a, b, graph.viewport, params);
        for (const point of intersections) {
          points.push({ ...point, expressionIds: [visible[first]!.id, visible[second]!.id] });
        }
      }
    }
    setAnalysisPoints(points);
    setAnalysisOpen(true);
    showToast(t('toast.analysis'));
  };

  const focusPoint = (point: { x: number; y: number }) => {
    const xRange = (graph.viewport.xMax - graph.viewport.xMin) * 0.35;
    const yRange = (graph.viewport.yMax - graph.viewport.yMin) * 0.35;
    setViewport(
      {
        xMin: point.x - xRange / 2,
        xMax: point.x + xRange / 2,
        yMin: point.y - yRange / 2,
        yMax: point.y + yRange / 2,
      },
      true,
    );
  };

  const colors = useMemo(
    () => Object.fromEntries(graph.expressions.map((expression) => [expression.id, expression.color])),
    [graph.expressions],
  );

  const addDataPoint = () => {
    const last = graph.data[graph.data.length - 1];
    const point: DataPoint = {
      id: createId('data'),
      x: last ? last.x + 1 : 0,
      y: last ? last.y : 0,
    };
    updateDoc(
      (current) => ({ ...current, graph: { ...current.graph, data: [...current.graph.data, point] } }),
      { history: true },
    );
  };

  const updateDataPoint = (id: string, patch: Partial<Pick<DataPoint, 'x' | 'y'>>) => {
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          data: current.graph.data.map((point) => (point.id === id ? { ...point, ...patch } : point)),
        },
      }),
      { history: false },
    );
  };

  const sendListToData = (values: number[]) => {
    const points = values.map((value, index) => ({
      id: createId('data'),
      x: index + 1,
      y: value,
    }));
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          data: [...current.graph.data, ...points].slice(-2000),
        },
      }),
      { history: true },
    );
    showToast(t('toast.listAdded', { count: points.length }));
  };

  const pasteData = (text: string) => {
    const points = parseDataText(text);
    if (!points.length) {
      showToast(t('graph.data.empty'), 'error');
      return;
    }
    updateDoc(
      (current) => ({
        ...current,
        graph: { ...current.graph, data: [...current.graph.data, ...points].slice(-2000) },
      }),
      { history: true },
    );
    showToast(t('toast.pointsAdded', { count: points.length }));
  };

  const insertFit = () => {
    if (!fit?.ok) return;
    const expression = createGraphExpression(fit.expression, graph.expressions.length);
    updateDoc(
      (current) => ({
        ...current,
        graph: { ...current.graph, expressions: [...current.graph.expressions, expression] },
      }),
      { history: true },
    );
    selectExpression(expression.id);
    setTab('expressions');
    showToast(t('toast.fitAdded'));
  };

  return (
    <>
      <aside className={`workspace-panel ${panelOpen ? 'is-open' : ''}`}>
        <header className="panel__header">
          <div className="panel__eyebrow">
            <span className="eyebrow">{t('workspace.graph.subtitle')}</span>
            <div className="panel__actions">
              <IconButton
                icon="file"
                label={t('graph.desmos.open')}
                size={15}
                onClick={() => setDesmosOpen(true)}
              />
              <IconButton
                icon="folder"
                label={t('graph.import.open')}
                size={15}
                onClick={() => setImportOpen(true)}
              />
              <IconButton
                icon="sparkle"
                label={t('examples.open')}
                size={15}
                onClick={() => setDialog('examples', true)}
              />
              <IconButton
                icon="plus"
                label={t('graph.addExpression')}
                size={16}
                onClick={() => addExpression()}
              />
            </div>
          </div>
          <div className="panel__title-row">
            <h2 className="panel__title">{t('workspace.graph')}</h2>
            <span className="panel__count mono">
              {t('status.expressions', { count: graph.expressions.length })}
            </span>
          </div>
          <div className="panel__tabs">
            <div className="panel__tablist" role="tablist" aria-label={t('workspace.graph')}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'expressions'}
                className="panel__tab"
                onClick={() => setTab('expressions')}
              >
                {t('graph.expressions')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'data'}
                className="panel__tab"
                onClick={() => setTab('data')}
              >
                {t('graph.data')}
                {graph.data.length ? <span className="tab-badge">{graph.data.length}</span> : null}
              </button>
            </div>
            <span className="spacer" />
            <button
              type="button"
              className={`panel__analyze ${analysisOpen ? 'is-active' : ''}`}
              onClick={runAnalysis}
              title={analysisOpen ? t('graph.analysis.hide') : t('graph.analysis.hint')}
            >
              <Icon name="target" size={13} />
              {t('graph.analysis')}
            </button>
          </div>
        </header>

        {tab === 'expressions' ? (
          <div className="panel__body panel__body--flush expression-list">
            {graph.expressions.length === 0 ? (
              <div className="panel__section">
                <div className="empty-state">
                  <h3>{t('graph.empty.title')}</h3>
                  <p>{t('graph.empty.body')}</p>
                  <Button size="sm" variant="primary" icon="plus" onClick={() => addExpression()}>
                    {t('graph.addExpression')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="expression-list__inner">
                {graph.expressions.map((expression, index) => (
                  <ExpressionRow
                    key={expression.id}
                    expression={expression}
                    detected={
                      detected[expression.id] ??
                      detectExpression(expression.source, { angleMode, functions: functionDefinitions })
                    }
                    functions={functionArities}
                    value={
                      detected[expression.id]?.kind === 'value' && detected[expression.id]?.compiled
                        ? evaluateCompiled(detected[expression.id]!.compiled!, params)
                        : undefined
                    }
                    index={index}
                    selected={selectedId === expression.id}
                    autoFocus={selectedId === expression.id && expression.source === ''}
                    canMoveUp={index > 0}
                    canMoveDown={index < graph.expressions.length - 1}
                    onFocus={() => {
                      setEditingId(expression.id);
                      beginTransaction();
                      selectExpression(expression.id);
                    }}
                    onBlur={() => {
                      setEditingId((current) => (current === expression.id ? null : current));
                    }}
                    onChange={(source) => changeSource(expression.id, source)}
                    onToggleHidden={() => updateExpression(expression.id, { hidden: !expression.hidden })}
                    onCycleColor={() => cycleColor(expression.id)}
                    onDelete={() => deleteExpression(expression.id)}
                    onDuplicate={() => duplicateExpression(expression.id)}
                    onAddBelow={() => addExpression(expression.id)}
                    onMove={(direction) => moveExpression(expression.id, direction)}
                    onSliderValue={(value) => {
                      if (!expression.slider) return;
                      updateExpression(expression.id, { slider: { ...expression.slider, value } }, false);
                    }}
                    onSliderConfig={(patch) => {
                      if (!expression.slider) return;
                      const next = { ...expression.slider, ...patch };
                      if (next.min >= next.max) return;
                      next.value = Math.min(next.max, Math.max(next.min, next.value));
                      updateExpression(expression.id, { slider: next });
                    }}
                    onListToData={sendListToData}
                    onDragStart={() => setDragId(expression.id)}
                    onDrop={() => {
                      if (dragId) reorder(dragId, expression.id);
                      setDragId(null);
                    }}
                  />
                ))}
                <button type="button" className="expression-add" onClick={() => addExpression()}>
                  <Icon name="plus" size={14} />
                  {t('graph.addExpression')}
                </button>
              </div>
            )}
            <AudioPlayer
              expressions={graph.expressions}
              detected={detected}
              params={params}
              viewport={graph.viewport}
            />
          </div>
        ) : (
          <div className="panel__body panel__body--flush">
            <DataPanel
              data={graph.data}
              regression={graph.regression}
              fit={fit}
              onAdd={addDataPoint}
              onUpdate={updateDataPoint}
              onDelete={(id) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    graph: {
                      ...current.graph,
                      data: current.graph.data.filter((point) => point.id !== id),
                    },
                  }),
                  { history: true },
                )
              }
              onPaste={pasteData}
              onExport={() => {
                if (!graph.data.length) {
                  showToast(t('graph.data.empty'), 'error');
                  return;
                }
                downloadText(
                  `\uFEFF${dataToCsv(graph.data)}`,
                  `${sanitizeFilename(doc.title)}-data.csv`,
                  'text/csv',
                );
                showToast(t('toast.csvExported'), 'success');
              }}
              onClear={() =>
                updateDoc((current) => ({ ...current, graph: { ...current.graph, data: [] } }), {
                  history: true,
                })
              }
              onModel={(model: RegressionModel) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    graph: {
                      ...current.graph,
                      regression: { ...current.graph.regression, model },
                    },
                  }),
                  { history: true },
                )
              }
              onEnabled={(enabled) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    graph: {
                      ...current.graph,
                      regression: { ...current.graph.regression, enabled },
                    },
                  }),
                  { history: true },
                )
              }
              onResiduals={(showResiduals) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    graph: {
                      ...current.graph,
                      regression: { ...current.graph.regression, showResiduals },
                    },
                  }),
                  { history: true },
                )
              }
              onInsertFit={insertFit}
            />
          </div>
        )}

        <footer className="panel__footer">
          <span>
            {t('graph.editHint')} 路 {formatNumber(graph.viewport.xMax - graph.viewport.xMin, 2)} 脳{' '}
            {formatNumber(graph.viewport.yMax - graph.viewport.yMin, 2)}
          </span>
          <span className="mono">{angleMode === 'deg' ? 'deg' : 'rad'}</span>
        </footer>
      </aside>

      <GraphCanvas
        expressions={graph.expressions}
        detected={detected}
        viewport={graph.viewport}
        params={params}
        angleMode={angleMode}
        grid={graph.grid}
        theme={doc.settings.theme}
        contrast={doc.settings.highContrast}
        presentation={doc.settings.presentation}
        selectedId={selectedId}
        data={graph.data}
        fit={graph.regression.enabled ? fit : null}
        showResiduals={graph.regression.showResiduals}
        analysis={analysisOpen ? analysisPoints : []}
        onViewportChange={setViewport}
        onSelect={selectExpression}
        onCursor={setCursor}
      />

      {analysisOpen ? (
        <AnalysisCard
          points={analysisPoints}
          colors={colors}
          onClose={() => {
            setAnalysisOpen(false);
            setAnalysisPoints([]);
          }}
          onFocus={focusPoint}
        />
      ) : null}
      <ExpressionImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <DesmosImportDialog open={desmosOpen} onClose={() => setDesmosOpen(false)} />
    </>
  );
}
