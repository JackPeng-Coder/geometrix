import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { Dialog } from './Dialog';
import { Segmented, Switch } from './ui';
import type { GridMode, Language, ThemeMode } from '../core/document/types';

export function SettingsDialog() {
  const t = useT();
  const open = useAppStore((state) => state.settingsOpen);
  const setDialog = useAppStore((state) => state.setDialog);
  const doc = useAppStore((state) => state.doc);
  const setTheme = useAppStore((state) => state.setTheme);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setAngleMode = useAppStore((state) => state.setAngleMode);
  const updateDoc = useAppStore((state) => state.updateDoc);

  const setGrid = (grid: GridMode) => {
    updateDoc((current) => ({ ...current, graph: { ...current.graph, grid } }), { history: true });
  };

  return (
    <Dialog
      open={open}
      title={t('settings.title')}
      subtitle={t('settings.about.body')}
      onClose={() => setDialog('settings', false)}
    >
      <div className="settings-sections">
        <section className="settings-section">
          <span className="eyebrow">{t('settings.appearance')}</span>
          <div className="settings-row">
            <span>{t('settings.theme')}</span>
            <Segmented<ThemeMode>
              value={doc.settings.theme}
              onChange={setTheme}
              ariaLabel={t('settings.theme')}
              options={[
                { value: 'light', label: t('settings.theme.light') },
                { value: 'dark', label: t('settings.theme.dark') },
              ]}
            />
          </div>
          <div className="settings-row">
            <span>{t('settings.language')}</span>
            <Segmented<Language>
              value={doc.settings.language}
              onChange={setLanguage}
              ariaLabel={t('settings.language')}
              options={[
                { value: 'en', label: t('settings.language.en') },
                { value: 'zh', label: t('settings.language.zh') },
              ]}
            />
          </div>
          <div className="settings-row">
            <span>{t('settings.presentation')}</span>
            <Switch
              checked={doc.settings.presentation}
              label={t('settings.presentation')}
              onChange={(presentation) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    settings: { ...current.settings, presentation },
                  }),
                  { history: true },
                )
              }
            />
          </div>
          <div className="settings-row">
            <span>{t('settings.highContrast')}</span>
            <Switch
              checked={doc.settings.highContrast}
              label={t('settings.highContrast')}
              onChange={(highContrast) =>
                updateDoc(
                  (current) => ({
                    ...current,
                    settings: { ...current.settings, highContrast },
                  }),
                  { history: true },
                )
              }
            />
          </div>
        </section>

        <section className="settings-section">
          <span className="eyebrow">{t('settings.math')}</span>
          <div className="settings-row">
            <span>{t('settings.angle')}</span>
            <Segmented<'rad' | 'deg'>
              value={doc.settings.angleMode}
              onChange={setAngleMode}
              ariaLabel={t('settings.angle')}
              options={[
                { value: 'rad', label: t('settings.angle.rad') },
                { value: 'deg', label: t('settings.angle.deg') },
              ]}
            />
          </div>
          <div className="settings-row">
            <span>{t('settings.grid')}</span>
            <Segmented<GridMode>
              value={doc.graph.grid}
              onChange={setGrid}
              ariaLabel={t('settings.grid')}
              options={[
                { value: 'cartesian', label: t('settings.grid.cartesian') },
                { value: 'polar', label: t('settings.grid.polar') },
                { value: 'none', label: t('settings.grid.none') },
              ]}
            />
          </div>
        </section>

        <section className="settings-section">
          <span className="eyebrow">{t('settings.shortcuts')}</span>
          <div className="shortcut-grid">
            <span>{t('help.shortcut.palette')}</span>
            <span>
              <span className="kbd">Ctrl</span> <span className="kbd">K</span>
            </span>
            <span>{t('help.shortcut.undo')}</span>
            <span>
              <span className="kbd">Ctrl</span> <span className="kbd">Z</span>
            </span>
            <span>{t('help.shortcut.redo')}</span>
            <span>
              <span className="kbd">Ctrl</span> <span className="kbd">Shift</span>{' '}
              <span className="kbd">Z</span>
            </span>
            <span>{t('help.shortcut.save')}</span>
            <span>
              <span className="kbd">Ctrl</span> <span className="kbd">S</span>
            </span>
            <span>{t('help.shortcut.share')}</span>
            <span>
              <span className="kbd">Ctrl</span> <span className="kbd">Shift</span>{' '}
              <span className="kbd">S</span>
            </span>
            <span>{t('help.shortcut.workspaces')}</span>
            <span>
              <span className="kbd">Alt</span> <span className="kbd">1–4</span>
            </span>
          </div>
        </section>

        <section className="settings-section settings-about">
          <span className="eyebrow">{t('settings.about')}</span>
          <p>{t('settings.about.body')}</p>
          <div className="settings-about__meta">
            <span>{t('settings.version')} 1.0.0</span>
            <span>{t('settings.license')}</span>
            <a href="https://github.com/JackPeng-Coder/geometrix" target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
