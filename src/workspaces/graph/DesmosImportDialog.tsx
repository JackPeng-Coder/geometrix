import { useMemo, useRef, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/ui';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { createGraphExpression, createId } from '../../core/document/defaults';
import { parseDesmosState } from '../../core/graph/desmos';

interface DesmosImportDialogProps {
  open: boolean;
  onClose: () => void;
}

const STARTER = JSON.stringify(
  {
    version: 9,
    graph: { viewport: { xmin: -6, ymin: -4, xmax: 6, ymax: 4 } },
    expressions: {
      list: [
        { type: 'expression', id: '1', latex: 'y=x^2', color: '#c74440' },
        {
          type: 'table',
          id: '2',
          columns: [
            { latex: 'x', values: ['1', '2', '3'] },
            { latex: 'y', values: ['2', '4', '6'] },
          ],
        },
      ],
    },
  },
  null,
  2,
);

export function DesmosImportDialog({ open, onClose }: DesmosImportDialogProps) {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const showToast = useAppStore((state) => state.showToast);
  const [text, setText] = useState(STARTER);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => parseDesmosState(text), [text]);
  const hasContent =
    preview.ok && (preview.expressions.length > 0 || preview.data.length > 0 || preview.viewport);

  const apply = () => {
    if (!preview.ok || !hasContent) return;
    const existing = new Set(
      doc.graph.expressions.map((expression) => expression.source.replace(/\s+/g, '')),
    );
    const additions = preview.expressions
      .filter((expression) => !existing.has(expression.source.replace(/\s+/g, '')))
      .map((expression, index) =>
        createGraphExpression(expression.source, doc.graph.expressions.length + index, {
          ...(expression.color ? { color: expression.color } : {}),
          hidden: expression.hidden,
        }),
      );
    const points = preview.data.map((point) => ({
      id: createId('data'),
      x: point.x,
      y: point.y,
    }));
    const addedExpressions = additions.length;
    const addedPoints = points.length;
    updateDoc(
      (current) => ({
        ...current,
        graph: {
          ...current.graph,
          expressions: [...current.graph.expressions, ...additions].slice(-100),
          data: [...current.graph.data, ...points].slice(-2000),
          ...(preview.viewport ? { viewport: { ...preview.viewport } } : {}),
        },
      }),
      { history: true },
    );
    onClose();
    showToast(
      t('graph.desmos.imported', {
        expressions: addedExpressions,
        points: addedPoints,
        skipped: preview.skipped.length,
      }),
      'success',
    );
  };

  return (
    <Dialog
      open={open}
      title={t('graph.desmos.title')}
      subtitle={t('graph.desmos.subtitle')}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button icon="download" onClick={apply} disabled={!hasContent}>
            {t('graph.desmos.action')}
          </Button>
        </>
      }
    >
      <div className="expression-import">
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label={t('graph.desmos.file')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void file.text().then(setText);
            event.target.value = '';
          }}
        />
        <div className="desmos-import__toolbar">
          <Button size="sm" variant="ghost" icon="folder" onClick={() => fileRef.current?.click()}>
            {t('graph.desmos.file')}
          </Button>
          <Button size="sm" variant="ghost" icon="sparkle" onClick={() => setText(STARTER)}>
            {t('graph.desmos.sample')}
          </Button>
        </div>
        <textarea
          className="textarea expression-import__input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
          aria-label={t('graph.desmos.input')}
        />
        {!preview.ok ? (
          <p className="plugin-manager__error" role="alert">
            {preview.error}
          </p>
        ) : (
          <>
            <div className="expression-import__status">
              <span className="eyebrow">
                {t('graph.desmos.expressions', { count: preview.expressions.length })}
              </span>
              <span className="eyebrow">{t('graph.desmos.points', { count: preview.data.length })}</span>
              <span className="eyebrow">{t('graph.desmos.skipped', { count: preview.skipped.length })}</span>
            </div>
            {preview.viewport ? (
              <p className="hint">
                {t('graph.desmos.viewport', {
                  xMin: preview.viewport.xMin,
                  xMax: preview.viewport.xMax,
                  yMin: preview.viewport.yMin,
                  yMax: preview.viewport.yMax,
                })}
              </p>
            ) : null}
            {preview.skipped.length ? (
              <ul className="expression-import__errors">
                {preview.skipped.slice(0, 12).map((skip) => (
                  <li key={`${skip.index}-${skip.type}`}>
                    <strong>{skip.type}</strong>
                    <span>{skip.reason}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
        <p className="hint">{t('graph.desmos.hint')}</p>
      </div>
    </Dialog>
  );
}
