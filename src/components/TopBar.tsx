import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { IconButton } from './ui';
import { Icon } from './Icons';

interface TopBarProps {
  onSave: () => void;
  onShare: () => void;
  onExport: () => void;
  onExportSvg: () => void;
  onExportPdf: () => void;
  onExportTikz: () => void;
  onPrint: () => void;
}

export function TopBar({
  onSave,
  onShare,
  onExport,
  onExportSvg,
  onExportPdf,
  onExportTikz,
  onPrint,
}: TopBarProps) {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const active = useAppStore((state) => state.activeWorkspace);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);
  const canUndo = useAppStore((state) => state.past.length > 0);
  const canRedo = useAppStore((state) => state.future.length > 0);
  const saving = useAppStore((state) => state.saving);
  const lastSavedAt = useAppStore((state) => state.lastSavedAt);
  const setTheme = useAppStore((state) => state.setTheme);
  const setDialog = useAppStore((state) => state.setDialog);
  const beginTransaction = useAppStore((state) => state.beginTransaction);
  const panelOpen = useAppStore((state) => state.panelOpen);
  const setPanelOpen = useAppStore((state) => state.setPanelOpen);

  const workspaceKey = `workspace.${active}` as const;

  return (
    <header className="topbar">
      <div className="topbar__wordmark">{t('app.name')}</div>
      <div className="topbar__separator" />
      <div className="topbar__doc">
        <span className="topbar__workspace">{t(workspaceKey)}</span>
        <input
          className="topbar__title"
          value={doc.title}
          aria-label={t('top.title')}
          title={t('top.title')}
          onFocus={beginTransaction}
          onChange={(event) =>
            updateDoc((current) => ({ ...current, title: event.target.value.slice(0, 120) }), {
              history: false,
            })
          }
        />
      </div>
      <div className="topbar__status" aria-live="polite">
        <span className={`topbar__save-dot ${saving ? 'topbar__save-dot--saving' : ''}`} />
        {saving ? t('app.saving') : lastSavedAt ? t('app.saved') : t('app.local')}
      </div>
      <div className="topbar__actions">
        <div className="topbar__group">
          <IconButton chrome icon="undo" label={t('top.undo')} onClick={undo} disabled={!canUndo} />
          <IconButton chrome icon="redo" label={t('top.redo')} onClick={redo} disabled={!canRedo} />
        </div>
        <div className="topbar__group topbar__group--persist">
          <IconButton chrome icon="save" label={t('top.save')} onClick={onSave} />
          <IconButton chrome icon="share" label={t('top.share')} onClick={onShare} />
          <IconButton chrome icon="download" label={t('top.export')} onClick={onExport} />
          <IconButton chrome icon="file" label={t('top.exportSvg')} onClick={onExportSvg} />
          <IconButton chrome icon="pdf" label={t('top.exportPdf')} onClick={onExportPdf} />
          <IconButton chrome icon="code" label={t('top.exportTikz')} onClick={onExportTikz} />
          <IconButton chrome icon="printer" label={t('top.print')} onClick={onPrint} />
        </div>
        <div className="topbar__group">
          <IconButton
            chrome
            icon="command"
            label={t('top.palette')}
            onClick={() => setDialog('palette', true)}
          />
          <IconButton
            chrome
            icon={doc.settings.theme === 'dark' ? 'sun' : 'moon'}
            label={doc.settings.theme === 'dark' ? t('top.theme.dark') : t('top.theme.light')}
            onClick={() => setTheme(doc.settings.theme === 'dark' ? 'light' : 'dark')}
          />
          <IconButton
            chrome
            icon="settings"
            label={t('top.settings')}
            data-action="settings"
            onClick={() => setDialog('settings', true)}
          />
          <button
            type="button"
            className="chrome-btn panel-toggle"
            onClick={() => setPanelOpen(!panelOpen)}
            aria-label={panelOpen ? t('panel.close') : t('panel.open')}
            title={panelOpen ? t('panel.close') : t('panel.open')}
          >
            <Icon name="panel" size={17} />
          </button>
        </div>
      </div>
    </header>
  );
}
