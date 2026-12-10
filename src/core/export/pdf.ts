import { parseSvgScene } from './svgScene';
import type { SvgElement, SvgScene } from './svgScene';

interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

const SCALE = 0.75;

function parseColor(value: string | undefined): Rgb {
  if (!value) return { r: 0, g: 0, b: 0, a: 1 };
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const raw = hex[1]!;
    return {
      r: Number.parseInt(raw.slice(0, 2), 16),
      g: Number.parseInt(raw.slice(2, 4), 16),
      b: Number.parseInt(raw.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgba = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(value);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    };
  }
  return { r: 0, g: 0, b: 0, a: 1 };
}

function blend(color: Rgb, background: Rgb, opacity = 1): Rgb {
  const alpha = Math.min(1, Math.max(0, color.a * opacity));
  return {
    r: color.r * alpha + background.r * (1 - alpha),
    g: color.g * alpha + background.g * (1 - alpha),
    b: color.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

function rgbOperator(color: Rgb): string {
  return `${(color.r / 255).toFixed(3)} ${(color.g / 255).toFixed(3)} ${(color.b / 255).toFixed(3)}`;
}

function pdfText(value: string): string {
  return Array.from(value)
    .map((char) => (char.charCodeAt(0) >= 32 && char.charCodeAt(0) < 127 ? char : '?'))
    .join('')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function backgroundOf(scene: SvgScene): Rgb {
  const background = scene.elements.find(
    (element): element is Extract<SvgElement, { kind: 'rect' }> =>
      element.kind === 'rect' &&
      element.x === 0 &&
      element.y === 0 &&
      element.width === scene.width &&
      element.height === scene.height &&
      Boolean(element.fill),
  );
  return parseColor(background?.fill);
}

function dashOperator(dash: string | undefined): string {
  if (!dash) return '[] 0 d';
  const values = dash
    .trim()
    .split(/\s+/)
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => (value * SCALE).toFixed(2));
  return values.length ? `[${values.join(' ')}] 0 d` : '[] 0 d';
}

function circlePath(cx: number, cy: number, radius: number): string {
  const k = radius * 0.5522847498;
  return [
    `${cx + radius} ${cy} m`,
    `${cx + radius} ${cy + k} ${cx + k} ${cy + radius} ${cx} ${cy + radius} c`,
    `${cx - k} ${cy + radius} ${cx - radius} ${cy + k} ${cx - radius} ${cy} c`,
    `${cx - radius} ${cy - k} ${cx - k} ${cy - radius} ${cx} ${cy - radius} c`,
    `${cx + k} ${cy - radius} ${cx + radius} ${cy - k} ${cx + radius} ${cy} c`,
  ].join('\n');
}

/** Converts the current graph SVG into a standalone vector PDF. */
export function renderGraphPdf(svg: string, title = 'Geometrix graph'): string {
  const scene = parseSvgScene(svg);
  const pageWidth = scene.width * SCALE;
  const pageHeight = scene.height * SCALE;
  const background = backgroundOf(scene);
  const content: string[] = ['q'];

  const x = (value: number): number => value * SCALE;
  const y = (value: number): number => pageHeight - value * SCALE;

  for (const element of scene.elements) {
    if (element.kind === 'rect') {
      const fill = element.fill ? blend(parseColor(element.fill), background, element.fillOpacity) : null;
      const stroke = element.stroke ? parseColor(element.stroke) : null;
      const left = x(element.x);
      const bottom = y(element.y + element.height);
      const width = x(element.width);
      const height = x(element.height);
      content.push('q');
      if (fill) content.push(`${rgbOperator(fill)} rg`);
      if (stroke) content.push(`${rgbOperator(stroke)} RG`);
      content.push(`${left.toFixed(2)} ${bottom.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re`);
      content.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
      content.push('Q');
    } else if (element.kind === 'line') {
      const stroke = parseColor(element.stroke);
      content.push('q');
      content.push(`${rgbOperator(stroke)} RG`);
      content.push(`${(element.strokeWidth * SCALE).toFixed(2)} w`);
      content.push(dashOperator(element.dash));
      content.push(
        `${x(element.x1).toFixed(2)} ${y(element.y1).toFixed(2)} m ${x(element.x2).toFixed(2)} ${y(element.y2).toFixed(2)} l S`,
      );
      content.push('Q');
    } else if (element.kind === 'path') {
      const stroke = parseColor(element.stroke);
      content.push('q');
      content.push(`${rgbOperator(stroke)} RG`);
      content.push(`${(element.strokeWidth * SCALE).toFixed(2)} w`);
      content.push(dashOperator(element.dash));
      for (const point of element.points) {
        content.push(
          `${x(point.x).toFixed(2)} ${y(point.y).toFixed(2)} ${point.command === 'M' ? 'm' : 'l'}`,
        );
      }
      content.push('S');
      content.push('Q');
    } else if (element.kind === 'circle') {
      const fill = element.fill ? blend(parseColor(element.fill), background) : null;
      const stroke = element.stroke ? parseColor(element.stroke) : null;
      content.push('q');
      if (fill) content.push(`${rgbOperator(fill)} rg`);
      if (stroke) content.push(`${rgbOperator(stroke)} RG`);
      content.push(`${(element.strokeWidth * SCALE).toFixed(2)} w`);
      content.push(circlePath(x(element.cx), y(element.cy), x(element.r)));
      content.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
      content.push('Q');
    } else {
      const fill = parseColor(element.fill);
      const size = element.fontSize * SCALE;
      const estimated = element.text.length * size * 0.5;
      const left =
        x(element.x) -
        (element.anchor === 'middle' ? estimated / 2 : element.anchor === 'end' ? estimated : 0);
      content.push('q');
      content.push(`${rgbOperator(fill)} rg`);
      content.push('BT');
      content.push(`/F1 ${size.toFixed(2)} Tf`);
      content.push(`${left.toFixed(2)} ${(y(element.y) - size * 0.32).toFixed(2)} Td`);
      content.push(`(${pdfText(element.text)}) Tj`);
      content.push('ET');
      content.push('Q');
    }
  }

  content.push('Q');
  const stream = content.join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Title (${pdfText(title)}) /Producer (Geometrix) >>`,
  ];

  let output = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(output.length);
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = output.length;
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    output += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return output;
}
