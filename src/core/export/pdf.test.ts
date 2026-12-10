import { describe, expect, it } from 'vitest';
import { renderGraphPdf } from './pdf';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
<rect width="400" height="300" fill="#ffffff"/>
<line x1="0" y1="150" x2="400" y2="150" stroke="#445566" stroke-width="1.25"/>
<path d="M10 10L20 30M40 50L60 70" fill="none" stroke="#778899" stroke-width="2.2" stroke-dasharray="6 5"/>
<circle cx="200" cy="150" r="4.2" fill="#abcdef" stroke="#000000" stroke-width="1.4"/>
<text x="100" y="120" fill="#101010" font-size="10" text-anchor="middle">sin(π) &amp; 1</text>
</svg>`;

describe('renderGraphPdf', () => {
  it('writes a complete PDF with a valid cross-reference table', () => {
    const pdf = renderGraphPdf(svg, 'Graph (test)');
    expect(pdf.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdf.endsWith('%%EOF\n')).toBe(true);
    expect(pdf).toContain('/BaseFont /Helvetica');
    expect(pdf).toContain('/MediaBox [0 0 300.00 225.00]');

    const startxref = Number(/startxref\n(\d+)\n/.exec(pdf)?.[1]);
    expect(pdf.slice(startxref, startxref + 4)).toBe('xref');
    const table = /xref\n0 (\d+)\n0000000000 65535 f \n((?:\d{10} 00000 n \n)+)/.exec(pdf);
    expect(table).not.toBeNull();
    const count = Number(table?.[1]);
    const offsets = (table?.[2] ?? '').trim().split('\n');
    expect(offsets).toHaveLength(count - 1);
    offsets.forEach((row, index) => {
      const offset = Number(row.slice(0, 10));
      expect(pdf.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
    });
    expect(Number.isFinite(startxref)).toBe(true);
  });

  it('draws paths, circles, dashes, and sanitized text', () => {
    const pdf = renderGraphPdf(svg);
    expect(pdf).toContain('1.65 w');
    expect(pdf).toContain('[4.50 3.75] 0 d');
    expect(pdf).toContain('m');
    expect(pdf).toContain('c');
    expect(pdf).toContain('(sin\\(?\\) & 1) Tj');
  });
});
