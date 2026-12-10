import { describe, expect, it } from 'vitest';
import { mathToLatex } from './mathLatex';

describe('expression LaTeX rendering', () => {
  it('renders explicit functions and equations', () => {
    const latex = mathToLatex('y = sin(x)');
    expect(latex).toContain('\\sin');
    expect(latex).toContain('y =');
    expect(latex).not.toContain('sin(');
  });

  it('renders powers, fractions, and tuples', () => {
    expect(mathToLatex('x^2 + y^2 = 9')).toContain('x^{2}');
    expect(mathToLatex('sin(x) / x')).toContain('\\frac');
    expect(mathToLatex('(cos(t), sin(t))')).toContain('\\left(');
    const circle = mathToLatex('(x - 0.358)^2 + (y + 0.694)^2 = 3.941^2');
    expect(circle).toContain('\\left(x - 0.358\\right)^{2}');
    expect(circle).not.toContain('((x');
  });

  it('renders sqrt, constants, and domain restrictions', () => {
    const latex = mathToLatex('sqrt(x) {x >= 0}');
    expect(latex).toContain('\\sqrt{x}');
    expect(latex).toContain('\\ge');
    expect(mathToLatex('r = 2 + cos(theta)')).toContain('\\theta');
    expect(mathToLatex('x^2 + y^2 = 9')).toContain('9');
  });

  it('renders user-defined function calls instead of multiplication', () => {
    expect(mathToLatex('f(x) = x^2 + 1', { f: 1 })).toContain('f\\left(x\\right)');
    expect(mathToLatex('f(x) = x^2 + 1', { f: 1 })).not.toContain('\\cdot x');
    expect(mathToLatex('y = f(x)', { f: 1 })).toContain('f\\left(x\\right)');
    expect(mathToLatex('y = f(x, 2)', { f: 2 })).toContain('f\\left(x,\\; 2\\right)');
    expect(mathToLatex('y = f(x)')).toContain('\\cdot');
  });

  it('returns null for partial input', () => {
    expect(mathToLatex('sin(')).toBeNull();
    expect(mathToLatex('')).toBeNull();
  });
});
