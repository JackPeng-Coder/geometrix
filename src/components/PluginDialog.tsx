import { useState } from 'react';
import { Dialog } from './Dialog';
import { Button } from './ui';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { parsePluginManifest } from '../core/plugins';

const SAMPLE = JSON.stringify(
  {
    id: 'sample.tools',
    name: 'Sample tools',
    version: '1.0.0',
    description: 'Adds a parabola and a point, and renames the worksheet.',
    permissions: ['addGraphExpression', 'addGeometryPoint', 'setTitle'],
    commands: [
      {
        id: 'add-parabola',
        label: 'Plugin: Add parabola',
        permission: 'addGraphExpression',
        action: { type: 'addGraphExpression', source: 'y = x^2 - 2' },
      },
      {
        id: 'add-point',
        label: 'Plugin: Add point P',
        permission: 'addGeometryPoint',
        condition: { type: 'expressionCountAtLeast', value: 1 },
        action: { type: 'addGeometryPoint', x: 1, y: 2, name: 'P' },
      },
      {
        id: 'rename',
        label: 'Plugin: Name this worksheet',
        permission: 'setTitle',
        action: { type: 'setTitle', title: 'Plugin worksheet' },
      },
    ],
  },
  null,
  2,
);

export function PluginDialog() {
  const t = useT();
  const open = useAppStore((state) => state.pluginsOpen);
  const setDialog = useAppStore((state) => state.setDialog);
  const plugins = useAppStore((state) => state.plugins);
  const installPlugin = useAppStore((state) => state.installPlugin);
  const removePlugin = useAppStore((state) => state.removePlugin);
  const runPluginCommand = useAppStore((state) => state.runPluginCommand);
  const showToast = useAppStore((state) => state.showToast);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const install = () => {
    const result = parsePluginManifest(text);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    installPlugin(result.manifest);
    setError(null);
    setText('');
    showToast(t('plugins.installed', { name: result.manifest.name }), 'success');
  };

  const run = (pluginId: string, commandId: string, label: string) => {
    const result = runPluginCommand(pluginId, commandId);
    if (!result.ok) {
      showToast(`${label}: ${result.error}`, 'error');
      return;
    }
    showToast(t('plugins.ran', { name: label }), 'success');
  };

  return (
    <Dialog
      open={open}
      title={t('plugins.title')}
      subtitle={t('plugins.subtitle')}
      onClose={() => setDialog('plugins', false)}
      wide
      footer={
        <Button variant="ghost" onClick={() => setDialog('plugins', false)}>
          {t('common.close')}
        </Button>
      }
    >
      <div className="plugin-manager">
        <div className="plugin-manager__install">
          <div className="section-title">
            <h3>{t('plugins.install')}</h3>
            <Button size="sm" variant="ghost" icon="sparkle" onClick={() => setText(SAMPLE)}>
              {t('plugins.sample')}
            </Button>
          </div>
          <textarea
            className="textarea plugin-manager__input"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            spellCheck={false}
            aria-label={t('plugins.manifest')}
            placeholder={t('plugins.placeholder')}
          />
          {error ? (
            <p className="plugin-manager__error" role="alert">
              {error}
            </p>
          ) : null}
          <Button size="sm" icon="download" onClick={install} disabled={!text.trim()}>
            {t('plugins.installAction')}
          </Button>
          <p className="hint">{t('plugins.safety')}</p>
        </div>

        <div className="plugin-manager__installed">
          <div className="section-title">
            <h3>{t('plugins.installedTitle')}</h3>
            <span className="eyebrow">{plugins.length}</span>
          </div>
          {plugins.length ? (
            <div className="plugin-list">
              {plugins.map((plugin) => (
                <article key={plugin.id} className="plugin-card">
                  <div className="plugin-card__head">
                    <div>
                      <strong>{plugin.name}</strong>
                      <span className="mono"> v{plugin.version}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="trash"
                      aria-label={t('plugins.remove', { name: plugin.name })}
                      onClick={() => {
                        removePlugin(plugin.id);
                        showToast(t('plugins.removed', { name: plugin.name }));
                      }}
                    />
                  </div>
                  {plugin.description ? <p>{plugin.description}</p> : null}
                  <div className="plugin-card__meta">
                    <span className="eyebrow">{t('plugins.permissions')}</span>
                    <span className="mono">{plugin.permissions.join(', ')}</span>
                  </div>
                  <div className="plugin-card__commands">
                    {plugin.commands.map((command) => (
                      <div key={command.id} className="plugin-command">
                        <span>{command.label}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="play"
                          onClick={() => run(plugin.id, command.id, command.label)}
                        >
                          {t('plugins.run')}
                        </Button>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="hint">{t('plugins.empty')}</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
