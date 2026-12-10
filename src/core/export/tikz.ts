import { parseSvgScene } from './svgScene';
import type { SvgScene } from './svgScene';

interface TikzColor {
  hex: string;
  alpha: number;
}

const SCALE = 0.75;

function parseColor(value: string | undefined): TikzColor {
  if (!value) return { hex: '000000', alpha: 1 };
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return { hex: hex[1]!.toUpperCase(), alpha: 1 };
  const rgba = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(value);
  if (rgba) {
    const channel = (raw: string | undefined) =>
      Math.round(Math.min(255, Math.max(0, Number(raw) || 0)))
        .toString(16)
        .padStart(2, '0');
    return {
      hex: `${channel(rgba[1])}${channel(rgba[2])}${channel(rgba[3])}`.toUpperCase(),
      alpha: rgba[4] === undefined ? 1 : Math.min(1, Math.max(0, Number(rgba[4]))),
    };
  }
  return { hex: '000000', alpha: 1 };
}

function escapeLatex(value: string): string {
  const symbols: Record<string, string> = {
    '−': '$-$',
    '–': '--',
    '—': '---',
    π: '$\\pi$',
    '∞': '$\\infty$',
    '≤': '$\\leq$',
    '≥': '$\\geq$',
    '±': '$\\pm$',
    '×': '$\\times$',
    '÷': '$\\div$',
    '·': '$\\cdot$',
    '√': '$\\sqrt{}$',
    θ: '$\\theta$',
    α: '$\\alpha$',
    β: '$\\beta$',
    '°': '$^{\\circ}$',
  };
  return Array.from(value)
    .map((char) => {
      if (symbols[char]) return symbols[char];
      if ('\\{}&%$#_^~'.includes(char)) return `\\${char}`;
      return char;
    })
    .join('');
}

function colorDefinitions(scene: SvgScene): { definitions: string[]; names: Map<string, string> } {
  const names = new Map<string, string>();
  const definitions: string[] = [];
  const collect = (value: string | undefined) => {
    if (!value) return;
    const color = parseColor(value);
    if (!names.has(color.hex)) {
      const name = `gx${names.size}`;
      names.set(color.hex, name);
      definitions.push(`\\definecolor{${name}}{HTML}{${color.hex}}`);
    }
  };
  for (const element of scene.elements) {
    if (element.kind === 'text') {
      collect(element.fill);
    } else {
      collect(element.stroke);
      if (element.kind === 'rect' || element.kind === 'circle' || element.kind === 'path') {
        collect(element.fill);
      }
    }
  }
  return { definitions, names };
}

function colorName(names: Map<string, string>, value: string | undefined): string | null {
  if (!value) return null;
  const color = parseColor(value);
  return names.get(color.hex) ?? null;
}

/** Rewrites the self-generated graph SVG as a standalone TikZ picture. */
export function renderGraphTikz(svg: string, title = 'Geometrix graph'): string {
  const scene = parseSvgScene(svg);
  const width = scene.width * SCALE;
  const height = scene.height * SCALE;
  const { definitions, names } = colorDefinitions(scene);
  const body: string[] = [];

  const point = (x: number, y: number) => `(${(x * SCALE).toFixed(2)},${(height - y * SCALE).toFixed(2)})`;
  const strokeOptions = (element: { stroke?: string; strokeWidth: number; dash?: string }): string => {
    const color = colorName(names, element.stroke);
    const parts: string[] = [];
    if (color) parts.push(`draw=${color}`);
    parts.push(`line width=${(element.strokeWidth * SCALE).toFixed(2)}bp`);
    if (element.dash) {
      const values = element.dash
        .trim()
        .split(/\s+/)
        .map(Number)
        .filter((value) => Number.isFinite(value) && value > 0)
        .map((value) => `${(value * SCALE).toFixed(2)}bp`);
      if (values.length) {
        const pattern: string[] = [];
        values.forEach((value, index) => {
          pattern.push(index % 2 === 0 ? `on ${value}` : `off ${value}`);
        });
        parts.push(`dash pattern=${pattern.join(' ')}`);
      }
    }
    if (element.stroke) {
      const color = parseColor(element.stroke);
      if (color.alpha < 0.999) parts.push(`draw opacity=${color.alpha.toFixed(2)}`);
    }
    return parts.join(', ');
  };

  for (const element of scene.elements) {
    if (element.kind === 'rect') {
      const fill = colorName(names, element.fill);
      const stroke = colorName(names, element.stroke);
      const left = (element.x * SCALE).toFixed(2);
      const bottom = (height - (element.y + element.height) * SCALE).toFixed(2);
      const right = ((element.x + element.width) * SCALE).toFixed(2);
      const top = (height - element.y * SCALE).toFixed(2);
      const options: string[] = [];
      if (fill) options.push(`fill=${fill}`);
      if (stroke) options.push(`draw=${stroke}`);
      if (fill && element.fillOpacity !== undefined && element.fillOpacity < 1) {
        options.push(`fill opacity=${element.fillOpacity.toFixed(2)}`);
      }
      const command = fill && stroke ? '\\filldraw' : fill ? '\\fill' : '\\draw';
      body.push(
        `  ${command}[${options.join(', ') || 'draw=black'}] (${left},${bottom}) rectangle (${right},${top});`,
      );
    } else if (element.kind === 'line') {
      body.push(
        `  \\draw[${strokeOptions(element)}] ${point(element.x1, element.y1)} -- ${point(element.x2, element.y2)};`,
      );
    } else if (element.kind === 'path') {
      let current: string[] = [];
      const flush = () => {
        if (current.length > 1) {
          body.push(`  \\draw[${strokeOptions(element)}] ${current.join(' -- ')};`);
        }
        current = [];
      };
      for (const item of element.points) {
        if (item.command === 'M') {
          flush();
        }
        current.push(point(item.x, item.y));
      }
      flush();
    } else if (element.kind === 'circle') {
      const fill = colorName(names, element.fill);
      const stroke = colorName(names, element.stroke);
      const options: string[] = [];
      if (fill) options.push(`fill=${fill}`);
      if (stroke) options.push(`draw=${stroke}`);
      options.push(`line width=${(element.strokeWidth * SCALE).toFixed(2)}bp`);
      const command = fill && stroke ? '\\filldraw' : fill ? '\\fill' : '\\draw';
      body.push(
        `  ${command}[${options.join(', ')}] ${point(element.cx, element.cy)} circle (${(element.r * SCALE).toFixed(2)}bp);`,
      );
    } else {
      const color = colorName(names, element.fill) ?? 'black';
      const anchor =
        element.anchor === 'start' ? 'base west' : element.anchor === 'end' ? 'base east' : 'base';
      const size = (element.fontSize * SCALE).toFixed(2);
      body.push(
        `  \\node[anchor=${anchor}, text=${color}, inner sep=0pt, font=\\fontsize{${size}bp}{${(Number(size) * 1.2).toFixed(2)}bp}\\selectfont] at ${point(element.x, element.y)} {${escapeLatex(element.text)}};`,
      );
    }
  }

  return [
    '\\documentclass[tikz,border=4pt]{standalone}',
    '\\usepackage{tikz}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{textcomp}',
    `% ${escapeLatex(title)}`,
    '\\begin{document}',
    '\\begin{tikzpicture}[x=1bp,y=1bp,line cap=round,line join=round]',
    `  \\useasboundingbox (0,0) rectangle (${width.toFixed(2)},${height.toFixed(2)});`,
    ...(definitions.length ? definitions.map((line) => `  ${line}`) : []),
    ...body,
    '\\end{tikzpicture}',
    '\\end{document}',
    '',
  ].join('\n');
}
