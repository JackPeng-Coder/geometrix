import { describe, expect, it } from 'vitest';
import { evaluateCompiled } from '../../core/graph/sample';
import { compileImplicitSurface, compileSurface, parseCurve3D, parseParametricSurface } from './threeUtils';

describe('3D expression compilation', () => {
  it('exposes a time parameter to explicit surfaces', () => {
    const compiled = compileSurface('sin(x + time)')!;
    expect(evaluateCompiled(compiled, { x: 0, y: 0, time: Math.PI / 2 })).toBeCloseTo(1);
  });

  it('exposes time to space curves without shadowing t', () => {
    const curve = parseCurve3D('(cos(t), sin(t), time + t)')!;
    expect(evaluateCompiled(curve.x, { t: 0, time: 2 })).toBeCloseTo(1);
    expect(evaluateCompiled(curve.z, { t: 3, time: 2 })).toBeCloseTo(5);
  });

  it('exposes time to parametric and implicit surfaces', () => {
    const parametric = parseParametricSurface('(u, v, time + u)')!;
    expect(evaluateCompiled(parametric.z, { u: 2, v: 0, time: 1 })).toBeCloseTo(3);
    const implicit = compileImplicitSurface('x^2 + y^2 + z^2 - time')!;
    expect(evaluateCompiled(implicit, { x: 1, y: 0, z: 0, time: 4 })).toBeCloseTo(-3);
  });
});
