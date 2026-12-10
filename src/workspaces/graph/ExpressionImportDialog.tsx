import { useMemo, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/ui';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { createGraphExpression } from '../../core/document/defaults';
import { importExpressions } from '../../core/graph/import';

interface ExpressionImportDialogProps {
  open: boolean;
  onClose: () => void;
}

const STARTER = [
  '# One expression per line',
  'y = \\sin\\left(x\\right)',
  'f(x) = x^2',
  'g: y = \\frac{1}{x}',
].join('\n');

export function ExpressionImportDialog({ open, onClose }: ExpressionImportDialogProps) {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const showToast = useAppStore((state) => state.showToast);
  const [text, setText] = useState(STARTER);

  const preview = useMemo(
    () => importExpressions(text, { angleMode: doc.settings.angleMode }),
    [text, doc.settings.angleMode],
  );

  const run = () => {
    if (!preview.sources.length) return;
    const existing = new Set(doc.graph.expressions.map((expression) => expression.source.trim()));
    const additions = preview.sources
      .filter((source) => !existing.has(source))
      .map((source, index) => createGraphExpression(source, doc.graph.expressions.length + index));
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          expressions: [...current.graph.expressions, ...additions].slice(-100),
        },
      }),
      { history: true },
    );
    onClose();
    showToast(
      t('graph.import.imported', { count: additions.length, skipped: preview.errors.length }),
      'success',
    );
  };

  return (
    <Dialog
      open={open}
      title={t('graph.import.title')}
      subtitle={t('graph.import.subtitle')}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button icon="folder" onClick={run} disabled={!preview.sources.length}>
            {t('graph.import.action')}
          </Button>
        </>
      }
    >
      <div className="expression-import">
        <textarea
          className="textarea expression-import__input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
          aria-label={t('graph.import.input')}
        />
        <p className="hint">{t('graph.import.hint')}</p>
        <div className="expression-import__status">
          <span className="eyebrow">{t('graph.import.valid', { count: preview.sources.length })}</span>
          {preview.errors.length ? (
            <span className="eyebrow">{t('graph.import.invalid', { count: preview.errors.length })}</span>
          ) : null}
        </div>
        {preview.errors.length ? (
          <ul className="expression-import__errors">
            {preview.errors.slice(0, 8).map((error) => (
              <li key={`${error.line}-${error.source}`}>
                <strong>{t('graph.import.line', { line: error.line })}</strong>
                <span className="mono">{error.source}</span>
                <span>{error.message}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Dialog>
  );
}
