import { describe, expect, it } from 'vitest';
import { parseList, runListCommand } from './index';

describe('list core', () => {
  it('parses flat numeric lists', () => {
    expect(parseList('[1, 2, 3]')).toEqual([1, 2, 3]);
    expect(parseList('[1, -2.5, 3e2]')).toEqual([1, -2.5, 300]);
    expect(parseList('[1, x]')).toBeNull();
    expect(parseList('[1, 2')).toBeNull();
  });

  it('summarizes lists', () => {
    expect(runListCommand('sum([1, 2, 3, 4])')?.output).toBe('10');
    expect(runListCommand('mean([1, 2, 3, 4])')?.output).toBe('2.5');
    expect(runListCommand('median([3, 1, 2])')?.output).toBe('2');
    expect(runListCommand('min([3, 1, 2])')?.output).toBe('1');
    expect(runListCommand('max([3, 1, 2])')?.output).toBe('3');
    expect(runListCommand('length([3, 1, 2])')?.output).toBe('3');
    expect(runListCommand('sort([3, 1, 2])')?.output).toBe('[1, 2, 3]');
  });

  it('applies scalar and elementwise arithmetic', () => {
    expect(runListCommand('[1, 2, 3] * 2')?.output).toBe('[2, 4, 6]');
    expect(runListCommand('2 * [1, 2, 3]')?.output).toBe('[2, 4, 6]');
    expect(runListCommand('[1, 2, 3] + 1')?.output).toBe('[2, 3, 4]');
    expect(runListCommand('[1, 2, 3] + [4, 5, 6]')?.output).toBe('[5, 7, 9]');
    expect(runListCommand('[1, 2, 3] - [4, 5, 6]')?.output).toBe('[-3, -3, -3]');
    expect(runListCommand('[1, 2] + [1]')).toBeNull();
    expect(runListCommand('[1, 2] / 0')).toBeNull();
  });

  it('ignores ordinary expressions', () => {
    expect(runListCommand('x^2 + 1')).toBeNull();
    expect(runListCommand('sum(x)')).toBeNull();
    expect(runListCommand('2 + 3')).toBeNull();
  });
});
