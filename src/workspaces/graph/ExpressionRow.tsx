import { lazy, Suspense, useMemo, useRef } from 'react';
import type { GraphExpression, SliderConfig } from '../../core/document/types';
import type { DetectedExpression } from '../../core/graph/types';
import { formatNumber } from '../../core/math';
import { mathToLatex } from '../../render/mathLatex';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';
import { SliderControl } from './SliderControl';

const KatexHtml = lazy(() => import('../../components/KatexHtml'));

interface ExpressionRowProps {
  expression: GraphExpression;
  detected: DetectedExpression;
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
  invalid: 'error',
  empty: '',
};

export function ExpressionRow({
  expression,
  detected,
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
  onDragStart,
  onDrop,
}: ExpressionRowProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const latex = useMemo(() => mathToLatex(expression.source), [expression.source]);
  const sliderName =
    expression.slider?.name ?? detected.slider?.name ?? (detected.kind === 'slider' ? `p${index + 1}` : null);
  const showSlider = Boolean(expression.slider && sliderName);
  const kindLabel = KIND_LABELS[detected.kind] ?? '';
  const invalid = detected.kind === 'invalid';
  const showKind = ['implicit', 'inequality', 'polar', 'parametric', 'point', 'slider', 'value'].includes(
    detected.kind,
  );
  const resolvedValue = value ?? detected.value;
  const valueText =
    detected.kind === 'value' && resolvedValue !== undefined && Number.isFinite(resolvedValue)
      ? formatNumber(resolvedValue, 6)
      : null;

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
          <div className="expr-math">
            {expression.source ? (
              latex ? (
                <span className="expr-math__preview" aria-hidden="true">
                  <Suspense
                    fallback={<span className="expr-math__preview--raw mono">{expression.source}</span>}
                  >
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
            )}
            <input
              ref={inputRef}
              className="expr-input mono"
              value={expression.source}
              autoFocus={autoFocus}
              placeholder={t('graph.placeholder')}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`${t('a11y.expression')} ${index + 1}`}
              onFocus={onFocus}
              onBlur={onBlur}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  onAddBelow();
                }
                if (event.key === 'ArrowUp' && event.altKey) {
                  event.preventDefault();
                  if (canMoveUp) onMove(-1);
                }
                if (event.key === 'ArrowDown' && event.altKey) {
                  event.preventDefault();
                  if (canMoveDown) onMove(1);
                }
              }}
            />
          </div>
          {valueText ? <span className="expr-value mono">= {valueText}</span> : null}
          {showKind ? (
            <span className={`kind-chip ${invalid ? 'kind-chip--error' : ''}`}>{kindLabel}</span>
          ) : null}
          <div className="expr-actions">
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
            <span className="mono">{detected.domainSource}</span>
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
