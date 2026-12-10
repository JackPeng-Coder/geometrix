import { describe, expect, it } from 'vitest';
import { embedSnippet } from './embed';

describe('embedSnippet', () => {
  it('builds an escaped responsive iframe with defaults', () => {
    expect(embedSnippet('https://example.com/#d=abc', 'Sin & cos')).toBe(
      '<iframe src="https://example.com/#d=abc" title="Sin &amp; cos" width="960" height="640" loading="lazy" allowfullscreen style="border:1px solid #d9d4c8;border-radius:12px"></iframe>',
    );
  });

  it('escapes quotes and clamps dimensions', () => {
    const snippet = embedSnippet('https://x.test/?a="b"&c=<d>', '"quoted"', {
      width: 100,
      height: 9999,
    });
    expect(snippet).toContain('src="https://x.test/?a=&quot;b&quot;&amp;c=&lt;d&gt;"');
    expect(snippet).toContain('title="&quot;quoted&quot;"');
    expect(snippet).toContain('width="240"');
    expect(snippet).toContain('height="1600"');
  });

  it('falls back to a default title', () => {
    expect(embedSnippet('https://x.test', '   ')).toContain('title="Geometrix"');
  });
});
