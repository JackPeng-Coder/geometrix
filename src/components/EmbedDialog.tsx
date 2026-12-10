import { useMemo, useState } from 'react';
import { Dialog } from './Dialog';
import { Button } from './ui';
import { copyText } from '../core/export/png';
import { embedSnippet } from '../core/document/embed';
import { shareUrl } from '../core/document/share';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';

export function EmbedDialog() {
  const t = useT();
  const open = useAppStore((state) => state.embedOpen);
  const setDialog = useAppStore((state) => state.setDialog);
  const doc = useAppStore((state) => state.doc);
  const showToast = useAppStore((state) => state.showToast);
  const [copied, setCopied] = useState(false);

  const snippet = useMemo(() => embedSnippet(shareUrl(doc), doc.title), [doc]);

  const close = () => setDialog('embed', false);

  return (
    <Dialog
      open={open}
      title={t('embed.title')}
      subtitle={t('embed.subtitle')}
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {t('common.close')}
          </Button>
          <Button
            icon={copied ? 'check' : 'copy'}
            onClick={() => {
              void copyText(snippet).then((ok) => {
                setCopied(ok);
                showToast(ok ? t('embed.copied') : t('toast.shareFailed'), ok ? 'success' : 'error');
              });
            }}
          >
            {copied ? t('common.copied') : t('embed.copy')}
          </Button>
        </>
      }
    >
      <div className="embed-dialog">
        <p className="hint">{t('embed.hint')}</p>
        <textarea
          className="textarea embed-dialog__code"
          readOnly
          value={snippet}
          aria-label={t('embed.code')}
          onFocus={(event) => event.target.select()}
        />
        <p className="hint">{t('embed.note')}</p>
      </div>
    </Dialog>
  );
}
