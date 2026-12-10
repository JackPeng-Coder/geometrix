import { useMemo, useRef, useState } from 'react';
import katex from 'katex';
import type { CasEntry } from '../../core/document/types';
import { createGraphExpression, createId } from '../../core/document/defaults';
import { runCasOperation } from '../../core/cas';
import type { CasOperation, CasResult } from '../../core/cas';
import { detectExpression } from '../../core/graph/detect';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import type { TranslationKey } from '../../i18n';
import { Button, IconButton } from '../../components/ui';
import { Icon } from '../../components/Icons';
import FormulaField from '../../components/FormulaField';
import StaticFormula from '../../components/StaticFormula';
import type { FormulaFieldHandle } from '../../components/FormulaField';
import { copyText } from '../../core/export/png';

const OPERATIONS: CasOperation[] = [
  'simplify',
  'expand',
  'factor',
  'derivative',
  'integral',
  'definite',
  'limit',
  'series',
  'solve',
  'system',
  'inequality',
  'evaluate',
];

const OPERATION_KEYS: Record<CasOperation, TranslationKey> = {
  simplify: 'cas.operation.simplify',
  expand: 'cas.operation.expand',
  factor: 'cas.operation.factor',
  derivative: 'cas.operation.derivative',
  integral: 'cas.operation.integral',
  definite: 'cas.operation.definite',
  limit: 'cas.operation.limit',
  series: 'cas.operation.series',
  solve: 'cas.operation.solve',
  system: 'cas.operation.system',
  inequality: 'cas.operation.inequality',
  evaluate: 'cas.operation.evaluate',
};

const EXAMPLES = [
  'x^3 - 3x + 1',
  'sin(x) / x',
  '(x^2 - 1)/(x - 1)',
  'x^2 - 4 = 0',
  'x^2 < 4',
  'x + y = 3, x - y = 1',
  'det([[1, 2], [3, 4]])',
  'inv([[2, 0], [0, 4]])',
  '[1, 2, 3] * 2',
  'abs(3 + 4i)',
  'convert(5 m, cm)',
];

