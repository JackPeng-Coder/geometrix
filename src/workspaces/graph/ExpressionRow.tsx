import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { GraphExpression, SliderConfig } from '../../core/document/types';
import type { DetectedExpression } from '../../core/graph/types';
import { formatNumber } from '../../core/math';
import { mathToLatex } from '../../render/mathLatex';
import { Icon } from '../../components/Icons';
import StaticFormula from '../../components/StaticFormula';
import { useT } from '../../i18n';
import { SliderControl } from './SliderControl';

const KatexHtml = lazy(() => import('../../components/KatexHtml'));
const MathFieldEditor = lazy(() => import('../../components/MathFieldEditor'));

let mathFieldPreloaded = false;
function preloadMathField() {
  if (mathFieldPreloaded) return;
  mathFieldPreloaded = true;
  void import('../../components/MathFieldEditor');
}

interface ExpressionRowProps {
  expression: GraphExpression;
  detected: DetectedExpression;
  functions?: Record<string, number>;
  value?: number;
  index: number;
  selected: boolean;
  autoFocus: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onChange: (source: string) => void;
  onToggleHidden: () => void;
  onCycleColor: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onAddBelow: () => void;
  onMove: (direction: -1 | 1) => void;
  onSliderValue: (value: number) => void;
  onSliderConfig: (patch: Partial<SliderConfig>) => void;
  onListToData?: (values: number[]) => void;
  onDragStart: () => void;
  onDrop: () => void;
}

const KIND_LABELS: Record<string, string> = {
  explicit: 'y = f(x)',
  vertical: 'x = g(y)',
  implicit: 'implicit',
  inequality: 'inequality',
  polar: 'polar',
  parametric: 'parametric',
  point: 'point',
  slider: 'slider',
  value: 'value',
  list: 'list',
  function: 'function',
  invalid: 'error',
  empty: '',
};

