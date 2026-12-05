import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { Dialog } from './Dialog';
import { Icon } from './Icons';

const SHORTCUTS = [
  ['help.shortcut.palette', ['Ctrl', 'K']],
  ['help.shortcut.undo', ['Ctrl', 'Z']],
  ['help.shortcut.redo', ['Ctrl', 'Shift', 'Z']],
  ['help.shortcut.save', ['Ctrl', 'S']],
  ['help.shortcut.share', ['Ctrl', 'Shift', 'S']],
  ['help.shortcut.workspaces', ['Alt', '1–4']],
  ['help.shortcut.escape', ['Esc']],
] as const;

export function HelpDialog() {
  const t = useT();
  const open = useAppStore((state) => state.helpOpen);
  const setDialog = useAppStore((state) => state.setDialog);

  return (
    <Dialog
      open={open}
      title={t('help.title')}
      subtitle={t('help.body')}
      onClose={() => setDialog('help', false)}
    >
      <div className="help-sections">
        <section className="help-section">
          <span className="help-icon">
            <Icon name="graph" size={18} />
          </span>
          <div>
            <h3>{t('help.graph')}</h3>
            <p>{t('help.graph.body')}</p>
          </div>
        </section>
        <section className="help-section">
          <span className="help-icon">
            <Icon name="target" size={18} />
          </span>
          <div>
            <h3>{t('help.slider')}</h3>
            <p>{t('help.slider.body')}</p>
          </div>
        </section>
        <section className="help-section">
          <span className="help-icon">
            <Icon name="geometry" size={18} />
          </span>
          <div>
            <h3>{t('help.geometry')}</h3>
            <p>{t('help.geometry.body')}</p>
          </div>
        </section>
        <section className="help-section">
          <span className="help-icon">
            <Icon name="sigma" size={18} />
          </span>
          <div>
            <h3>{t('help.cas')}</h3>
            <p>{t('help.cas.body')}</p>
          </div>
        </section>

        <section className="help-section help-section--shortcuts">
          <div>
            <h3>{t('settings.shortcuts')}</h3>
            <div className="shortcut-grid">
              {SHORTCUTS.map(([key, keys]) => (
                <div className="shortcut-row" key={key}>
                  <span>{t(key)}</span>
                  <span className="shortcut-keys">
                    {keys.map((item) => (
                      <span className="kbd" key={item}>
                        {item}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
