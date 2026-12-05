import { describe, expect, it } from 'vitest';
import { createDefaultDocument, createGraphExpression } from './defaults';
import { decodeShare, encodeShare, shareUrl } from './share';

describe('share links', () => {
  it('round-trips a document through a compressed fragment', () => {
    const doc = createDefaultDocument('zh');
    doc.title = 'Polar garden';
    doc.graph.expressions.push(createGraphExpression('r = cos(4 theta)', 2));
    const encoded = encodeShare(doc);
    expect(encoded).not.toContain('#');
    const restored = decodeShare(`#d=${encoded}`);
    expect(restored?.title).toBe('Polar garden');
    expect(restored?.graph.expressions.at(-1)?.source).toBe('r = cos(4 theta)');
    expect(restored?.settings.language).toBe('zh');
  });

  it('rejects corrupt or foreign fragments', () => {
    expect(decodeShare('')).toBeNull();
    expect(decodeShare('#d=not-a-real-payload')).toBeNull();
    expect(decodeShare('#section')).toBeNull();
    expect(decodeShare(`#d=${'A'.repeat(400_000)}`)).toBeNull();
  });

  it('builds an absolute share url', () => {
    const doc = createDefaultDocument();
    const url = shareUrl(doc, 'https://example.com', '/geometrix/');
    expect(url.startsWith('https://example.com/geometrix/#d=')).toBe(true);
  });
});
