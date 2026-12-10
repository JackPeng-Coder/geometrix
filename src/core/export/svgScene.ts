export interface SvgRect {
  kind: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  fillOpacity?: number;
}

export interface SvgLine {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  dash?: string;
}

export interface SvgPath {
  kind: 'path';
  points: Array<{ command: 'M' | 'L'; x: number; y: number }>;
  stroke?: string;
  strokeWidth: number;
  fill?: string;
  dash?: string;
}

export interface SvgCircle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  fill?: string;
  stroke?: string;
  strokeWidth: number;
}

export interface SvgText {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  fill: string;
  fontSize: number;
  anchor: 'start' | 'middle' | 'end';
}

export type SvgElement = SvgRect | SvgLine | SvgPath | SvgCircle | SvgText;

export interface SvgScene {
  width: number;
  height: number;
  elements: SvgElement[];
}

function attributes(source: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const match of source.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) {
    result[match[1]!] = match[2]!;
  }
  return result;
}

function number(value: string | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function parsePath(d: string): Array<{ command: 'M' | 'L'; x: number; y: number }> {
  const points: Array<{ command: 'M' | 'L'; x: number; y: number }> = [];
  for (const block of d.matchAll(/([ML])([^ML]*)/g)) {
    const values = (block[2] ?? '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
    for (let index = 0; index + 1 < values.length; index += 2) {
      points.push({
        command: block[1] === 'M' && index === 0 ? 'M' : 'L',
        x: values[index]!,
        y: values[index + 1]!,
      });
    }
  }
  return points;
}

/** Parses the self-generated graph SVG into a portable drawing scene. */
export function parseSvgScene(svg: string): SvgScene {
  const root = /<svg[^>]*width="([^"]+)"[^>]*height="([^"]+)"/.exec(svg);
  const width = number(root?.[1], 1);
  const height = number(root?.[2], 1);
  const elements: SvgElement[] = [];

  for (const match of svg.matchAll(/<(rect|line|path|circle)\b([^>]*)\/>/g)) {
    const tag = match[1]!;
    const attrs = attributes(match[2] ?? '');
    if (tag === 'rect') {
      elements.push({
        kind: 'rect',
        x: number(attrs.x),
        y: number(attrs.y),
        width: number(attrs.width),
        height: number(attrs.height),
        ...(attrs.fill ? { fill: attrs.fill } : {}),
        ...(attrs.stroke ? { stroke: attrs.stroke } : {}),
        ...(attrs['fill-opacity'] ? { fillOpacity: number(attrs['fill-opacity'], 1) } : {}),
      });
    } else if (tag === 'line') {
      elements.push({
        kind: 'line',
        x1: number(attrs.x1),
        y1: number(attrs.y1),
        x2: number(attrs.x2),
        y2: number(attrs.y2),
        stroke: attrs.stroke ?? '#000000',
        strokeWidth: number(attrs['stroke-width'], 1),
        ...(attrs['stroke-dasharray'] ? { dash: attrs['stroke-dasharray'] } : {}),
      });
    } else if (tag === 'path') {
      const points = parsePath(attrs.d ?? '');
      if (!points.length) continue;
      elements.push({
        kind: 'path',
        points,
        ...(attrs.stroke ? { stroke: attrs.stroke } : {}),
        ...(attrs.fill && attrs.fill !== 'none' ? { fill: attrs.fill } : {}),
        strokeWidth: number(attrs['stroke-width'], 1),
        ...(attrs['stroke-dasharray'] ? { dash: attrs['stroke-dasharray'] } : {}),
      });
    } else {
      elements.push({
        kind: 'circle',
        cx: number(attrs.cx),
        cy: number(attrs.cy),
        r: number(attrs.r, 1),
        ...(attrs.fill && attrs.fill !== 'none' ? { fill: attrs.fill } : {}),
        ...(attrs.stroke ? { stroke: attrs.stroke } : {}),
        strokeWidth: number(attrs['stroke-width'], 1),
      });
    }
  }

  for (const match of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const attrs = attributes(match[1] ?? '');
    const anchor = attrs['text-anchor'];
    elements.push({
      kind: 'text',
      x: number(attrs.x),
      y: number(attrs.y),
      text: unescapeXml(match[2] ?? ''),
      fill: attrs.fill ?? '#000000',
      fontSize: number(attrs['font-size'], 10),
      anchor: anchor === 'start' || anchor === 'end' ? anchor : 'middle',
    });
  }

  return { width, height, elements };
}
