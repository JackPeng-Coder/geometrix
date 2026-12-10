import { describe, expect, it } from 'vitest';
import { createGraphExpression } from '../core/document/defaults';
import { detectExpression } from '../core/graph/detect';
import { renderGraphSvg } from './graphSvg';
import { renderTheme } from './theme';

const viewport = { xMin: -4, xMax: 4, yMin: -3, yMax: 3 };

function scene(sources: string[]) {
  const expressions = sources.map((source, index) => createGraphExpression(source, index));
  return {
    expressions,
    detected: Object.fromEntries(
      expressions.map((expression) => [expression.id, detectExpression(expression.source)]),
    ),
  };
}

describe('graph SVG export', () => {
  it('serializes the background, grid, axes, and explicit curves', () => {
    const input = scene(['y = x^2']);
    const svg = renderGraphSvg({
      ...input,
      viewport,
      width: 400,
      height: 300,
      theme: renderTheme('light'),
      params: {},
      angleMode: 'rad',
      grid: 'cartesian',
      data: [],
      fit: null,
      showResiduals: false,
      title: 'Parabola & grid',
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('width="400"');
    expect(svg).toContain('Parabola &amp; grid');
    expect(svg).toContain('<path');
    expect(svg).toContain('<line');
    expect(svg).toContain('<text');
    expect(svg).toContain('#D24A2B');
  });

  it('includes point markers, inequality cells, and data points', () => {
    const input = scene(['(1, 2)', 'y < x^2']);
    const svg = renderGraphSvg({
      ...input,
      viewport: { xMin: -3, xMax: 3, yMin: -2, yMax: 2 },
      width: 240,
      height: 160,
      theme: renderTheme('dark'),
      params: {},
      angleMode: 'rad',
      grid: 'none',
      data: [{ x: 0, y: -1 }],
      fit: null,
      showResiduals: false,
    });
    expect(svg).toContain('<circle');
    expect(svg).toContain('fill-opacity="0.13"');
    expect(svg).toContain('<rect');
    expect(svg).not.toContain('<line'); // grid is off and the inequality contour may use path only
  });

  it('omits hidden expressions', () => {
    const input = scene(['y = x', 'y = -x']);
    input.expressions[1] = { ...input.expressions[1]!, hidden: true };
    const svg = renderGraphSvg({
      ...input,
      viewport,
      width: 200,
      height: 150,
      theme: renderTheme('light'),
      params: {},
      angleMode: 'rad',
      grid: 'none',
      data: [],
      fit: null,
      showResiduals: false,
    });
    expect(svg.match(/<path/g)?.length ?? 0).toBe(1);
  });
});
