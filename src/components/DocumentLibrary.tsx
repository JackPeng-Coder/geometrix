import { useEffect, useRef, useState } from 'react';
import { deserializeDocument, serializeDocument } from '../core/document/serialize';
import { createDefaultDocument } from '../core/document/defaults';
import { downloadText, sanitizeFilename } from '../core/export/png';
import {
  deleteLibraryDocument,
  listLibrary,
  loadLibraryDocument,
  saveCurrentDocument,
} from '../state/persistence';
import type { LibrarySummary } from '../state/persistence';
import { useAppStore } from '../state/store';
import { useT } from '../i18n';
import { Dialog } from './Dialog';
import { Button, IconButton } from './ui';
import { Icon } from './Icons';

export function DocumentLibrary() {
  const t = useT();
  const open = useAppStore((state) => state.libraryOpen);
  const setDialog = useAppStore((state) => state.setDialog);
  const doc = useAppStore((state) => state.doc);
  const resetDocument = useAppStore((state) => state.resetDocument);
  const markSaved = useAppStore((state) => state.markSaved);
  const showToast = useAppStore((state) => state.showToast);
  const [entries, setEntries] = useState<LibrarySummary[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = () => setEntries(listLibrary());

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setEntries(listLibrary()), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  const close = () => setDialog('library', false);

  const newDocument = () => {
    resetDocument(createDefaultDocument(doc.settings.language));
    close();
    showToast(t('toast.newDocument'));
  };

  const openEntry = (id: string) => {
    const loaded = loadLibraryDocument(id);
    if (!loaded) {
      showToast(t('toast.importFailed'), 'error');
      return;
    }
    resetDocument(loaded);
    close();
    showToast(t('toast.opened'));
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = deserializeDocument(text);
      resetDocument(imported);
      close();
      showToast(t('toast.imported'));
    } catch {
      showToast(t('toast.importFailed'), 'error');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const exportFile = () => {
    downloadText(
      serializeDocument(doc, true),
      `${sanitizeFilename(doc.title)}.geometrix.json`,
    );
    showToast(t('toast.fileExported'));
  };

  const save = () => {
    if (saveCurrentDocument(doc)) {
      markSaved();
      refresh();
      showToast(t('toast.saved'));
    } else {
      showToast(t('toast.importFailed'), 'error');
    }
  };

  const remove = (id: string) => {
    if (!window.confirm(t('library.confirmDelete'))) return;
    deleteLibraryDocument(id);
    refresh();
  };

  const formatDate = (value: string) => {
    try {
      return new Intl.DateTimeFormat(doc.settings.language === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(value));
    } catch {
      return value;
    }
  };

  return (
    <Dialog
      open={open}
      wide
      title={t('library.title')}
      subtitle={t('library.autoSave')}
      onClose={close}
      footer={
        <>
          <Button variant="ghost" icon="file" onClick={newDocument}>
            {t('library.new')}
          </Button>
          <Button variant="ghost" icon="folder" onClick={() => inputRef.current?.click()}>
            {t('library.import')}
          </Button>
          <Button variant="ghost" icon="download" onClick={exportFile}>
            {t('library.export')}
          </Button>
          <span className="spacer" />
          <Button variant="primary" icon="save" onClick={save}>
            {t('top.save')}
          </Button>
        </>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".json,.geometrix.json,application/json"
        className="sr-only"
        onChange={(event) => void importFile(event.target.files?.[0])}
      />
      {entries.length === 0 ? (
        <div className="empty-state">
          <h3>{t('library.empty')}</h3>
          <p>{t('library.autoSave')}</p>
          <Button variant="primary" icon="plus" onClick={newDocument}>
            {t('library.new')}
          </Button>
        </div>
      ) : (
        <div className="library-list">
          {entries.map((entry) => (
            <div key={entry.id} className={`library-item ${entry.id === doc.id ? 'is-current' : ''}`}>
              <button type="button" className="library-item__main" onClick={() => openEntry(entry.id)}>
                <span className="library-item__icon">
                  <Icon name="file" size={18} />
                </span>
                <span className="library-item__text">
                  <strong>{entry.title}</strong>
                  <span>
                    {t('library.updated', { date: formatDate(entry.updatedAt) })}
                    {entry.id === doc.id ? ` · ${t('library.current')}` : ''}
                  </span>
                </span>
              </button>
              <div className="library-item__actions">
                <Button size="sm" variant="ghost" onClick={() => openEntry(entry.id)}>
                  {t('library.open')}
                </Button>
                <IconButton
                  icon="trash"
                  label={t('library.delete')}
                  size={14}
                  onClick={() => remove(entry.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
