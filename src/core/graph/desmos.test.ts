import { describe, expect, it } from 'vitest';
import { parseDesmosState } from './desmos';

const state = {
  version: 9,
  graph: { viewport: { xmin: -5, ymin: -4, xmax: 5, ymax: 4 } },
  expressions: {
    list: [
      { type: 'expression', id: '1', latex: 'y=x^2', color: '#c74440' },
      { type: 'expression', id: '2', latex: 'y=\\sin\\left(x\\right)', hidden: true },
      { type: 'expression', id: '3', latex: 'y=x^2' },
      {
        type: 'table',
        id: '4',
        columns: [
          { latex: 'x', values: ['1', '2', '3', ''] },
          { latex: 'y', values: ['2', '4', '6', '8'] },
        ],
      },
      { type: 'text', id: '5', text: 'A note' },
      { type: 'folder', id: '6', title: 'Folder' },
      { type: 'expression', id: '7', latex: 'sin(' },
    ],
  },
};

describe('Desmos graph-state import', () => {
  it('imports expressions, tables, viewport, colors, and hidden state', () => {
    const result = parseDesmosState(JSON.stringify(state));
    expect(result.ok).toBe(true);
    expect(result.expressions).toEqual([
      { source: 'y=x^2', hidden: false, color: '#c74440' },
      { source: 'y=sin(x)', hidden: true },
    ]);
    expect(result.data).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 4 },
      { x: 3, y: 6 },
    ]);
    expect(result.viewport).toEqual({ xMin: -5, xMax: 5, yMin: -4, yMax: 4 });
    expect(result.skipped).toHaveLength(4);
    expect(result.skipped.find((skip) => skip.type === 'text')?.reason).toContain('Unsupported');
    expect(result.skipped.find((skip) => skip.reason.includes('Invalid expression'))).toBeDefined();
  });

  it('accepts older graph.expressions nesting and evaluates table LaTeX', () => {
    const result = parseDesmosState(
      JSON.stringify({
        graph: {
          expressions: {
            list: [
              {
                type: 'table',
                columns: [{ values: ['\\pi', '2'] }, { values: ['\\sqrt{4}', '3'] }],
              },
            ],
          },
        },
      }),
    );
    expect(result.ok).toBe(true);
    expect(result.data[0]?.x).toBeCloseTo(Math.PI);
    expect(result.data[0]?.y).toBeCloseTo(2);
    expect(result.data[1]).toEqual({ x: 2, y: 3 });
  });

  it('reports invalid viewport and malformed states', () => {
    const invalidViewport = parseDesmosState(
      JSON.stringify({
        graph: { viewport: { xmin: 5, ymin: 0, xmax: 5, ymax: 1 } },
        expressions: { list: [{ type: 'expression', latex: 'y=x' }] },
      }),
    );
    expect(invalidViewport.ok).toBe(true);
    expect(invalidViewport.viewport).toBeUndefined();
    expect(parseDesmosState('{')).toMatchObject({ ok: false });
    expect(parseDesmosState('{"version":9}')).toMatchObject({ ok: false });
    expect(parseDesmosState('[]')).toMatchObject({ ok: false });
  });

  it('deduplicates expressions and skips one-column tables', () => {
    const result = parseDesmosState(
      JSON.stringify({
        expressions: {
          list: [
            { type: 'expression', latex: 'y=x' },
            { type: 'expression', latex: 'y=x' },
            { type: 'table', columns: [{ values: ['1', '2'] }] },
          ],
        },
      }),
    );
    expect(result.expressions).toHaveLength(1);
    expect(result.data).toHaveLength(0);
    expect(result.skipped.some((skip) => skip.reason.includes('Duplicate'))).toBe(true);
    expect(result.skipped.some((skip) => skip.reason.includes('two columns'))).toBe(true);
  });
});
