function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmbedOptions {
  width?: number;
  height?: number;
}

/** Builds a self-contained iframe snippet for the current share URL. */
export function embedSnippet(url: string, title: string, options: EmbedOptions = {}): string {
  const width = Math.round(Math.min(2400, Math.max(240, options.width ?? 960)));
  const height = Math.round(Math.min(1600, Math.max(180, options.height ?? 640)));
  const safeTitle = escapeHtml(title.trim() || 'Geometrix');
  return [
    `<iframe src="${escapeHtml(url)}" title="${safeTitle}"`,
    ` width="${width}" height="${height}" loading="lazy" allowfullscreen`,
    ' style="border:1px solid #d9d4c8;border-radius:12px"></iframe>',
  ].join('');
}
