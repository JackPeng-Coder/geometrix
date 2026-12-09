import { useMemo } from 'react';
import katex from 'katex';

interface KatexHtmlProps {
  latex: string;
  block?: boolean;
}

/** Lazily loaded by expression rows so KaTeX stays out of the initial bundle. */
export default function KatexHtml({ latex, block = false }: KatexHtmlProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        throwOnError: false,
        displayMode: block,
        output: 'html',
      });
    } catch {
      return '';
    }
  }, [latex, block]);

  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
