import type { AnalysisPoint } from '../../core/graph/types';
import { formatNumber } from '../../core/math';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';

interface AnalysisCardProps {
  points: AnalysisPoint[];
  colors: Record<string, string>;
  onClose: () => void;
  onFocus: (point: AnalysisPoint) => void;
}

export function AnalysisCard({ points, colors, onClose, onFocus }: AnalysisCardProps) {
  const t = useT();
  const roots = points.filter((point) => point.kind === 'root');
  const extrema = points.filter((point) => point.kind === 'extremum');
  const intersections = points.filter((point) => point.kind === 'intersection');

  const group = (
    title: string,
    items: AnalysisPoint[],
    symbol: string,
  ) =>
    items.length ? (
      <div className="analysis-group">
        <div className="analysis-group__title">
          <span className="analysis-symbol">{symbol}</span>
          <span>{title}</span>
          <span className="analysis-count">{items.length}</span>
        </div>
        <div className="analysis-list">
          {items.slice(0, 12).map((point, index) => (
            <button
              type="button"
              key={`${point.kind}-${point.x}-${index}`}
              className="analysis-point"
              onClick={() => onFocus(point)}
              title={`${formatNumber(point.x, 4)}, ${formatNumber(point.y, 4)}`}
            >
              <span
                className="analysis-dot"
                style={{ background: colors[point.expressionIds[0] ?? ''] ?? 'var(--accent)' }}
              />
              <span className="mono">
                ({formatNumber(point.x, 4)}, {formatNumber(point.y, 4)})
              </span>
            </button>
          ))}
        </div>
      </div>
    ) : null;

  return (
    <aside className="analysis-card" aria-label={t('graph.analysis')}>
      <div className="analysis-card__head">
        <div>
          <span className="eyebrow">{t('graph.analysis')}</span>
          <strong>{points.length}</strong>
        </div>
        <button
          type="button"
          className="expr-action"
          onClick={onClose}
          aria-label={t('common.close')}
          title={t('common.close')}
        >
          <Icon name="close" size={14} />
        </button>
      </div>
      {points.length === 0 ? (
        <p className="hint">{t('graph.analysis.empty')}</p>
      ) : (
        <div className="analysis-groups">
          {group(t('graph.analysis.roots'), roots, '●')}
          {group(t('graph.analysis.extrema'), extrema, '◆')}
          {group(t('graph.analysis.intersections'), intersections, '■')}
        </div>
      )}
      <p className="analysis-card__hint">{t('graph.tip.analyze')}</p>
    </aside>
  );
}
