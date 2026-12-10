import { describe, expect, it } from 'vitest';
import { detectExpression } from './detect';

describe('expression detection', () => {
  it('detects explicit functions with and without y =', () => {
    expect(detectExpression('y = sin(x)')).toMatchObject({ kind: 'explicit' });
    expect(detectExpression('sin(x)')).toMatchObject({ kind: 'explicit' });
  });

  it('detects user-defined function definitions and calls', () => {
    expect(detectExpression('f(x) = x^2 - 1')).toMatchObject({
      kind: 'function',
      functionDef: { name: 'f', parameters: ['x'], body: 'x^2 - 1' },
    });
    const functions = {
      f: { name: 'f', parameters: ['x'], body: 'x^2 - 1' },
    };
    const call = detectExpression('y = f(x)', { functions });
    expect(call).toMatchObject({ kind: 'explicit', params: [] });
    expect(call.compiled?.evaluate([2])).toBe(3);
  });

  it('closes user-defined functions over slider parameters', () => {
    const definition = detectExpression('f(x) = a x');
    expect(definition).toMatchObject({ kind: 'function', params: ['a'] });
    const functions = {
      f: definition.functionDef!,
    };
    const call = detectExpression('y = f(x)', { functions });
    expect(call.kind).toBe('explicit');
    expect(call.compiled?.variables).toEqual(['x', 'a']);
    expect(call.compiled?.evaluate([2, 3])).toBe(6);
  });

  it('rejects free plot variables and reserved function names', () => {
    expect(detectExpression('f(t) = x')).toMatchObject({ kind: 'invalid' });
    expect(detectExpression('sin(x) = x')).toMatchObject({ kind: 'invalid' });
    expect(detectExpression('x(t) = t')).toMatchObject({ kind: 'invalid' });
  });

  it('keeps polar r(theta) definitions out of the function namespace', () => {
    expect(detectExpression('r(theta) = 1 + cos(theta)')).toMatchObject({ kind: 'polar' });
  });

  it('detects vertical lines', () => {
    expect(detectExpression('x = 3')).toMatchObject({ kind: 'vertical' });
    expect(detectExpression('x = a + 1')).toMatchObject({ kind: 'vertical', params: ['a'] });
  });

  it('detects implicit equations and inequalities', () => {
    expect(detectExpression('x^2 + y^2 = 9')).toMatchObject({ kind: 'implicit' });
    expect(detectExpression('y < x^2')).toMatchObject({
      kind: 'inequality',
      comparison: '<',
    });
    expect(detectExpression('x^2 + y^2 <= 4')).toMatchObject({
      kind: 'inequality',
      comparison: '<=',
    });
    expect(detectExpression('x = sin(y)')).toMatchObject({ kind: 'implicit' });
  });

  it('detects polar, parametric, point, slider, and value expressions', () => {
    expect(detectExpression('r = 2 + cos(theta)')).toMatchObject({ kind: 'polar' });
    const parametric = detectExpression('(cos(t), sin(t))');
    expect(parametric).toMatchObject({ kind: 'parametric' });
    expect(parametric.parametric?.tMin).toBe(0);
    expect(parametric.parametric?.tMax).toBeCloseTo(Math.PI * 2);
    expect(detectExpression('(1, 2)')).toMatchObject({ kind: 'point' });
    expect(detectExpression('a = 2')).toMatchObject({
      kind: 'slider',
      slider: { name: 'a', value: 2 },
    });
    expect(detectExpression('2 + 2')).toMatchObject({ kind: 'value', value: 4 });
  });

  it('extracts domain restrictions', () => {
    const detected = detectExpression('sin(x) {x > 0}');
    expect(detected.kind).toBe('explicit');
    expect(detected.domainSource).toBe('x > 0');
    expect(detected.domain).toBeDefined();
  });

  it('extracts a t range from a parametric domain', () => {
    const detected = detectExpression('(cos(t), sin(t)) {0 < t < pi}');
    expect(detected.kind).toBe('parametric');
    expect(detected.parametric?.tMax).toBeCloseTo(Math.PI);
  });

  it('detects numeric lists and resolves parameters', () => {
    expect(detectExpression('[1, 2, 3]')).toMatchObject({ kind: 'list', list: [1, 2, 3] });
    expect(detectExpression('[a, a + 1]')).toMatchObject({ kind: 'list', list: [1, 2] });
    expect(detectExpression('[1, x]').kind).not.toBe('list');
    expect(detectExpression('[1, 2] + 1').kind).not.toBe('list');
  });

  it('collects free parameters but not plot variables', () => {
    expect(detectExpression('y = a sin(b x)')).toMatchObject({ params: ['a', 'b'] });
    expect(detectExpression('x^2 + y^2 = r^2')).toMatchObject({ params: ['r'] });
  });

  it('reports syntax errors with positions', () => {
    const invalid = detectExpression('sin(');
    expect(invalid.kind).toBe('invalid');
    expect(invalid.error?.position).toBe(3);
  });

  it('treats blank input as empty', () => {
    expect(detectExpression('   ').kind).toBe('empty');
  });
});
