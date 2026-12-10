import { describe, expect, it } from 'vitest';
import { parse } from './index';

function ok(source: string) {
  const result = parse(source);
  if (!result.ok) throw new Error(`Expected parse to succeed: ${result.error.message}`);
  return result.ast;
}

describe('expression parser', () => {
  it('respects arithmetic precedence', () => {
    expect(ok('2 + 3 * 4')).toMatchObject({ type: 'binary', op: '+' });
    expect(ok('2^3^2')).toMatchObject({ type: 'binary', op: '^' });
  });

  it('parses unary minus below exponentiation', () => {
    const ast = ok('-2^2');
    expect(ast).toMatchObject({ type: 'unary', op: '-', operand: { type: 'binary', op: '^' } });
  });

  it('parses implicit multiplication', () => {
    expect(ok('2x')).toMatchObject({ type: 'binary', op: '*' });
    expect(ok('3(x + 1)')).toMatchObject({ type: 'binary', op: '*' });
    expect(ok('2pi')).toMatchObject({ type: 'binary', op: '*' });
    expect(ok('x sin(x)')).toMatchObject({ type: 'binary', op: '*' });
  });

  it('parses function calls and constants', () => {
    const ast = ok('sin(pi / 2)');
    expect(ast).toMatchObject({ type: 'call', name: 'sin' });
  });

  it('parses chained comparisons for domains', () => {
    expect(ok('0 < x < 2')).toMatchObject({ type: 'chain', operators: ['<', '<'] });
    expect(ok('y >= x^2')).toMatchObject({ type: 'chain', operators: ['>='] });
  });

  it('reports the position of a syntax error', () => {
    const result = parse('2 + * 3');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.position).toBe(4);
      expect(result.error.message).toMatch(/expected/i);
    }
  });

  it('reports unknown functions instead of treating them as variables', () => {
    const result = parse('nope(2)');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toMatch(/unknown function/i);
  });

  it('parses user-defined function calls with declared arity', () => {
    const result = parse('f(2, x + 1)', { functions: { f: 2 } });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ast).toMatchObject({ type: 'call', name: 'f' });
    const wrong = parse('f(2)', { functions: { f: 2 } });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.error.message).toMatch(/expects 2 arguments/i);
  });

  it('reports unbalanced parentheses at the opening position', () => {
    const result = parse('sin(2');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.position).toBe(3);
  });

  it('rejects empty input', () => {
    expect(parse('   ').ok).toBe(false);
  });
});
