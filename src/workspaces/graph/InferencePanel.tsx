import { useMemo, useState } from 'react';
import { analyzeMean } from '../../core/graph/inference';
import type { MeanTestKind } from '../../core/graph/inference';
import { formatNumber } from '../../core/math';
import { useT } from '../../i18n';

interface InferencePanelProps {
  values: number[];
}

function formatPValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value < 0.0001) return '< 0.0001';
  return formatNumber(value, 4);
}

export function InferencePanel({ values }: InferencePanelProps) {
  const t = useT();
  const [test, setTest] = useState<MeanTestKind>('t');
  const [nullMean, setNullMean] = useState(0);
  const [knownStdDev, setKnownStdDev] = useState(1);
  const [confidence, setConfidence] = useState(0.95);
  const [alpha, setAlpha] = useState(0.05);
  const result = useMemo(
    () =>
      analyzeMean(values, {
        test,
        nullMean,
        knownStdDev,
        confidence,
        alpha,
      }),
    [values, test, nullMean, knownStdDev, confidence, alpha],
  );

  return (
    <div className="stats-chart inference-panel">
      <div className="stats-chart__title">
        <h4>{t('graph.inference.title')}</h4>
        <span className="eyebrow">{test === 't' ? 't' : 'z'}</span>
      </div>

      <div className="inference-controls">
        <label className="probability-field">
          <span>{t('graph.inference.test')}</span>
          <select
            className="select"
            value={test}
            onChange={(event) => setTest(event.target.value as MeanTestKind)}
            aria-label={t('graph.inference.test')}
          >
            <option value="t">{t('graph.inference.tTest')}</option>
            <option value="z">{t('graph.inference.zTest')}</option>
          </select>
        </label>
        <label className="probability-field">
          <span>{t('graph.inference.nullMean')}</span>
          <input
            className="input input--mono"
            type="number"
            step="any"
            value={nullMean}
            onChange={(event) => setNullMean(Number(event.target.value))}
            aria-label={t('graph.inference.nullMean')}
          />
        </label>
        {test === 'z' ? (
          <label className="probability-field">
            <span>{t('graph.inference.knownStdDev')}</span>
            <input
              className="input input--mono"
              type="number"
              min="0.0001"
              step="0.1"
              value={knownStdDev}
              onChange={(event) => setKnownStdDev(Number(event.target.value))}
              aria-label={t('graph.inference.knownStdDev')}
            />
          </label>
        ) : null}
        <label className="probability-field">
          <span>{t('graph.inference.confidence')}</span>
          <select
            className="select"
            value={confidence}
            onChange={(event) => setConfidence(Number(event.target.value))}
            aria-label={t('graph.inference.confidence')}
          >
            <option value="0.9">90%</option>
            <option value="0.95">95%</option>
            <option value="0.99">99%</option>
          </select>
        </label>
        <label className="probability-field">
          <span>{t('graph.inference.alpha')}</span>
          <select
            className="select"
            value={alpha}
            onChange={(event) => setAlpha(Number(event.target.value))}
            aria-label={t('graph.inference.alpha')}
          >
            <option value="0.01">0.01</option>
            <option value="0.05">0.05</option>
            <option value="0.1">0.10</option>
          </select>
        </label>
      </div>

      {result ? (
        <div className="stats-grid inference-results">
          <div className="stats-cell">
            <span>{t('graph.inference.statistic')}</span>
            <strong className="mono">
              {test} = {formatNumber(result.statistic, 4)}
            </strong>
          </div>
          {test === 't' ? (
            <div className="stats-cell">
              <span>{t('graph.inference.df')}</span>
              <strong className="mono">{result.df}</strong>
            </div>
          ) : null}
          <div className="stats-cell">
            <span>{t('graph.inference.pValue')}</span>
            <strong className="mono">{formatPValue(result.pValue)}</strong>
          </div>
          <div className="stats-cell inference-interval">
            <span>{t('graph.inference.interval')}</span>
            <strong className="mono">
              [{formatNumber(result.interval.lower, 4)}, {formatNumber(result.interval.upper, 4)}]
            </strong>
          </div>
          <div
            className={`stats-cell inference-decision ${
              result.reject ? 'inference-decision--reject' : 'inference-decision--retain'
            }`}
          >
            <span>{t('graph.inference.decision')}</span>
            <strong>{result.reject ? t('graph.inference.reject') : t('graph.inference.retain')}</strong>
          </div>
        </div>
      ) : (
        <p className="hint">{t('graph.inference.needTwo')}</p>
      )}
    </div>
  );
}
