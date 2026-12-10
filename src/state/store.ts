import { create } from 'zustand';
import type { GeometrixDocument, ThemeMode, WorkspaceId } from '../core/document/types';
import { createDefaultDocument } from '../core/document/defaults';
import type { GeometryTool } from '../core/geometry/tools';
import type { Point } from '../core/graph/types';
import type { PluginManifest } from '../core/plugins';
import {
  applyPluginActions,
  createPluginDocumentView,
  executePluginCommand,
  validatePluginManifest,
} from '../core/plugins';

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastMessage {
  id: number;
  message: string;
  kind: ToastKind;
}

interface UpdateOptions {
  history?: boolean;
}

interface AppState {
  doc: GeometrixDocument;
  activeWorkspace: WorkspaceId;
  selectedExpressionId: string | null;
  selectedObjectId: string | null;
  tool: GeometryTool;
  executionTool: GeometryTool;
  past: GeometrixDocument[];
  future: GeometrixDocument[];
  paletteOpen: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  libraryOpen: boolean;
  examplesOpen: boolean;
  embedOpen: boolean;
  pluginsOpen: boolean;
  panelOpen: boolean;
  toast: ToastMessage | null;
  lastSavedAt: number | null;
  saving: boolean;
  cursor: Point | null;
  plugins: PluginManifest[];
  installPlugin: (manifest: PluginManifest) => void;
  removePlugin: (id: string) => void;
  runPluginCommand: (pluginId: string, commandId: string) => { ok: true } | { ok: false; error: string };
  setDoc: (doc: GeometrixDocument, options?: UpdateOptions) => void;
  updateDoc: (updater: (doc: GeometrixDocument) => GeometrixDocument, options?: UpdateOptions) => void;
  beginTransaction: () => void;
  undo: () => void;
  redo: () => void;
  resetDocument: (doc: GeometrixDocument) => void;
  setWorkspace: (workspace: WorkspaceId) => void;
  selectExpression: (id: string | null) => void;
  selectObject: (id: string | null) => void;
  setTool: (tool: GeometryTool) => void;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: 'en' | 'zh') => void;
  setAngleMode: (mode: 'rad' | 'deg') => void;
  setDialog: (
    dialog: 'palette' | 'settings' | 'help' | 'library' | 'examples' | 'embed' | 'plugins',
    open: boolean,
  ) => void;
  setPanelOpen: (open: boolean) => void;
  showToast: (message: string, kind?: ToastKind) => void;
  dismissToast: () => void;
  markSaved: () => void;
  setSaving: (saving: boolean) => void;
  setCursor: (point: Point | null) => void;
}

let toastCounter = 0;
const PLUGIN_STORAGE_KEY = 'geometrix.plugins.v1';

function now(): string {
  return new Date().toISOString();
}

function readStoredPlugins(): PluginManifest[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PLUGIN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const plugins: PluginManifest[] = [];
    for (const value of parsed.slice(0, 20)) {
      const result = validatePluginManifest(value);
      if (result.ok && !plugins.some((plugin) => plugin.id === result.manifest.id)) {
        plugins.push(result.manifest);
      }
    }
    return plugins;
  } catch {
    return [];
  }
}

