import LZString from 'lz-string';
import type { GeometrixDocument } from './types';
import { deserializeDocument, serializeDocument } from './serialize';

const MAX_SHARE_LENGTH = 240_000;

export function encodeShare(doc: GeometrixDocument): string {
  return LZString.compressToEncodedURIComponent(serializeDocument(doc));
}

export function decodeShare(value: string): GeometrixDocument | null {
  if (!value || value.length > MAX_SHARE_LENGTH) return null;
  const cleaned = value.replace(/^#/, '').replace(/^d=/, '').trim();
  if (!cleaned) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(cleaned);
    if (!json) return null;
    return deserializeDocument(json);
  } catch {
    return null;
  }
}

export function shareUrl(
  doc: GeometrixDocument,
  origin?: string,
  pathname?: string,
): string {
  const baseOrigin = origin ?? (typeof window !== 'undefined' ? window.location.origin : 'https://geometrix.local');
  const basePath = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  return `${baseOrigin}${basePath}#d=${encodeShare(doc)}`;
}
