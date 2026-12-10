import { describe, expect, it } from 'vitest';
import {
  add,
  conjugate,
  divide,
  formatComplex,
  magnitude,
  multiply,
  parseComplex,
  runComplexCommand,
  subtract,
} from './index';

describe('complex core', () => {
  it('parses the standard forms', () => {
    expect(parseComplex('3 + 4i')).toEqual({ re: 3, im: 4 });
    expect(parseComplex('4i')).toEqual({ re: 0, im: 4 });
    expect(parseComplex('i')).toEqual({ re: 0, im: 1 });
    expect(parseComplex('-i')).toEqual({ re: 0, im: -1 });
    expect(parseComplex('(2 - 3i)(1 + i)')).toEqual({ re: 5, im: -1 });
    expect(parseComplex('1 + x')).toBeNull();
  });

  it('adds, subtracts, multiplies, and divides', () => {
    expect(add({ re: 1, im: 2 }, { re: 3, im: -4 })).toEqual({ re: 4, im: -2 });
    expect(subtract({ re: 1, im: 2 }, { re: 3, im: -4 })).toEqual({ re: -2, im: 6 });
    expect(multiply({ re: 3, im: 4 }, { re: 1, im: -2 })).toEqual({ re: 11, im: -2 });
    expect(divide({ re: 1, im: 0 }, { re: 0, im: 2 })).toEqual({ re: 0, im: -0.5 });
    expect(divide({ re: 1, im: 0 }, { re: 0, im: 0 })).toBeNull();
  });

  it('formats values and conjugates', () => {
    expect(formatComplex({ re: 3, im: 4 })).toBe('3 + 4i');
    expect(formatComplex({ re: 3, im: -1 })).toBe('3 - i');
    expect(formatComplex({ re: 0, im: -4 })).toBe('-4i');
    expect(formatComplex({ re: 2, im: 0 })).toBe('2');
    expect(conjugate({ re: 3, im: 4 })).toEqual({ re: 3, im: -4 });
    expect(magnitude({ re: 3, im: 4 })).toBe(5);
  });
});

describe('runComplexCommand', () => {
  it('evaluates arithmetic and functions', () => {
    expect(runComplexCommand('(3 + 4i) * (1 - 2i)')?.output).toBe('11 - 2i');
    expect(runComplexCommand('abs(3 + 4i)')?.output).toBe('5');
    expect(runComplexCommand('conj(3 + 4i)')?.output).toBe('3 - 4i');
    expect(runComplexCommand('re(3 + 4i)')?.output).toBe('3');
    expect(runComplexCommand('im(3 + 4i)')?.output).toBe('4');
    expect(runComplexCommand('arg(1 + i)')?.output).toBe('45°');
    expect(runComplexCommand('polar(1 + i)')?.output).toBe('1.41421356(cos 45° + i sin 45°)');
  });

  it('ignores ordinary real expressions', () => {
    expect(runComplexCommand('x^2 + 1')).toBeNull();
    expect(runComplexCommand('abs(x)')).toBeNull();
    expect(runComplexCommand('2 + 3')).toBeNull();
  });
});
