import { useMemo, useState } from 'react';
import type { DataPoint } from '../../core/document/types';
import type { ProbabilityDistribution } from '../../core/graph/probability';
import { expectedCounts } from '../../core/graph/probability';
import { histogram, summarize } from '../../core/graph/statistics';
import { formatNumber } from '../../core/math';
import { useT } from '../../i18n';
import { InferencePanel } from './InferencePanel';

type Axis = 'x' | 'y';
type ChartMode = 'both' | 'histogram' | 'box';

interface StatisticsPanelProps {
  data: DataPoint[];
  distribution?: ProbabilityDistribution | null;
}

const CHART_WIDTH = 240;
const HISTOGRAM_HEIGHT = 98;
const BOX_HEIGHT = 58;
const PADDING = 12;

export function StatisticsPanel({ data, distribution }: StatisticsPanelProps) {
  const t = useT();
  const [axis, setAxis] = useState<Axis>('x');
  const [chartMode, setChartMode] = useState<ChartMode>('both');
  const values = useMemo(() => data.map((point) => point[axis]), [data, axis]);
  const summary = useMemo(() => summarize(values), [values]);
  const bins = useMemo(() => histogram(values), [values]);

  if (!summary) {
    return null;
  }

  const rows: Array<[string, string]> = [
    [t('graph.stats.count'), String(summary.count)],
    [t('graph.stats.mean'), formatNumber(summary.mean, 5)],
    [t('graph.stats.median'), formatNumber(summary.median, 5)],
    [t('graph.stats.stdDev'), formatNumber(summary.stdDev, 5)],
    [t('graph.stats.q1'), formatNumber(summary.q1, 5)],
    [t('graph.stats.q3'), formatNumber(summary.q3, 5)],
    [t('graph.stats.min'), formatNumber(summary.min, 5)],
    [t('graph.stats.max'), formatNumber(summary.max, 5)],
  ];

  const innerWidth = CHART_WIDTH - PADDING * 2;
  const expected = distribution ? expectedCounts(distribution, bins, summary.count) : [];
  const maxCount = Math.max(1, ...bins.map((bin) => bin.count), ...expected);
  const barWidth = innerWidth / Math.max(1, bins.length);
  const chartBottom = HISTOGRAM_HEIGHT - PADDING;
  const chartTop = PADDING;

  const range = summary.max - summary.min;
  const scaleX = (value: number): number =>
    range < 1e-12 ? CHART_WIDTH / 2 : PADDING + ((value - summary.min) / range) * innerWidth;
  const boxTop = (BOX_HEIGHT - 20) / 2;

  return (
    <section className="panel__section stats-panel" aria-label={t('graph.stats.title')}>
      <div className="section-title">
        <h3>{t('graph.stats.title')}</h3>
        <div className="stats-axis" role="group" aria-label={t('graph.stats.axis')}>
          {(['x', 'y'] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`stats-axis__button ${axis === value ? 'is-active' : ''}`}
              aria-pressed={axis === value}
              onClick={() => setAxis(value)}
            >
              {value === 'x' ? t('graph.stats.x') : t('graph.stats.y')}
            </button>
          ))}
        </div>
      </div>

      <div className="stats-axis" role="group" aria-label={t('graph.stats.chart')}>
        {(
          [
            ['both', t('graph.stats.chart.both')],
            ['histogram', t('graph.stats.histogram')],
            ['box', t('graph.stats.boxPlot')],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`stats-axis__button ${chartMode === value ? 'is-active' : ''}`}
            aria-pressed={chartMode === value}
            onClick={() => setChartMode(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="stats-grid stats-summary">
        {rows.map(([label, value]) => (
          <div className="stats-cell" key={label}>
            <span>{label}</span>
            <strong className="mono">{value}</strong>
          </div>
        ))}
      </div>

      {chartMode !== 'box' ? (
        <div className="stats-chart">
          <div className="stats-chart__title">
            <h4>{t('graph.stats.histogram')}</h4>
            <div className="stats-chart__meta">
              <span className="eyebrow">{t('graph.stats.bins', { count: bins.length })}</span>
              {distribution ? (
                <span className="stats-chart__legend">
                  <i className="stats-chart__legend-swatch" />
                  {t('graph.probability.overlay')}
                </span>
              ) : null}
            </div>
          </div>
          <svg
            className="stats-histogram"
            viewBox={`0 0 ${CHART_WIDTH} ${HISTOGRAM_HEIGHT}`}
            role="img"
            aria-label={t('graph.stats.histogramLabel', { axis })}
          >
            {bins.map((bin, index) => {
              const height = (bin.count / maxCount) * (chartBottom - chartTop);
              return (
                <rect
                  key={`${bin.from}-${index}`}
                  className="stats-histogram__bar"
                  x={PADDING + index * barWidth + 1}
                  y={chartBottom - height}
                  width={Math.max(1, barWidth - 2)}
                  height={height}
                >
                  <title>{`${formatNumber(bin.from, 4)} – ${formatNumber(bin.to, 4)}: ${bin.count}`}</title>
                </rect>
              );
            })}
            <line
              className="stats-chart__axis"
              x1={PADDING}
              x2={CHART_WIDTH - PADDING}
              y1={chartBottom + 0.5}
              y2={chartBottom + 0.5}
            />
            {expected.length ? (
              <polyline
                className="stats-histogram__model"
                points={expected
                  .map((value, index) => {
                    const x = PADDING + (index + 0.5) * barWidth;
                    const y = chartBottom - (value / maxCount) * (chartBottom - chartTop);
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            ) : null}
          </svg>
          <div className="stats-chart__range mono">
            <span>{formatNumber(summary.min, 4)}</span>
            <span>{formatNumber(summary.max, 4)}</span>
          </div>
        </div>
      ) : null}

      {chartMode !== 'histogram' ? (
        <div className="stats-chart">
          <div className="stats-chart__title">
            <h4>{t('graph.stats.boxPlot')}</h4>
          </div>
          <svg
            className="stats-boxplot"
            viewBox={`0 0 ${CHART_WIDTH} ${BOX_HEIGHT}`}
            role="img"
            aria-label={t('graph.stats.boxLabel', { axis })}
          >
            <line
              className="stats-chart__whisker"
              x1={scaleX(summary.min)}
              x2={scaleX(summary.max)}
              y1={BOX_HEIGHT / 2}
              y2={BOX_HEIGHT / 2}
            />
            <line
              className="stats-chart__whisker"
              x1={scaleX(summary.min)}
              x2={scaleX(summary.min)}
              y1={BOX_HEIGHT / 2 - 8}
              y2={BOX_HEIGHT / 2 + 8}
            />
            <line
              className="stats-chart__whisker"
              x1={scaleX(summary.max)}
              x2={scaleX(summary.max)}
              y1={BOX_HEIGHT / 2 - 8}
              y2={BOX_HEIGHT / 2 + 8}
            />
            <rect
              className="stats-boxplot__box"
              x={scaleX(summary.q1)}
              y={boxTop}
              width={Math.max(1, scaleX(summary.q3) - scaleX(summary.q1))}
              height={20}
              rx={2}
            />
            <line
              className="stats-boxplot__median"
              x1={scaleX(summary.median)}
              x2={scaleX(summary.median)}
              y1={boxTop}
              y2={boxTop + 20}
            />
          </svg>
          <div className="stats-chart__range mono">
            <span>Q1 {formatNumber(summary.q1, 4)}</span>
            <span>Q3 {formatNumber(summary.q3, 4)}</span>
          </div>
        </div>
      ) : null}

      <InferencePanel values={values} />
    </section>
  );
}
