import { describe, expect, it } from 'vitest';
import { importExpressions, normalizeImportedExpression } from './import';

describe('Desmos/GeoGebra expression import', () => {
  it('normalizes LaTeX, GeoGebra labels, and unicode operators', () => {
    expect(normalizeImportedExpression('\\sin\\left(x\\right)')).toBe('sin(x)');
    expect(normalizeImportedExpression('\\frac{x^2 - 1}{x - 1}')).toBe('((x^2 - 1)/(x - 1))');
    expect(normalizeImportedExpression('\\sqrt{x + 1}')).toBe('sqrt(x + 1)');
    expect(normalizeImportedExpression('g: y = x^2')).toBe('y = x^2');
    expect(normalizeImportedExpression('a: 2')).toBe('2');
    expect(normalizeImportedExpression('y = 2 \\cdot \\pi')).toBe('y = 2 * pi');
    expect(normalizeImportedExpression('x − 1')).toBe('x - 1');
  });

  it('imports valid lines, de-duplicates, and reports invalid lines', () => {
    const result = importExpressions(
      [
        '# from Desmos',
        'y = \\sin\\left(x\\right)',
        'f(x) = x^2',
        'g: y = x^2',
        'y = \\sin\\left(x\\right)',
        'sin(',
        '',
      ].join('\n'),
    );
    expect(result.sources).toEqual(['y = sin(x)', 'f(x) = x^2', 'y = x^2']);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.line).toBe(6);
    expect(result.errors[0]?.source).toBe('sin(');
  });

  it('drops empty files and overly long expressions', () => {
    expect(importExpressions('\n# comments\n')).toEqual({ sources: [], errors: [] });
    const long = importExpressions(`y = ${'x'.repeat(500)}`);
    expect(long.sources).toHaveLength(0);
    expect(long.errors[0]?.message).toContain('too long');
  });
});
