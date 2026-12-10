import { useState } from 'react';
import type { DataPoint, RegressionConfig, RegressionModel } from '../../core/document/types';
import type { RegressionResult } from '../../core/graph/types';
import { formatNumber } from '../../core/math';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';
import StaticFormula from '../../components/StaticFormula';
import type { ProbabilityDistribution } from '../../core/graph/probability';
import { summarize } from '../../core/graph/statistics';
import { Button, Switch } from '../../components/ui';
import { StatisticsPanel } from './StatisticsPanel';
import { ProbabilityPanel } from './ProbabilityPanel';

interface DataPanelProps {
  data: DataPoint[];
  regression: RegressionConfig;
  fit: RegressionResult | null;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<Pick<DataPoint, 'x' | 'y'>>) => void;
  onDelete: (id: string) => void;
  onPaste: (text: string) => void;
  onClear: () => void;
  onExport: () => void;
  onModel: (model: RegressionModel) => void;
  onEnabled: (enabled: boolean) => void;
  onResiduals: (show: boolean) => void;
  onInsertFit: () => void;
}

const MODELS: RegressionModel[] = [
  'linear',
  'quadratic',
  'cubic',
  'exponential',
  'logarithmic',
  'power',
  'sinusoidal',
];

export function DataPanel({
  data,
  regression,
  fit,
  onAdd,
  onUpdate,
  onDelete,
  onPaste,
  onClear,
  onExport,
  onModel,
  onEnabled,
  onResiduals,
  onInsertFit,
}: DataPanelProps) {
  const t = useT();
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [distribution, setDistribution] = useState<ProbabilityDistribution>(() => {
    const summary = summarize(data.map((point) => point.x));
    return {
      kind: 'normal',
      mean: summary ? Number(summary.mean.toFixed(4)) : 0,
      stdDev: summary && summary.stdDev > 0 ? Number(summary.stdDev.toFixed(4)) : 1,
    };
  });

  return (
    <div className="data-panel">
      <section className="panel__section">
        <div className="section-title">
          <h3>{t('graph.data')}</h3>
          <span className="eyebrow">{t('graph.data.count', { count: data.length })}</span>
        </div>
        <p className="hint">{t('graph.data.hint')}</p>
        <div className="data-actions">
          <Button size="sm" icon="plus" onClick={onAdd}>
            {t('graph.data.addPoint')}
          </Button>
          <Button size="sm" icon="table" onClick={() => setPasteOpen((open) => !open)}>
            {t('graph.data.paste')}
          </Button>
          {data.length ? (
            <>
              <Button size="sm" variant="ghost" icon="download" onClick={onExport}>
                {t('graph.data.exportCsv')}
              </Button>
              <Button size="sm" variant="ghost" icon="trash" onClick={onClear}>
                {t('graph.data.clear')}
              </Button>
            </>
          ) : null}
        </div>

        {pasteOpen ? (
          <div className="data-paste">
            <textarea
              className="textarea"
              value={pasteText}
              placeholder={'x, y\n0, 1\n1, 3\n2, 5'}
              onChange={(event) => setPasteText(event.target.value)}
            />
            <div className="row">
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  onPaste(pasteText);
                  setPasteText('');
                  setPasteOpen(false);
                }}
              >
                {t('graph.data.paste')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPasteOpen(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : null}

        {data.length === 0 ? (
          <p className="data-empty">{t('graph.data.empty')}</p>
        ) : (
          <div className="data-table">
            <div className="data-table__head">
              <span>{t('graph.data.x')}</span>
              <span>{t('graph.data.y')}</span>
              <span />
            </div>
            {data.map((point) => (
              <div className="data-table__row" key={point.id}>
                <input
                  className="input input--mono"
                  type="number"
                  value={point.x}
                  step="any"
                  onChange={(event) => onUpdate(point.id, { x: Number(event.target.value) })}
                  aria-label={`${t('graph.data.x')} ${point.x}`}
                />
                <input
                  className="input input--mono"
                  type="number"
                  value={point.y}
                  step="any"
                  onChange={(event) => onUpdate(point.id, { y: Number(event.target.value) })}
                  aria-label={`${t('graph.data.y')} ${point.y}`}
                />
                <button
                  type="button"
                  className="expr-action"
                  onClick={() => onDelete(point.id)}
                  aria-label={t('common.delete')}
                  title={t('common.delete')}
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <StatisticsPanel data={data} distribution={distribution} />

      <ProbabilityPanel distribution={distribution} onChange={setDistribution} />

      <section className="panel__section">
        <div className="section-title">
          <h3>{t('graph.regression.model')}</h3>
          <Switch checked={regression.enabled} onChange={onEnabled} label={t('graph.regression.fit')} />
        </div>
        <div className="regression-grid">
          <select
            className="select"
            value={regression.model}
            onChange={(event) => onModel(event.target.value as RegressionModel)}
            aria-label={t('graph.regression.model')}
          >
            {MODELS.map((model) => (
              <option key={model} value={model}>
                {t(`graph.regression.${model}` as never)}
              </option>
            ))}
          </select>
          <label className="check-row">
            <input
              type="checkbox"
              checked={regression.showResiduals}
              onChange={(event) => onResiduals(event.target.checked)}
            />
            <span>{t('graph.regression.residuals')}</span>
          </label>
        </div>
        {fit ? (
          fit.ok ? (
            <div className="fit-card">
              <div className="fit-card__equation">
                <StaticFormula source={fit.expression} />
              </div>
              <div className="fit-card__meta">
                <span>
                  {t('graph.regression.r2')} <strong>{formatNumber(fit.r2, 5)}</strong>
                </span>
                <Button size="sm" variant="secondary" icon="plus" onClick={onInsertFit}>
                  {t('graph.regression.insert')}
                </Button>
              </div>
            </div>
          ) : (
            <p className="hint hint--error">{fit.error}</p>
          )
        ) : (
          <p className="hint">{t('graph.regression.none')}</p>
        )}
      </section>
    </div>
  );
}
