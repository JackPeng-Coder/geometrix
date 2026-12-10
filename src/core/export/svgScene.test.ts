import { describe, expect, it } from 'vitest';
import { parseSvgScene } from './svgScene';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" role="img">
<title>Sample</title>
<rect width="400" height="300" fill="#ffffff"/>
<rect x="10" y="20" width="30" height="40" fill="#112233" fill-opacity="0.25"/>
<line x1="0" y1="150" x2="400" y2="150" stroke="#445566" stroke-width="1.25"/>
<path d="M10 10L20 30M40 50L60 70 80 90" fill="none" stroke="#778899" stroke-width="2.2" stroke-dasharray="6 5"/>
<circle cx="200" cy="150" r="4.2" fill="#abcdef" stroke="#000000" stroke-width="1.4"/>
<text x="100" y="120" fill="#101010" font-size="10" text-anchor="end">x &amp; y</text>
</svg>`;

describe('parseSvgScene', () => {
  it('reads dimensions and all generated element kinds', () => {
    const scene = parseSvgScene(svg);
    expect(scene.width).toBe(400);
    expect(scene.height).toBe(300);
    expect(scene.elements.map((element) => element.kind)).toEqual([
      'rect',
      'rect',
      'line',
      'path',
      'circle',
      'text',
    ]);
  });

  it('preserves geometry, style, and decoded text', () => {
    const scene = parseSvgScene(svg);
    expect(scene.elements[1]).toMatchObject({
      kind: 'rect',
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      fill: '#112233',
      fillOpacity: 0.25,
    });
    expect(scene.elements[3]).toMatchObject({
      kind: 'path',
      points: [
        { command: 'M', x: 10, y: 10 },
        { command: 'L', x: 20, y: 30 },
        { command: 'M', x: 40, y: 50 },
        { command: 'L', x: 60, y: 70 },
        { command: 'L', x: 80, y: 90 },
      ],
      dash: '6 5',
    });
    expect(scene.elements[5]).toMatchObject({ kind: 'text', text: 'x & y', anchor: 'end' });
  });
});
