import { describe, expect, it } from 'vitest';
import { dataToCsv, toCsv } from './csv';

describe('CSV export', () => {
  it('writes x/y headers and one row per data point', () => {
    expect(
      dataToCsv([
        { id: 'a', x: 1, y: -2.5 },
        { id: 'b', x: 0.25, y: 3 },
      ]),
    ).toBe('x,y\n1,-2.5\n0.25,3');
  });

  it('escapes commas, quotes, and newlines', () => {
    expect(
      toCsv([
        ['a,b', 'say "hi"'],
        ['line\nbreak', 'plain'],
      ]),
    ).toBe('"a,b","say ""hi"""\n"line\nbreak",plain');
    expect(toCsv([['a\rb']])).toBe('"a\rb"');
  });

  it('leaves non-finite values blank', () => {
    expect(dataToCsv([{ id: 'x', x: Number.NaN, y: Infinity }])).toBe('x,y\n,');
  });
});
