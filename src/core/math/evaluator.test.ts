import { describe, expect, it } from 'vitest';
import { collectVariables, compile, evaluate, evaluateWithSlots } from './index';

describe('expression evaluator', () => {
  it('evaluates with standard precedence', () => {
    expect(evaluate('2 + 3 * 4')).toBe(14);
    expect(evaluate('2^3^2')).toBe(512);
    expect(evaluate('-2^2')).toBe(-4);
    expect(evaluate('2^-2')).toBe(0.25);
  });

  it('evaluates implicit multiplication and constants', () => {
    expect(evaluate('2x', { x: 3 })).toBe(6);
    expect(evaluate('3(x + 1)', { x: 2 })).toBe(9);
    expect(evaluate('2pi')).toBeCloseTo(Math.PI * 2);
  });

  it('evaluates comparisons as 1 or 0', () => {
    expect(evaluate('0 < 1 < 2')).toBe(1);
    expect(evaluate('0 < x < 2', { x: 3 })).toBe(0);
    expect(evaluate('y >= x^2', { x: 2, y: 4 })).toBe(1);
  });

  it('handles division by zero and invalid domains without throwing', () => {
    expect(Number.isFinite(evaluate('1/0'))).toBe(false);
    expect(Number.isNaN(evaluate('sqrt(-1)'))).toBe(true);
    expect(Number.isFinite(evaluate('ln(0)'))).toBe(false);
  });

  it('converts trig for degree mode', () => {
    expect(evaluate('sin(90)', {}, { angleMode: 'deg' })).toBeCloseTo(1);
    expect(evaluate('asin(1)', {}, { angleMode: 'deg' })).toBeCloseTo(90);
    expect(evaluate('sin(pi/2)', {}, { angleMode: 'rad' })).toBeCloseTo(1);
  });

  it('supports factorial, percent, log bases, and clamping', () => {
    expect(evaluate('5!')).toBe(120);
    expect(evaluate('50%')).toBe(0.5);
    expect(evaluate('log(2, 8)')).toBeCloseTo(3);
    expect(evaluate('clamp(12, 0, 10)')).toBe(10);
  });

  it('collects free variables except known constants', () => {
    const result = compile('a x + sin(theta) + pi', ['x', 'theta', 'a']);
    expect(result.variables).toEqual(['x', 'theta', 'a']);
    expect(collectVariables('a x + b + pi')).toEqual(['a', 'x', 'b']);
  });

  it('evaluates user-defined functions, calls, and outer parameters', () => {
    const functions = {
      f: { name: 'f', parameters: ['x'], body: 'x^2 - 1' },
      g: { name: 'g', parameters: ['x'], body: 'f(x) + a' },
      scale: { name: 'scale', parameters: ['x', 'k'], body: 'k x' },
    };
    expect(evaluate('f(3)', {}, { functions })).toBe(8);
    expect(evaluate('g(2)', { a: 5 }, { functions })).toBe(8);
    expect(evaluate('scale(3, 4)', {}, { functions })).toBe(12);
    const compiled = compile('f(x)', ['x', 'a'], { functions });
    expect(compiled.variables).toEqual(['x', 'a']);
    expect(evaluateWithSlots(compiled, { x: 2, a: 7 })).toBe(3);
  });

  it('supports recursive user-defined functions', () => {
    const functions = {
      fact: { name: 'fact', parameters: ['n'], body: 'if(n <= 1, 1, n fact(n - 1))' },
    };
    expect(evaluate('fact(5)', {}, { functions })).toBe(120);
    expect(evaluate('fact(7)', {}, { functions })).toBe(5040);
  });

  it('adds function free variables to compiled slots', () => {
    const functions = {
      f: { name: 'f', parameters: ['x'], body: 'a x' },
    };
    const compiled = compile('f(2)', ['a'], { functions });
    expect(compiled.variables).toEqual(['a']);
    expect(compiled.evaluate([3])).toBe(6);
    expect(compile('f(2)', [], { functions }).variables).toEqual(['a']);
  });
});