function Latex({ latex, block = true }: { latex: string; block?: boolean }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex || '\\text{—}', {
        throwOnError: false,
        displayMode: block,
        output: 'html',
      });
    } catch {
      return '';
    }
  }, [latex, block]);
  return <span className="latex" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function CasWorkspace() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const setWorkspace = useAppStore((state) => state.setWorkspace);
  const showToast = useAppStore((state) => state.showToast);
  const setDialog = useAppStore((state) => state.setDialog);
  const panelOpen = useAppStore((state) => state.panelOpen);
  const initialEntry = doc.cas.history[doc.cas.history.length - 1] ?? null;
  const [operation, setOperation] = useState<CasOperation>(
    (initialEntry?.operation as CasOperation) ?? 'derivative',
  );
  const [input, setInput] = useState(initialEntry?.input ?? 'x^3');
  const [variable, setVariable] = useState('x');
  const [order, setOrder] = useState(1);
  const [lower, setLower] = useState('0');
  const [upper, setUpper] = useState('1');
  const [point, setPoint] = useState('0');
  const [current, setCurrent] = useState<CasResult | CasEntry | null>(initialEntry);
  const inputRef = useRef<FormulaFieldHandle>(null);

  const selectEntry = (entry: CasEntry) => {
    setCurrent(entry);
    setOperation(entry.operation as CasOperation);
    setInput(entry.input);
  };

  const run = () => {
    const result = runCasOperation(operation, input, {
      variable,
      order,
      lower,
      upper,
      point,
    });
    setCurrent(result);
    if (result.ok) {
      const entry: CasEntry = {
        id: createId('cas'),
        operation,
        input,
        output: result.output,
        latex: result.latex,
        steps: result.steps,
        ok: true,
        time: Date.now(),
      };
      updateDoc(
        (state) => ({
          ...state,
          cas: { history: [...state.cas.history, entry].slice(-50) },
        }),
        { history: true },
      );
    }
  };

  const plotResult = () => {
    if (!current?.ok || !current.output) {
      showToast(t('cas.error'), 'error');
      return;
    }
    const output = current.output.trim();
    if (!output || output.startsWith('{') || output.includes('\\')) {
      showToast(t('cas.error'), 'error');
      return;
    }
    const source = output.includes('=') ? output : `y = ${output}`;
    const detected = detectExpression(source, { angleMode: doc.settings.angleMode });
    if (detected.kind === 'invalid' || detected.kind === 'empty') {
      showToast(t('cas.error'), 'error');
      return;
    }
    const expression = createGraphExpression(source, doc.graph.expressions.length);
    updateDoc(
      (state) => ({
        ...state,
        graph: { ...state.graph, expressions: [...state.graph.expressions, expression] },
      }),
      { history: true },
    );
    setWorkspace('graph');
    showToast(t('toast.casPlotted'));
  };

  const copy = async () => {
    if (!current?.output) return;
    const ok = await copyText(current.output);
    showToast(ok ? t('common.copied') : t('toast.shareFailed'), ok ? 'success' : 'error');
  };

  const clearHistory = () => {
    updateDoc((state) => ({ ...state, cas: { history: [] } }), { history: true });
    setCurrent(null);
  };

  const deleteEntry = (id: string) => {
    updateDoc(
      (state) => ({ ...state, cas: { history: state.cas.history.filter((entry) => entry.id !== id) } }),
      { history: true },
    );
    if (current && 'id' in current && current.id === id) setCurrent(null);
  };

  return (
    <>
      <aside className={`workspace-panel ${panelOpen ? 'is-open' : ''}`}>
        <header className="panel__header">
          <div className="panel__eyebrow">
            <span className="eyebrow">{t('workspace.cas.subtitle')}</span>
            <div className="panel__actions">
              <IconButton
                icon="sparkle"
                label={t('examples.open')}
                size={15}
                onClick={() => setDialog('examples', true)}
              />
            </div>
          </div>
          <div className="panel__title-row">
            <h2 className="panel__title">{t('workspace.cas')}</h2>
            <span className="panel__count mono">{doc.cas.history.length}</span>
          </div>
          <div className="panel__tabs">
            <span className="panel__tab">{t('cas.expression')}</span>
          </div>
        </header>

        <div className="panel__body cas-panel">
          <section className="panel__section">
            <div className="section-title">
              <h3>{t('cas.expression')}</h3>
              <span className="eyebrow">{t('cas.variable')}</span>
            </div>
            <FormulaField
              ref={inputRef}
              className="formula-field--cas"
              value={input}
              onChange={setInput}
              placeholder={t('cas.placeholder')}
              ariaLabel={t('cas.expression')}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  event.stopPropagation();
                  run();
                }
              }}
            />
            <div className="cas-examples">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="cas-example"
                  data-example={example}
                  onClick={() => {
                    setInput(example);
                    inputRef.current?.focus();
                  }}
                >
                  <span aria-hidden="true">
                    <StaticFormula source={example} />
                  </span>
                  <span className="sr-only">{example}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel__section">
            <div className="section-title">
              <h3>{t('cas.run')}</h3>
            </div>
            <div className="cas-operations" role="group" aria-label={t('cas.run')}>
              {OPERATIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`cas-operation ${operation === item ? 'is-active' : ''}`}
                  aria-pressed={operation === item}
                  onClick={() => setOperation(item)}
                >
                  {t(OPERATION_KEYS[item])}
                </button>
              ))}
            </div>

            <div className="cas-options">
              <label className="field">
                <span className="field__label">{t('cas.variable')}</span>
                <input
                  className="input input--mono"
                  value={variable}
                  onChange={(event) => setVariable(event.target.value)}
                  maxLength={12}
                />
              </label>
              {operation === 'derivative' || operation === 'series' ? (
                <label className="field">
                  <span className="field__label">{t('cas.order')}</span>
                  <input
                    className="input input--mono"
                    type="number"
                    min={1}
                    max={12}
                    value={order}
                    onChange={(event) => setOrder(Number(event.target.value))}
                  />
                </label>
              ) : null}
              {operation === 'limit' || operation === 'series' ? (
                <label className="field">
                  <span className="field__label">{t('cas.limitPoint')}</span>
                  <input
                    className="input input--mono"
                    value={point}
                    onChange={(event) => setPoint(event.target.value)}
                  />
                </label>
              ) : null}
              {operation === 'definite' ? (
                <>
                  <label className="field">
                    <span className="field__label">{t('cas.lower')}</span>
                    <input
                      className="input input--mono"
                      value={lower}
                      onChange={(event) => setLower(event.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">{t('cas.upper')}</span>
                    <input
                      className="input input--mono"
                      value={upper}
                      onChange={(event) => setUpper(event.target.value)}
                    />
                  </label>
                </>
              ) : null}
            </div>

            <Button className="cas-run" variant="primary" icon="sigma" block onClick={run}>
              {t('cas.run')}
            </Button>
            <p className="hint cas-hint">{t('cas.hint')}</p>
          </section>
        </div>

        <footer className="panel__footer">
          <span>Ctrl / ⌘ + Enter</span>
          <span className="mono">Nerdamer</span>
        </footer>
      </aside>

      <div className="cas-stage">
        <div className="cas-paper">
          <div className="cas-paper__head">
            <div>
              <span className="eyebrow">{t('cas.result')}</span>
              {current ? (
                <div className="cas-paper__meta">
                  <span>{t(OPERATION_KEYS[current.operation as CasOperation] ?? 'cas.result')}</span>
                  <span className="mono">{current.input}</span>
                </div>
              ) : (
                <div className="cas-paper__meta">
                  <span>{t('cas.history.empty')}</span>
                </div>
              )}
            </div>
            <div className="cas-paper__actions">
              <IconButton
                icon="copy"
                label={t('common.copy')}
                size={15}
                onClick={copy}
                disabled={!current?.ok}
              />
              <Button size="sm" variant="secondary" icon="graph" onClick={plotResult} disabled={!current?.ok}>
                {t('cas.plot')}
              </Button>
            </div>
          </div>

          {current?.ok ? (
            <div className="cas-result">
              <Latex latex={current.latex || current.output} />
            </div>
          ) : current && !current.ok ? (
            <div className="cas-error" role="alert">
              <Icon name="alert" size={18} />
              <div>
                <strong>{t('cas.error')}</strong>
                <p>{current.error}</p>
              </div>
            </div>
          ) : (
            <div className="cas-empty">
              <Icon name="sigma" size={34} />
              <h3>{t('cas.expression')}</h3>
              <p>{t('cas.hint')}</p>
              <div className="cas-examples cas-examples--stage">
                {EXAMPLES.slice(0, 3).map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="cas-example"
                    data-example={example}
                    onClick={() => {
                      setInput(example);
                      inputRef.current?.focus();
                    }}
                  >
                    <span aria-hidden="true">
                      <StaticFormula source={example} />
                    </span>
                    <span className="sr-only">{example}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {current?.ok && current.steps?.length ? (
            <div className="cas-steps">
              <span className="eyebrow">{t('cas.steps')}</span>
              <ol>
                {current.steps.map((step, index) => (
                  <li key={`${index}-${step}`}>{step}</li>
                ))}
              </ol>
            </div>
          ) : null}

          {current?.ok ? (
            <div className="cas-output-line mono">
              <span className="muted">{t('cas.result')}</span>
              <span>{current.output}</span>
            </div>
          ) : null}
        </div>

        <section className="cas-history">
          <div className="section-title">
            <h3>{t('cas.history')}</h3>
            {doc.cas.history.length ? (
              <Button size="sm" variant="ghost" icon="trash" onClick={clearHistory}>
                {t('cas.clear')}
              </Button>
            ) : null}
          </div>
          {doc.cas.history.length === 0 ? (
            <p className="hint">{t('cas.history.empty')}</p>
          ) : (
            <div className="cas-history-list">
              {[...doc.cas.history].reverse().map((entry) => (
                <div key={entry.id} className="cas-history-item">
                  <button type="button" className="cas-history-item__main" onClick={() => selectEntry(entry)}>
                    <span className="cas-history-item__op">
                      {t(OPERATION_KEYS[entry.operation as CasOperation] ?? 'cas.result')}
                    </span>
                    <span className="cas-history-item__input">
                      <StaticFormula source={entry.input} />
                    </span>
                    <span className="cas-history-item__output">
                      <Latex latex={entry.latex || entry.output} block={false} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="expr-action expr-action--danger"
                    onClick={() => deleteEntry(entry.id)}
                    aria-label={t('cas.delete')}
                    title={t('cas.delete')}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
