import type { GeometrixDocument } from '../core/document/types';
import { deserializeDocument, serializeDocument } from '../core/document/serialize';

const CURRENT_KEY = 'geometrix.v1.current';
const LIBRARY_KEY = 'geometrix.v1.library';
const MAX_LIBRARY = 12;

export interface LibrarySummary {
  id: string;
  title: string;
  updatedAt: string;
}

interface LibraryEntry extends LibrarySummary {
  json: string;
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function readLibrary(): LibraryEntry[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is LibraryEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as LibraryEntry).id === 'string' &&
        typeof (entry as LibraryEntry).title === 'string' &&
        typeof (entry as LibraryEntry).updatedAt === 'string' &&
        typeof (entry as LibraryEntry).json === 'string',
    );
  } catch {
    return [];
  }
}

function writeLibrary(entries: LibraryEntry[]): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(LIBRARY_KEY, JSON.stringify(entries.slice(0, MAX_LIBRARY)));
    return true;
  } catch {
    return false;
  }
}

export function loadCurrentDocument(): GeometrixDocument | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(CURRENT_KEY);
    return raw ? deserializeDocument(raw) : null;
  } catch {
    return null;
  }
}

export function saveCurrentDocument(doc: GeometrixDocument): boolean {
  const store = storage();
  if (!store) return false;
  try {
    const json = serializeDocument(doc);
    store.setItem(CURRENT_KEY, json);
    const entries = readLibrary().filter((entry) => entry.id !== doc.id);
    entries.unshift({
      id: doc.id,
      title: doc.title,
      updatedAt: new Date().toISOString(),
      json,
    });
    writeLibrary(entries);
    return true;
  } catch {
    return false;
  }
}

export function listLibrary(): LibrarySummary[] {
  return readLibrary().map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
}

export function loadLibraryDocument(id: string): GeometrixDocument | null {
  const entry = readLibrary().find((candidate) => candidate.id === id);
  if (!entry) return null;
  try {
    return deserializeDocument(entry.json);
  } catch {
    return null;
  }
}

export function deleteLibraryDocument(id: string): boolean {
  const entries = readLibrary().filter((entry) => entry.id !== id);
  return writeLibrary(entries);
}

export function clearCurrentDocument(): void {
  const store = storage();
  if (store) store.removeItem(CURRENT_KEY);
}
