import { useMemo, useState } from 'react';
import type { ProbabilityDistribution } from '../../core/graph/probability';
import { sampleDistribution } from '../../core/graph/probability';
import { summarize } from '../../core/graph/statistics';
import { formatNumber } from '../../core/math';
import { Button } from '../../components/ui';
import { useT } from '../../i18n';

interface ProbabilityPanelProps {
  distribution: ProbabilityDistribution;
  onChange: (distribution: ProbabilityDistribution) => void;
}

export function ProbabilityPanel({ distribution, onChange }: ProbabilityPanelProps) {
  const t = useT();
  const [sampleCount, setSampleCount] = useState(50);
  const [samples, setSamples] = useState<number[]>([]);
  const summary = useMemo(() => summarize(samples), [samples]);

  const changeKind = (kind: ProbabilityDistribution['kind']) => {
    if (kind === 'normal') onChange({ kind, mean: 0, stdDev: 1 });
    else if (kind === 'binomial') onChange({ kind, trials: 10, probability: 0.5 });
    else onChange({ kind, min: 0, max: 1 });
  };

  const generate = () => {
    setSamples(sampleDistribution(distribution, sampleCount));
  };

  return (
    <section className="panel__section probability-panel" aria-label={t('graph.probability.title')}>
      <div className="section-title">
        <h3>{t('graph.probability.title')}</h3>
        <span className="eyebrow">
          {distribution.kind === 'normal'
            ? t('graph.probability.normal')
            : distribution.kind === 'binomial'
              ? t('graph.probability.binomial')
              : t('graph.probability.uniform')}
        </span>
      </div>

      <div className="probability-grid">
        <label className="probability-field">
          <span>{t('graph.probability.kind')}</span>
          <select
            className="select"
            value={distribution.kind}
            onChange={(event) => changeKind(event.target.value as ProbabilityDistribution['kind'])}
            aria-label={t('graph.probability.kind')}
          >
            <option value="normal">{t('graph.probability.normal')}</option>
            <option value="binomial">{t('graph.probability.binomial')}</option>
            <option value="uniform">{t('graph.probability.uniform')}</option>
          </select>
        </label>

        {distribution.kind === 'normal' ? (
          <>
            <label className="probability-field">
              <span>{t('graph.probability.mean')}</span>
              <input
                className="input input--mono"
                type="number"
                step="any"
                value={distribution.mean}
                onChange={(event) => onChange({ ...distribution, mean: Number(event.target.value) })}
                aria-label={t('graph.probability.mean')}
              />
            </label>
            <label className="probability-field">
              <span>{t('graph.probability.stdDev')}</span>
              <input
                className="input input--mono"
                type="number"
                min="0.01"
                step="0.1"
                value={distribution.stdDev}
                onChange={(event) => onChange({ ...distribution, stdDev: Number(event.target.value) })}
                aria-label={t('graph.probability.stdDev')}
              />
            </label>
          </>
        ) : null}

        {distribution.kind === 'binomial' ? (
          <>
            <label className="probability-field">
              <span>{t('graph.probability.trials')}</span>
              <input
                className="input input--mono"
                type="number"
                min="1"
                max="100"
                step="1"
                value={distribution.trials}
                onChange={(event) => onChange({ ...distribution, trials: Number(event.target.value) })}
                aria-label={t('graph.probability.trials')}
              />
            </label>
            <label className="probability-field">
              <span>{t('graph.probability.p')}</span>
              <input
                className="input input--mono"
                type="number"
                min="0"
                max="1"
                step="0.01"
                value={distribution.probability}
                onChange={(event) => onChange({ ...distribution, probability: Number(event.target.value) })}
                aria-label={t('graph.probability.p')}
              />
            </label>
          </>
        ) : null}

        {distribution.kind === 'uniform' ? (
          <>
            <label className="probability-field">
              <span>{t('graph.probability.min')}</span>
              <input
                className="input input--mono"
                type="number"
                step="any"
                value={distribution.min}
                onChange={(event) => onChange({ ...distribution, min: Number(event.target.value) })}
                aria-label={t('graph.probability.min')}
              />
            </label>
            <label className="probability-field">
              <span>{t('graph.probability.max')}</span>
              <input
                className="input input--mono"
                type="number"
                step="any"
                value={distribution.max}
                onChange={(event) => onChange({ ...distribution, max: Number(event.target.value) })}
                aria-label={t('graph.probability.max')}
              />
            </label>
          </>
        ) : null}

        <div className="probability-actions">
          <label className="probability-field probability-field--inline">
            <span>{t('graph.probability.samples')}</span>
            <input
              className="input input--mono"
              type="number"
              min="10"
              max="500"
              step="10"
              value={sampleCount}
              onChange={(event) => setSampleCount(Number(event.target.value))}
              aria-label={t('graph.probability.samples')}
            />
          </label>
          <Button size="sm" variant="secondary" icon="sparkle" onClick={generate}>
            {t('graph.probability.generate')}
          </Button>
        </div>
      </div>

      {summary ? (
        <div className="stats-grid probability-sample">
          <div className="stats-cell">
            <span>{t('graph.stats.count')}</span>
            <strong className="mono">{summary.count}</strong>
          </div>
          <div className="stats-cell">
            <span>{t('graph.stats.mean')}</span>
            <strong className="mono">{formatNumber(summary.mean, 4)}</strong>
          </div>
          <div className="stats-cell">
            <span>{t('graph.stats.stdDev')}</span>
            <strong className="mono">{formatNumber(summary.stdDev, 4)}</strong>
          </div>
        </div>
      ) : null}
    </section>
  );
}
