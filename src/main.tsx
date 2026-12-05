import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/jetbrains-mono';
import 'katex/dist/katex.min.css';
import './styles/index.css';

import { createRoot } from 'react-dom/client';
import App from './App';
import { createDefaultDocument } from './core/document/defaults';
import { decodeShare } from './core/document/share';
import { loadCurrentDocument } from './state/persistence';
import { useAppStore } from './state/store';
import { preferredLanguage, translate } from './i18n';

function initialDocument() {
  if (window.location.hash.startsWith('#d=')) {
    const shared = decodeShare(window.location.hash);
    if (shared) return { doc: shared, shareError: false };
    return {
      doc: loadCurrentDocument() ?? createDefaultDocument(preferredLanguage()),
      shareError: true,
    };
  }
  return {
    doc: loadCurrentDocument() ?? createDefaultDocument(preferredLanguage()),
    shareError: false,
  };
}

const { doc, shareError } = initialDocument();
useAppStore.getState().resetDocument(doc);

if (shareError) {
  useAppStore
    .getState()
    .showToast(translate(doc.settings.language, 'toast.importFailed'), 'error');
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found.');

createRoot(root).render(<App />);
