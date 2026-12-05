import { lazy, Suspense, useCallback, useEffect } from 'react';
import { createDefaultDocument } from './core/document/defaults';
import { findExample } from './core/document/examples';
import { shareUrl } from './core/document/share';
import { downloadCanvasPng, copyText, sanitizeFilename } from './core/export/png';
import { saveCurrentDocument } from './state/persistence';
import { useAppStore } from './state/store';
import { useT } from './i18n';
import { Rail } from './components/Rail';
import { TopBar } from './components/TopBar';
import { StatusBar } from './components/StatusBar';
import { SettingsDialog } from './components/SettingsDialog';
import { HelpDialog } from './components/HelpDialog';
import { CommandPalette } from './components/CommandPalette';
import { DocumentLibrary } from './components/DocumentLibrary';
import { ExamplesDialog } from './components/ExamplesDialog';
import { Toast } from './components/Toast';
import { GraphWorkspace } from './workspaces/graph/GraphWorkspace';
import { GeometryWorkspace } from './workspaces/geometry/GeometryWorkspace';

const ThreeWorkspace = lazy(() =>
  import('./workspaces/three/ThreeWorkspace').then((module) => ({ default: module.ThreeWorkspace })),
);
const CasWorkspace = lazy(() =>
  import('./workspaces/cas/CasWorkspace').then((module) => ({ default: module.CasWorkspace })),
);

export default function App() {
  const t = useT();
  const doc = useAppStore((state) => state.doc);
  const active = useAppStore((state) => state.activeWorkspace);
  const resetDocument = useAppStore((state) => state.resetDocument);
  const setWorkspace = useAppStore((state) => state.setWorkspace);
  const setSaving = useAppStore((state) => state.setSaving);
  const markSaved = useAppStore((state) => state.markSaved);
  const showToast = useAppStore((state) => state.showToast);
  const setDialog = useAppStore((state) => state.setDialog);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);

  useEffect(() => {
    document.documentElement.dataset.theme = doc.settings.theme;
    document.documentElement.lang = doc.settings.language === 'zh' ? 'zh-CN' : 'en';
    document.title = `${doc.title || t('app.untitled')} — Geometrix`;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', doc.settings.theme === 'dark' ? '#121316' : '#f6f1e7');
  }, [doc.settings.theme, doc.settings.language, doc.title, t]);

  useEffect(() => {
    setSaving(true);
    const timer = window.setTimeout(() => {
      if (saveCurrentDocument(doc)) markSaved();
      else setSaving(false);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [doc, markSaved, setSaving]);

  const saveNow = useCallback(() => {
    const current = useAppStore.getState().doc;
    if (saveCurrentDocument(current)) {
      markSaved();
      showToast(t('toast.saved'), 'success');
    } else {
      showToast(t('toast.importFailed'), 'error');
    }
  }, [markSaved, showToast, t]);

  const shareNow = useCallback(async () => {
    const current = useAppStore.getState().doc;
    const url = shareUrl(current);
    const ok = await copyText(url);
    showToast(ok ? t('toast.share') : t('toast.shareFailed'), ok ? 'success' : 'error');
  }, [showToast, t]);

  const exportNow = useCallback(async () => {
    if (useAppStore.getState().activeWorkspace === 'cas') {
      showToast(t('toast.exportFailed'), 'error');
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>('.workspace .canvas-area canvas');
    if (!canvas) {
      showToast(t('toast.exportFailed'), 'error');
      return;
    }
    try {
      await downloadCanvasPng(canvas, sanitizeFilename(useAppStore.getState().doc.title));
      showToast(t('toast.exported'), 'success');
    } catch {
      showToast(t('toast.exportFailed'), 'error');
    }
  }, [showToast, t]);

  const newDocument = useCallback(() => {
    const current = useAppStore.getState().doc;
    resetDocument(createDefaultDocument(current.settings.language));
    setWorkspace('graph');
    showToast(t('toast.newDocument'));
  }, [resetDocument, setWorkspace, showToast, t]);

  const openExample = useCallback(
    (id: string) => {
      const example = findExample(id);
      const current = useAppStore.getState().doc;
      if (!example) return;
      const base = createDefaultDocument(current.settings.language);
      base.settings.theme = current.settings.theme;
      base.settings.angleMode = current.settings.angleMode;
      base.graph.grid = current.graph.grid;
      resetDocument(example.apply(base));
      setWorkspace(example.workspace);
      setDialog('examples', false);
      showToast(t('toast.opened'));
    },
    [resetDocument, setDialog, setWorkspace, showToast, t],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable === true;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'k') {
        event.preventDefault();
        setDialog('palette', true);
        return;
      }
      if (mod && key === 's') {
        event.preventDefault();
        if (event.shiftKey) void shareNow();
        else saveNow();
        return;
      }
      if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (!typing && event.altKey && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        const workspace = { '1': 'graph', '2': 'geometry', '3': 'three', '4': 'cas' } as const;
        setWorkspace(workspace[event.key as '1' | '2' | '3' | '4']);
        return;
      }
      if (!typing && event.key === '?') {
        event.preventDefault();
        setDialog('help', true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [redo, saveNow, setDialog, setWorkspace, shareNow, undo]);

  return (
    <div className="app">
      <a className="skip-link" href="#workspace">
        {t('workspace.graph')}
      </a>
      <Rail />
      <TopBar onSave={saveNow} onShare={() => void shareNow()} onExport={() => void exportNow()} />
      <main className="workspace" id="workspace">
        {active === 'graph' ? <GraphWorkspace key={doc.id} /> : null}
        {active === 'geometry' ? <GeometryWorkspace key={doc.id} /> : null}
        {active === 'three' ? (
          <Suspense fallback={<div className="workspace-loading">{t('common.loading')}</div>}>
            <ThreeWorkspace key={doc.id} />
          </Suspense>
        ) : null}
        {active === 'cas' ? (
          <Suspense fallback={<div className="workspace-loading">{t('common.loading')}</div>}>
            <CasWorkspace key={doc.id} />
          </Suspense>
        ) : null}
      </main>
      <StatusBar />
      <SettingsDialog />
      <HelpDialog />
      <CommandPalette
        onNew={newDocument}
        onSave={saveNow}
        onShare={() => void shareNow()}
        onExport={() => void exportNow()}
        onExample={openExample}
      />
      <DocumentLibrary />
      <ExamplesDialog onOpen={openExample} />
      <Toast />
    </div>
  );
}
