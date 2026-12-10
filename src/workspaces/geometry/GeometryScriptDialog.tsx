import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Button } from '../../components/ui';
import { useAppStore } from '../../state/store';
import { useT } from '../../i18n';
import { createGraphExpression } from '../../core/document/defaults';
import { GEOMETRY_SCRIPT_SYNTAX, runGeometryScript } from '../../core/geometry/script';
import type { GeometryScriptResult } from '../../core/geometry/script';

interface GeometryScriptDialogProps {
  open: boolean;
  onClose: () => void;
}

const STARTER = [
  '# Geometry command script',
  'point A -2 0',
  'point B 2 0',
  'segment s A B',
  'circle c A B',
  'midpoint M A B',
  'polygon P A B M',
  'text T -1 -2 "Hello geometry"',
].join('\n');

export function GeometryScriptDialog({ open, onClose }: GeometryScriptDialogProps) {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const updateDoc = useAppStore((state) => state.updateDoc);
  const showToast = useAppStore((state) => state.showToast);
  const [script, setScript] = useState(STARTER);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    const result: GeometryScriptResult = runGeometryScript(script, doc.geometry.objects);
    if (!result.ok) {
      setError(
        t('geometry.script.errorLine', {
          line: result.error?.line ?? 1,
          message: result.error?.message ?? '',
        }),
      );
      return;
    }
    updateDoc(
      (current) => {
        const expressions = result.graphSources.length
          ? [
              ...current.graph.expressions,
              ...result.graphSources.map((source, index) =>
                createGraphExpression(source, current.graph.expressions.length + index),
              ),
            ]
          : current.graph.expressions;
        return {
          ...current,
          ...(result.title ? { title: result.title } : {}),
          graph: { ...current.graph, expressions },
          geometry: { ...current.geometry, objects: result.objects },
        };
      },
      { history: true },
    );
    setError(null);
    onClose();
    showToast(t('geometry.script.ran', { count: result.changes }));
  };

  return (
    <Dialog
      open={open}
      title={t('geometry.script.title')}
      subtitle={t('geometry.script.subtitle')}
      onClose={onClose}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button icon="play" onClick={run}>
            {t('geometry.script.run')}
          </Button>
        </>
      }
    >
      <div className="geometry-script">
        <textarea
          className="textarea geometry-script__input"
          value={script}
          onChange={(event) => {
            setScript(event.target.value);
            setError(null);
          }}
          spellCheck={false}
          aria-label={t('geometry.script.input')}
        />
        {error ? (
          <p className="geometry-script__error" role="alert">
            {error}
          </p>
        ) : null}
        <details className="geometry-script__help">
          <summary>{t('geometry.script.syntax')}</summary>
          <pre>{GEOMETRY_SCRIPT_SYNTAX.join('\n')}</pre>
        </details>
        <p className="hint">{t('geometry.script.note')}</p>
      </div>
    </Dialog>
  );
}
