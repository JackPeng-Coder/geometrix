import { useEffect, useMemo, useRef, useState } from 'react';
import { EXAMPLES } from '../core/document/examples';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import type { TranslationKey } from '../i18n';
import { Icon } from './Icons';
import type { IconName } from './Icons';

interface Command {
  id: string;
  label: string;
  group: string;
  icon: IconName;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteProps {
  onNew: () => void;
  onSave: () => void;
  onShare: () => void;
  onExport: () => void;
  onExportSvg: () => void;
  onExportPdf: () => void;
  onExportTikz: () => void;
  onPrint: () => void;
  onEmbed: () => void;
  onExample: (id: string) => void;
}

export function CommandPalette({
  onNew,
  onSave,
  onShare,
  onExport,
  onExportSvg,
  onExportPdf,
  onExportTikz,
  onPrint,
  onEmbed,
  onExample,
}: CommandPaletteProps) {
  const t = useT();
  const open = useAppStore((state) => state.paletteOpen);
  const setDialog = useAppStore((state) => state.setDialog);
  const setWorkspace = useAppStore((state) => state.setWorkspace);
  const setTheme = useAppStore((state) => state.setTheme);
  const theme = useAppStore((state) => state.doc.settings.theme);
  const plugins = useAppStore((state) => state.plugins);
  const runPluginCommand = useAppStore((state) => state.runPluginCommand);
  const showToast = useAppStore((state) => state.showToast);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  const close = () => {
    setQuery('');
    setSelected(0);
    setDialog('palette', false);
  };

  const commands = useMemo<Command[]>(() => {
    const workspaces: Command[] = [
      {
        id: 'graph',
        label: t('palette.command.graph'),
        group: t('palette.workspaces'),
        icon: 'graph',
        action: () => setWorkspace('graph'),
      },
      {
        id: 'geometry',
        label: t('palette.command.geometry'),
        group: t('palette.workspaces'),
        icon: 'geometry',
        action: () => setWorkspace('geometry'),
      },
      {
        id: 'three',
        label: t('palette.command.three'),
        group: t('palette.workspaces'),
        icon: 'cube',
        action: () => setWorkspace('three'),
      },
      {
        id: 'cas',
        label: t('palette.command.cas'),
        group: t('palette.workspaces'),
        icon: 'sigma',
        action: () => setWorkspace('cas'),
      },
    ];
    const actions: Command[] = [
      {
        id: 'new',
        label: t('palette.command.new'),
        group: t('palette.actions'),
        icon: 'file',
        action: onNew,
      },
      {
        id: 'save',
        label: t('palette.command.save'),
        group: t('palette.actions'),
        icon: 'save',
        action: onSave,
      },
      {
        id: 'share',
        label: t('palette.command.share'),
        group: t('palette.actions'),
        icon: 'share',
        action: onShare,
      },
      {
        id: 'export',
        label: t('palette.command.export'),
        group: t('palette.actions'),
        icon: 'download',
        action: onExport,
      },
      {
        id: 'export-svg',
        label: t('palette.command.exportSvg'),
        group: t('palette.actions'),
        icon: 'file',
        action: onExportSvg,
      },
      {
        id: 'export-pdf',
        label: t('palette.command.exportPdf'),
        group: t('palette.actions'),
        icon: 'pdf',
        action: onExportPdf,
      },
      {
        id: 'export-tikz',
        label: t('palette.command.exportTikz'),
        group: t('palette.actions'),
        icon: 'code',
        action: onExportTikz,
      },
      {
        id: 'print',
        label: t('palette.command.print'),
        group: t('palette.actions'),
        icon: 'printer',
        action: onPrint,
      },
      {
        id: 'embed',
        label: t('palette.command.embed'),
        group: t('palette.actions'),
        icon: 'external',
        action: onEmbed,
      },
      {
        id: 'plugins',
        label: t('palette.command.plugins'),
        group: t('palette.actions'),
        icon: 'layers',
        action: () => setDialog('plugins', true),
      },
      {
        id: 'settings',
        label: t('palette.command.settings'),
        group: t('palette.actions'),
        icon: 'settings',
        action: () => setDialog('settings', true),
      },
      {
        id: 'help',
        label: t('palette.command.help'),
        group: t('palette.actions'),
        icon: 'help',
        action: () => setDialog('help', true),
      },
      {
        id: 'theme',
        label: t('palette.command.theme'),
        group: t('palette.actions'),
        icon: theme === 'dark' ? 'sun' : 'moon',
        action: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      },
    ];
    const pluginCommands: Command[] = plugins.flatMap((plugin) =>
      plugin.commands.map((command) => ({
        id: `plugin:${plugin.id}:${command.id}`,
        label: command.label,
        group: t('palette.plugins'),
        icon: 'layers',
        keywords: `${plugin.name} plugin`,
        action: () => {
          const result = runPluginCommand(plugin.id, command.id);
          showToast(
            result.ok ? t('plugins.ran', { name: command.label }) : result.error,
            result.ok ? 'success' : 'error',
          );
        },
      })),
    );
    const examples: Command[] = EXAMPLES.map((example) => ({
      id: `example-${example.id}`,
      label: t(example.titleKey as TranslationKey),
      group: t('palette.examples'),
      icon: 'sparkle',
      keywords: t(example.descriptionKey as TranslationKey),
      action: () => onExample(example.id),
    }));
    return [...workspaces, ...actions, ...pluginCommands, ...examples];
  }, [
    onExample,
    onExport,
    onEmbed,
    onExportPdf,
    onExportSvg,
    onExportTikz,
    onNew,
    onPrint,
    onSave,
    onShare,
    plugins,
    runPluginCommand,
    setDialog,
    setTheme,
    setWorkspace,
    showToast,
    t,
    theme,
  ]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.keywords ?? ''}`.toLowerCase().includes(normalized),
    );
  }, [commands, query]);

  if (!open) return null;

  const activeIndex = Math.min(selected, Math.max(0, filtered.length - 1));

  const run = (command: Command | undefined) => {
    if (!command) return;
    close();
    command.action();
  };

  const groups = [...new Set(filtered.map((command) => command.group))];

  return (
    <div
      className="palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label={t('palette.title')}>
        <div className="palette__search">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.placeholder')}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                close();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                setSelected((value) => Math.min(filtered.length - 1, value + 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setSelected((value) => Math.max(0, value - 1));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                run(filtered[activeIndex]);
              }
            }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="palette__results">
          {filtered.length === 0 ? (
            <p className="palette__empty">{t('palette.noResults')}</p>
          ) : (
            groups.map((group) => (
              <div className="palette__group" key={group}>
                <span className="palette__group-label">{group}</span>
                {filtered
                  .filter((command) => command.group === group)
                  .map((command) => {
                    const index = filtered.indexOf(command);
                    return (
                      <button
                        type="button"
                        key={command.id}
                        className={`palette__item ${index === activeIndex ? 'is-selected' : ''}`}
                        onMouseEnter={() => setSelected(index)}
                        onClick={() => run(command)}
                      >
                        <Icon name={command.icon} size={16} />
                        <span>{command.label}</span>
                        {command.keywords ? (
                          <span className="palette__keywords">{command.keywords}</span>
                        ) : null}
                      </button>
                    );
                  })}
              </div>
            ))
          )}
        </div>
        <div className="palette__footer">
          <span>
            <span className="kbd">↑</span> <span className="kbd">↓</span> navigate
          </span>
          <span>
            <span className="kbd">↵</span> open
          </span>
        </div>
      </div>
    </div>
  );
}
