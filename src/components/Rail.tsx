import type { WorkspaceId } from '../core/document/types';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import type { TranslationKey } from '../i18n';
import { Icon } from './Icons';
import type { IconName } from './Icons';

const WORKSPACES: Array<{ id: WorkspaceId; icon: IconName; key: TranslationKey }> = [
  { id: 'graph', icon: 'graph', key: 'workspace.graph' },
  { id: 'geometry', icon: 'geometry', key: 'workspace.geometry' },
  { id: 'three', icon: 'cube', key: 'workspace.three' },
  { id: 'cas', icon: 'sigma', key: 'workspace.cas' },
];

export function Rail() {
  const t = useT();
  const active = useAppStore((state) => state.activeWorkspace);
  const setWorkspace = useAppStore((state) => state.setWorkspace);
  const setDialog = useAppStore((state) => state.setDialog);

  return (
    <aside className="rail" aria-label="Workspaces">
      <button
        type="button"
        className="rail__brand"
        onClick={() => setDialog('help', true)}
        aria-label={t('help.title')}
        title={t('help.title')}
      >
        <Icon name="logo" className="rail__mark" size={27} strokeWidth={1.4} />
      </button>
      <nav className="rail__nav" aria-label="Workspaces">
        {WORKSPACES.map((workspace) => (
          <button
            key={workspace.id}
            type="button"
            className="rail__item"
            aria-current={active === workspace.id ? 'page' : undefined}
            aria-label={t(workspace.key)}
            title={t(workspace.key)}
            onClick={() => setWorkspace(workspace.id)}
          >
            <Icon name={workspace.icon} size={20} />
            <span className="rail__label">{t(workspace.key)}</span>
          </button>
        ))}
      </nav>
      <div className="rail__bottom">
        <button
          type="button"
          className="chrome-btn"
          onClick={() => setDialog('palette', true)}
          aria-label={t('top.palette')}
          title={`${t('top.palette')} (Ctrl/Cmd+K)`}
        >
          <Icon name="command" size={17} />
        </button>
        <button
          type="button"
          className="chrome-btn"
          onClick={() => setDialog('settings', true)}
          aria-label={t('top.settings')}
          title={t('top.settings')}
        >
          <Icon name="settings" size={17} />
        </button>
        <button
          type="button"
          className="chrome-btn"
          onClick={() => setDialog('help', true)}
          aria-label={t('top.help')}
          title={t('top.help')}
        >
          <Icon name="help" size={17} />
        </button>
        <span className="rail__version">v1.0</span>
      </div>
    </aside>
  );
}