function writeStoredPlugins(plugins: PluginManifest[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PLUGIN_STORAGE_KEY, JSON.stringify(plugins));
  } catch {
    // Plugin persistence is best-effort when storage is unavailable or full.
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  doc: createDefaultDocument('en'),
  activeWorkspace: 'graph',
  selectedExpressionId: null,
  selectedObjectId: null,
  tool: 'move',
  executionTool: 'move',
  past: [],
  future: [],
  paletteOpen: false,
  settingsOpen: false,
  helpOpen: false,
  libraryOpen: false,
  examplesOpen: false,
  embedOpen: false,
  pluginsOpen: false,
  panelOpen: false,
  toast: null,
  lastSavedAt: null,
  saving: false,
  cursor: null,
  plugins: readStoredPlugins(),
  setDoc: (doc, options = {}) => {
    const history = options.history ?? true;
    const current = get().doc;
    set({
      doc: { ...doc, updatedAt: now() },
      ...(history ? { past: [...get().past, current].slice(-60), future: [] } : { future: [] }),
    });
  },
  updateDoc: (updater, options = {}) => {
    const current = get().doc;
    const next = updater(current);
    if (next === current) return;
    const history = options.history ?? true;
    set({
      doc: { ...next, updatedAt: now() },
      ...(history ? { past: [...get().past, current].slice(-60), future: [] } : { future: [] }),
    });
  },
  beginTransaction: () => {
    const current = get().doc;
    set({ past: [...get().past, current].slice(-60), future: [] });
  },
  undo: () => {
    const { past, doc, future } = get();
    const previous = past[past.length - 1];
    if (!previous) return;
    set({
      doc: previous,
      past: past.slice(0, -1),
      future: [doc, ...future].slice(0, 60),
      selectedExpressionId: null,
      selectedObjectId: null,
    });
  },
  redo: () => {
    const { past, doc, future } = get();
    const next = future[0];
    if (!next) return;
    set({
      doc: next,
      past: [...past, doc].slice(-60),
      future: future.slice(1),
      selectedExpressionId: null,
      selectedObjectId: null,
    });
  },
  resetDocument: (doc) =>
    set({
      doc,
      past: [],
      future: [],
      selectedExpressionId: null,
      selectedObjectId: null,
      panelOpen: false,
    }),
  setWorkspace: (workspace) =>
    set({
      activeWorkspace: workspace,
      tool: 'move',
      panelOpen: false,
      selectedObjectId: null,
    }),
  selectExpression: (id) => set({ selectedExpressionId: id }),
  selectObject: (id) => set({ selectedObjectId: id }),
  setTool: (tool) => set({ tool }),
  setTheme: (theme) => {
    const doc = get().doc;
    set({
      doc: { ...doc, settings: { ...doc.settings, theme }, updatedAt: now() },
    });
  },
  setLanguage: (language) => {
    const doc = get().doc;
    set({
      doc: { ...doc, settings: { ...doc.settings, language }, updatedAt: now() },
    });
  },
  setAngleMode: (angleMode) => {
    const doc = get().doc;
    set({
      doc: { ...doc, settings: { ...doc.settings, angleMode }, updatedAt: now() },
    });
  },
  installPlugin: (manifest) => {
    const plugins = get()
      .plugins.filter((plugin) => plugin.id !== manifest.id)
      .concat(manifest)
      .slice(-20);
    writeStoredPlugins(plugins);
    set({ plugins });
  },
  removePlugin: (id) => {
    const plugins = get().plugins.filter((plugin) => plugin.id !== id);
    writeStoredPlugins(plugins);
    set({ plugins });
  },
  runPluginCommand: (pluginId, commandId) => {
    const plugin = get().plugins.find((candidate) => candidate.id === pluginId);
    if (!plugin) return { ok: false, error: 'Plugin is not installed.' };
    const view = createPluginDocumentView(get().doc);
    const result = executePluginCommand(plugin, commandId, view);
    if (!result.ok) return result;
    const next = applyPluginActions(get().doc, result.actions);
    get().updateDoc(() => next, { history: true });
    return { ok: true };
  },
  setDialog: (dialog, open) => {
    const mapping = {
      palette: 'paletteOpen',
      settings: 'settingsOpen',
      help: 'helpOpen',
      library: 'libraryOpen',
      examples: 'examplesOpen',
      embed: 'embedOpen',
      plugins: 'pluginsOpen',
    } as const;
    set({ [mapping[dialog]]: open } as Partial<AppState>);
  },
  setPanelOpen: (open) => set({ panelOpen: open }),
  showToast: (message, kind = 'info') => {
    toastCounter += 1;
    set({ toast: { id: toastCounter, message, kind } });
  },
  dismissToast: () => set({ toast: null }),
  markSaved: () => set({ lastSavedAt: Date.now(), saving: false }),
  setSaving: (saving) => set({ saving }),
  setCursor: (cursor) => set({ cursor }),
}));
