import { formatNumber } from '../core/math';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';

export function StatusBar() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const active = useAppStore((state) => state.activeWorkspace);
  const cursor = useAppStore((state) => state.cursor);

  const viewport = active === 'geometry' ? doc.geometry.viewport : doc.graph.viewport;
  const zoom = active === 'graph' || active === 'geometry'
    ? Math.round((20 / Math.max(1e-9, viewport.xMax - viewport.xMin)) * 100)
    : null;

  return (
    <footer className="statusbar" aria-label="Status">
      <span className="statusbar__item">
        <span className="statusbar__dot" />
        <strong>{t(`workspace.${active}` as const)}</strong>
      </span>
      {(active === 'graph' || active === 'geometry') && cursor ? (
        <span className="statusbar__item">
          <span>{t('status.coordinates')}</span>
          <strong>
            {formatNumber(cursor.x, 3)}, {formatNumber(cursor.y, 3)}
          </strong>
        </span>
      ) : null}
      <span className="statusbar__item">
        {active === 'graph'
          ? t('status.expressions', { count: doc.graph.expressions.length })
          : active === 'geometry'
            ? t('status.objects', { count: doc.geometry.objects.length })
            : active === 'three'
              ? `${doc.three.surfaces.length + doc.three.curves.length} 3D`
              : `${doc.cas.history.length} CAS`}
      </span>
      {zoom !== null ? (
        <span className="statusbar__item">
          {t('status.zoom')} <strong>{zoom}%</strong>
        </span>
      ) : null}
      <span className="statusbar__spacer" />
      <span className="statusbar__item">
        {t('status.angle')} <strong>{doc.settings.angleMode === 'deg' ? 'deg' : 'rad'}</strong>
      </span>
      <span className="statusbar__item">
        <span>{t('status.offline')}</span>
      </span>
    </footer>
  );
}
