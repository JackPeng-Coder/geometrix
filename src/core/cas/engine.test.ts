import { describe, expect, it } from 'vitest';
import { runCasOperation } from './engine';

describe('CAS adapter', () => {
  it('differentiates with LaTeX output', () => {
    const result = runCasOperation('derivative', 'x^3', { variable: 'x' });
    expect(result.ok).toBe(true);
    expect(result.output.replace(/\s/g, '')).toBe('3*x^2');
    expect(result.latex).toContain('x^{2}');
  });

  it('integrates and simplifies', () => {
    const integral = runCasOperation('integral', 'sin(x)', { variable: 'x' });
    expect(integral.ok).toBe(true);
    expect(integral.output.replace(/\s/g, '')).toBe('-cos(x)');

    const simplified = runCasOperation('simplify', '(x^2 - 1)/(x - 1)', { variable: 'x' });
    expect(simplified.ok).toBe(true);
    expect(['x+1', '1+x']).toContain(simplified.output.replace(/\s/g, ''));
  });

  it('factors and expands', () => {
    const factored = runCasOperation('factor', 'x^2 - 1', { variable: 'x' });
    expect(factored.ok).toBe(true);
    expect(factored.output).toContain('x');
    const expanded = runCasOperation('expand', '(x + 1)^2', { variable: 'x' });
    expect(expanded.ok).toBe(true);
    expect(expanded.output).toContain('x^2');
    expect(expanded.output).toContain('2*x');
    expect(expanded.output).toContain('1');
  });

  it('solves equations', () => {
    const result = runCasOperation('solve', 'x^2 - 4 = 0', { variable: 'x' });
    expect(result.ok).toBe(true);
    expect(result.output).toContain('2');
    expect(result.output).toContain('-2');
  });

  it('formats approximate transcendental roots as decimals', () => {
    const result = runCasOperation('solve', 'sin(x) + x = 4', { variable: 'x' });
    expect(result.ok).toBe(true);
    expect(result.output).toContain('4.9676');
    expect(result.output).not.toContain('49676080205894818029');
    expect(result.latex).toContain('4.9676');
    expect(result.latex).not.toContain('49676080205894818029');
  });

  it('computes limits and Taylor series', () => {
    const limit = runCasOperation('limit', 'sin(x)/x', { variable: 'x', point: '0' });
    expect(limit.ok).toBe(true);
    expect(limit.output.replace(/\s/g, '')).toBe('1');

    const series = runCasOperation('series', 'sin(x)', {
      variable: 'x',
      point: '0',
      order: 5,
    });
    expect(series.ok).toBe(true);
    expect(series.output).toContain('x^5');
    expect(series.output).toContain('x^3');
  });

  it('evaluates numeric expressions', () => {
    const result = runCasOperation('evaluate', 'sqrt(2)', {});
    expect(result.ok).toBe(true);
    expect(Number(result.output)).toBeCloseTo(Math.SQRT2, 5);
  });

  it('returns a friendly error for invalid input', () => {
    const result = runCasOperation('derivative', 'sin(', { variable: 'x' });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
