import { lazy, Suspense } from 'react';

const KatexHtml = lazy(() => import('./KatexHtml'));

interface StaticLatexProps {
  latex: string;
  className?: string;
}

/** Renders a LaTeX string that already has the desired notation. */
export default function StaticLatex({ latex, className }: StaticLatexProps) {
  return (
    <span className={className}>
      <Suspense fallback={<span className="formula-fallback mono">{latex}</span>}>
        <KatexHtml latex={latex} />
      </Suspense>
    </span>
  );
}
