import { describe, expect, it } from 'vitest';
import type { GeometryObject } from '../core/document/types';
import type { GeometryComputed } from '../core/geometry/types';
import { renderTheme } from './theme';
import { renderGeometrySvg } from './geometrySvg';

const style = { color: '#D24A2B', hidden: false, label: true, fill: true, width: 2 };

function object(
  id: string,
  type: GeometryObject['type'],
  extra: Partial<GeometryObject> = {},
): GeometryObject {
  return { id, type, name: id.toUpperCase(), parents: [], attrs: {}, style, ...extra };
}

const objects: GeometryObject[] = [
  object('p', 'point'),
  object('s', 'segment'),
  object('poly', 'polygon'),
  object('c', 'circle'),
  object('label', 'text'),
  object('path', 'locus'),
  object('ellipse', 'ellipse'),
  object('hidden', 'point', { style: { ...style, hidden: true } }),
];

const computed: Record<string, GeometryComputed> = {
  p: { object: objects[0]!, valid: true, point: { x: 1, y: 2 } },
  s: {
    object: objects[1]!,
    valid: true,
    points: [
      { x: -2, y: 0 },
      { x: 2, y: 0 },
    ],
    measurement: { kind: 'length', value: 4, text: '4', anchor: { x: 0, y: 0 } },
  },
  poly: {
    object: objects[2]!,
    valid: true,
    points: [
      { x: -3, y: -2 },
      { x: 0, y: -2 },
      { x: 0, y: 2 },
    ],
    measurement: { kind: 'area', value: 6, text: '6', anchor: { x: -1, y: -0.5 } },
  },
  c: { object: objects[3]!, valid: true, circle: { center: { x: 0, y: 0 }, radius: 2 } },
  label: {
    object: objects[4]!,
    valid: true,
    text: { content: 'Hello & <SVG>', position: { x: 1, y: 1 }, size: 14 },
  },
  path: {
    object: objects[5]!,
    valid: true,
    paths: [
      [
        { x: -3, y: 3 },
        { x: 0, y: 3.5 },
        { x: 3, y: 3 },
      ],
    ],
  },
  ellipse: {
    object: objects[6]!,
    valid: true,
    conic: { kind: 'ellipse', center: { x: 1, y: 1 }, a: 1.5, b: 0.8, angle: 0 },
  },
  hidden: { object: objects[7]!, valid: true, point: { x: 4, y: 4 } },
};

const input = {
  objects,
  computed,
  viewport: { xMin: -5, xMax: 5, yMin: -4, yMax: 4 },
  width: 500,
  height: 400,
  theme: renderTheme('light'),
  showGrid: true,
  title: 'Geometry & shapes',
};

describe('geometry SVG export', () => {
  it('writes a standalone SVG with grid, title, and shapes', () => {
    const svg = renderGeometrySvg(input);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<title>Geometry &amp; shapes</title>');
    expect(svg).toContain('<circle');
    expect(svg).toContain('<line');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('<polyline');
    expect(svg.match(/<polygon/g)).toHaveLength(2);
    expect(svg).toContain('stroke="#D24A2B"');
    expect(svg).toContain('fill="rgba(210, 74, 43, 0.12)"');
    expect(svg).toContain('P');
    expect(svg).toContain('4');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('escapes text and embeds background images', () => {
    const svg = renderGeometrySvg({
      ...input,
      background: {
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        x: 0,
        y: 0,
        width: 4,
        height: 3,
        opacity: 0.5,
      },
    });
    expect(svg).toContain(
      '<image href="data:image/png;base64,iVBORw0KGgo=" x="150" y="125" width="200" height="150" opacity="0.5"',
    );
    expect(svg).toContain('Hello &amp; &lt;SVG&gt;');
  });

  it('omits hidden objects and honors label/style toggles', () => {
    const svg = renderGeometrySvg({
      ...input,
      objects: objects.map((item) =>
        item.id === 'poly' ? { ...item, style: { ...item.style, fill: false, label: false } } : item,
      ),
    });
    expect(svg).not.toContain('HIDDEN');
    expect(svg).not.toContain('<polygon points="100,300 250,300 250,100" fill="rgba(210, 74, 43, 0.12)"');
    expect(svg.match(/fill="rgba\(210, 74, 43, 0\.12\)"/g)).toHaveLength(2);
  });

  it('can omit the grid', () => {
    const withGrid = renderGeometrySvg(input);
    const withoutGrid = renderGeometrySvg({ ...input, showGrid: false });
    expect(withGrid.length).toBeGreaterThan(withoutGrid.length);
    expect(withoutGrid).not.toContain('stroke-width="1.25"');
  });
});
