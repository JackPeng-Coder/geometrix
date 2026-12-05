import { EXAMPLES } from '../core/document/examples';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { Dialog } from './Dialog';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { withAlpha } from '../render/theme';

const WORKSPACE_ICONS: Record<string, IconName> = {
  graph: 'graph',
  geometry: 'geometry',
  three: 'cube',
  cas: 'sigma',
};

interface ExamplesDialogProps {
  onOpen: (id: string) => void;
}

export function ExamplesDialog({ onOpen }: ExamplesDialogProps) {
  const t = useT();
  const open = useAppStore((state) => state.examplesOpen);
  const setDialog = useAppStore((state) => state.setDialog);

  return (
    <Dialog
      open={open}
      wide
      title={t('examples.title')}
      subtitle={t('app.tagline')}
      onClose={() => setDialog('examples', false)}
    >
      <div className="example-grid">
        {EXAMPLES.map((example) => (
          <button
            key={example.id}
            type="button"
            className="example-card"
            style={{ ['--example-accent' as string]: example.accent }}
            onClick={() => onOpen(example.id)}
          >
            <span
              className="example-card__badge"
              style={{
                background: withAlpha(example.accent, 0.14),
                color: example.accent,
              }}
            >
              <Icon name={WORKSPACE_ICONS[example.workspace] ?? 'sparkle'} size={18} />
            </span>
            <span className="example-card__body">
              <strong>{t(example.titleKey)}</strong>
              <span>{t(example.descriptionKey)}</span>
            </span>
            <span className="example-card__open">{t('examples.apply')} ↗</span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
