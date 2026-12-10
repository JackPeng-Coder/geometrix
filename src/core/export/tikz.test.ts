import { describe, expect, it } from 'vitest';
import { renderGraphTikz } from './tikz';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#ffffff"/>
<line x1="0" y1="150" x2="400" y2="150" stroke="#445566" stroke-width="1.25"/>
<path d="M10 10L20 30M40 50L60 70" fill="none" stroke="#778899" stroke-width="2.2" stroke-dasharray="6 5"/>
<circle cx="200" cy="150" r="4.2" fill="#abcdef" stroke="#000000" stroke-width="1.4"/>
<text x="100" y="120" fill="#101010" font-size="10" text-anchor="middle">sin(π) &amp; 1%</text>
</svg>`;

describe('renderGraphTikz', () => {
  it('emits a standalone TikZ document with scaled bounds', () => {
    const tikz = renderGraphTikz(svg, 'Graph test');
    expect(tikz).toContain('\\documentclass[tikz,border=4pt]{standalone}');
    expect(tikz).toContain('\\begin{tikzpicture}[x=1bp,y=1bp');
    expect(tikz).toContain('\\useasboundingbox (0,0) rectangle (300.00,225.00);');
    expect(tikz).toContain('\\definecolor{gx0}{HTML}{FFFFFF}');
    expect(tikz).toContain('\\fill');
  });

  it('splits path subpaths, keeps dash patterns, and escapes labels', () => {
    const tikz = renderGraphTikz(svg);
    expect(tikz.match(/\\draw\[/g)?.length).toBeGreaterThanOrEqual(3);
    expect(tikz).toContain('dash pattern=on 4.50bp off 3.75bp');
    expect(tikz).toContain('circle (3.15bp)');
    expect(tikz).toContain('{sin($\\pi$) \\& 1\\%}');
    expect(tikz).not.toContain('undefined');
  });
});