export function ExpressionRow({
  expression,
  detected,
  functions,
  value,
  index,
  selected,
  autoFocus,
  canMoveUp,
  canMoveDown,
  onFocus,
  onBlur,
  onChange,
  onToggleHidden,
  onCycleColor,
  onDelete,
  onDuplicate,
  onAddBelow,
  onMove,
  onSliderValue,
  onSliderConfig,
  onListToData,
  onDragStart,
  onDrop,
}: ExpressionRowProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const latex = useMemo(() => mathToLatex(expression.source, functions), [expression.source, functions]);
  const sliderName =
    expression.slider?.name ?? detected.slider?.name ?? (detected.kind === 'slider' ? `p${index + 1}` : null);
  const showSlider = Boolean(expression.slider && sliderName);
  const kindLabel = KIND_LABELS[detected.kind] ?? '';
  const invalid = detected.kind === 'invalid';
  const showKind = [
    'implicit',
    'inequality',
    'polar',
    'parametric',
    'point',
    'slider',
    'value',
    'function',
  ].includes(detected.kind);
  const resolvedValue = value ?? detected.value;
  const valueText =
    detected.kind === 'list' && detected.list
      ? `[${detected.list.map((item) => formatNumber(item, 6)).join(', ')}]`
      : detected.kind === 'value' && resolvedValue !== undefined && Number.isFinite(resolvedValue)
        ? formatNumber(resolvedValue, 6)
        : null;

  const [editing, setEditing] = useState(false);
  const [rawEditing, setRawEditing] = useState(false);
  const [editPoint, setEditPoint] = useState<{ x: number; y: number } | null>(null);
  const autoFocusStarted = useRef(false);

  const startEditing = (point: { x: number; y: number } | null = null) => {
    if (editing) return;
    setEditPoint(point);
    setRawEditing(!(expression.source.trim() === '' || latex !== null));
    setEditing(true);
  };

  const finishEditing = () => {
    setEditing(false);
    onBlur();
  };

  useEffect(() => {
    if (!autoFocus || autoFocusStarted.current) return;
    autoFocusStarted.current = true;
    startEditing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const handleDisplayKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      startEditing();
      return;
    }
    if (event.altKey && event.key === 'ArrowUp') {
      event.preventDefault();
      if (canMoveUp) onMove(-1);
    } else if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      if (canMoveDown) onMove(1);
    }
  };

  const handleEditorKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      onAddBelow();
      return;
    }
    if (event.altKey && event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      if (canMoveUp) onMove(-1);
    } else if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      if (canMoveDown) onMove(1);
    }
  };

  const preview = expression.source ? (
    latex ? (
      <span className="expr-math__preview" aria-hidden="true">
        <Suspense fallback={<span className="expr-math__preview--raw mono">{expression.source}</span>}>
          <KatexHtml latex={latex} />
        </Suspense>
      </span>
    ) : (
      <span className="expr-math__preview expr-math__preview--raw mono" aria-hidden="true">
        {expression.source}
      </span>
    )
  ) : (
    <span className="expr-math__preview expr-math__preview--placeholder" aria-hidden="true">
      {t('graph.placeholder')}
    </span>
  );

  return (
    <div
      className={`expr-row ${selected ? 'is-selected' : ''} ${expression.hidden ? 'is-hidden' : ''}`}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
    >
      <span className="expr-row__stripe" style={{ background: expression.color }} aria-hidden="true" />
      <div className="expr-row__body">
        <div className="expr-row__top">
          <span
            className="expr-grip"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', expression.id);
              onDragStart();
            }}
            title={t('common.more')}
          >
            <Icon name="grip" size={13} />
          </span>
          <button
            type="button"
            className="color-dot"
            style={{ background: expression.color }}
            onClick={onCycleColor}
            aria-label={t('common.color')}
            title={t('common.color')}
          />
          <div
            className={`expr-math ${editing ? 'expr-math--editing' : ''}`}
            onPointerEnter={preloadMathField}
            onKeyDownCapture={editing ? handleEditorKeyDown : undefined}
          >
            {editing ? (
              rawEditing ? (
                <input
                  ref={inputRef}
                  className="expr-input expr-input--visible mono"
                  value={expression.source}
                  autoFocus={autoFocus}
                  placeholder={t('graph.placeholder')}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  aria-label={`${t('a11y.expression')} ${index + 1}`}
                  onFocus={onFocus}
                  onBlur={finishEditing}
                  onChange={(event) => onChange(event.target.value)}
                />
              ) : (
                <Suspense
                  fallback={
                    <span className="expr-math__preview expr-math__preview--raw mono">
                      {expression.source || t('graph.placeholder')}
                    </span>
                  }
                >
                  <MathFieldEditor
                    value={expression.source}
                    latex={latex ?? ''}
                    functions={functions}
                    placeholder={t('graph.placeholder')}
                    ariaLabel={`${t('a11y.expression')} ${index + 1}`}
                    initialPoint={editPoint}
                    onChange={onChange}
                    onFocus={onFocus}
                    onBlur={finishEditing}
                  />
                </Suspense>
              )
            ) : (
              <button
                type="button"
                className="expr-math__display"
                onClick={(event) => startEditing({ x: event.clientX, y: event.clientY })}
                onKeyDown={handleDisplayKeyDown}
              >
                {preview}
                <span className="sr-only">
                  {`${t('a11y.expression')} ${index + 1}: ${expression.source}`}
                </span>
              </button>
            )}
          </div>
          {valueText ? <span className="expr-value mono">= {valueText}</span> : null}
          {showKind ? (
            <span className={`kind-chip ${invalid ? 'kind-chip--error' : ''}`}>{kindLabel}</span>
          ) : null}
          <div className="expr-actions">
            {detected.kind === 'list' && detected.list?.length ? (
              <button
                type="button"
                className="expr-action"
                onClick={() => onListToData?.(detected.list ?? [])}
                title={t('graph.listToData')}
                aria-label={t('graph.listToData')}
              >
                <Icon name="table" size={14} />
              </button>
            ) : null}
            <button
              type="button"
              className="expr-action"
              onClick={onToggleHidden}
              title={expression.hidden ? t('common.show') : t('graph.hide')}
              aria-label={expression.hidden ? t('common.show') : t('graph.hide')}
            >
              <Icon name={expression.hidden ? 'eyeOff' : 'eye'} size={14} />
            </button>
            <button
              type="button"
              className="expr-action"
              onClick={onDuplicate}
              title={t('graph.duplicate')}
              aria-label={t('graph.duplicate')}
            >
              <Icon name="copy" size={14} />
            </button>
            <button
              type="button"
              className="expr-action expr-action--danger"
              onClick={onDelete}
              title={t('graph.delete')}
              aria-label={t('graph.delete')}
            >
              <Icon name="trash" size={14} />
            </button>
          </div>
        </div>

        {invalid && detected.error ? (
          <div className="expr-row__error" role="alert">
            <Icon name="alert" size={12} />
            <span>
              {detected.error.message}
              {detected.error.position < expression.source.length ? (
                <span className="expr-row__position">
                  {' '}
                  · {t('graph.error.at', { position: detected.error.position + 1 })}
                </span>
              ) : null}
            </span>
          </div>
        ) : null}

        {detected.domainSource ? (
          <div className="expr-row__meta">
            <span className="expr-chip">domain</span>
            <StaticFormula source={detected.domainSource} functions={functions} />
          </div>
        ) : null}

        {showSlider && expression.slider && sliderName ? (
          <SliderControl
            name={sliderName}
            config={expression.slider}
            onValue={onSliderValue}
            onConfig={onSliderConfig}
          />
        ) : null}
      </div>
    </div>
  );
}
