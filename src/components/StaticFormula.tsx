import { lazy, Suspense, useMemo } from 'react';
import { mathToLatex } from '../render/mathLatex';

const KatexHtml = lazy(() => import('./KatexHtml'));

interface StaticFormulaProps {
  source: string;
  className?: string;
  functions?: Record<string, number>;
}

/** Renders a formula source with the same parser/KaTeX pipeline as the editors. */
export default function StaticFormula({ source, className, functions }: StaticFormulaProps) {
  const latex = useMemo(() => mathToLatex(source, functions), [source, functions]);
  if (!latex) {
    return <span className={className ?? 'formula-fallback mono'}>{source}</span>;
  }
  return (
    <span className={className}>
      <Suspense fallback={<span className="formula-fallback mono">{source}</span>}>
        <KatexHtml latex={latex} />
      </Suspense>
    </span>
  );
}
