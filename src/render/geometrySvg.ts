import type { GeometryBackgroundImage, GeometryObject, ViewportState } from '../core/document/types';
import type { GeometryComputed } from '../core/geometry/types';
import { conicPolylines } from '../core/geometry/conic';
import { clipLine } from './geometryScene';
import type { RenderTheme } from './theme';
import { withAlpha } from './theme';
import { createTransform, formatTick, niceStep } from './viewport';

export interface GeometrySvgInput {
  objects: GeometryObject[];
  computed: Record<string, GeometryComputed>;
  viewport: ViewportState;
  width: number;
  height: number;
  theme: RenderTheme;
  showGrid: boolean;
  background?: GeometryBackgroundImage | null;
  title?: string;
}

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

function normalizeAngle(angle: number): number {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function text(
  value: string,
  x: number,
  y: number,
  theme: RenderTheme,
  size = 10,
  anchor: 'start' | 'middle' | 'end' = 'start',
): string {
  return `<text x="${num(x)}" y="${num(y)}" fill="${theme.text}" font-size="${size}" font-family="Inter, system-ui, sans-serif" text-anchor="${anchor}" dominant-baseline="middle" paint-order="stroke" stroke="${theme.halo}" stroke-width="2.5" stroke-linejoin="round">${esc(value)}</text>`;
}

function pill(value: string, x: number, y: number, theme: RenderTheme): string {
  const width = Math.max(24, value.length * 5.6 + 14);
  const height = 20;
  return [
    '<g>',
    `<rect x="${num(x - width / 2)}" y="${num(y - height / 2)}" width="${num(width)}" height="${num(height)}" rx="5" fill="${theme.canvas}" fill-opacity="0.92" stroke="${withAlpha(theme.text, 0.12)}" stroke-width="1"/>`,
    `<text x="${num(x)}" y="${num(y + 0.5)}" fill="${theme.text}" font-size="10" font-family="Inter, system-ui, sans-serif" text-anchor="middle" dominant-baseline="middle">${esc(value)}</text>`,
    '</g>',
  ].join('');
}

function arcPath(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
  anticlockwise: boolean,
  fromCenter: boolean,
  close: boolean,
): string {
  let delta = end - start;
  if (!anticlockwise && delta < 0) delta += Math.PI * 2;
  if (anticlockwise && delta > 0) delta -= Math.PI * 2;
  const sx = cx + Math.cos(start) * radius;
  const sy = cy + Math.sin(start) * radius;
  const ex = cx + Math.cos(end) * radius;
  const ey = cy + Math.sin(end) * radius;
  const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;
  const sweep = delta > 0 ? 1 : 0;
  const commands = fromCenter
    ? [`M${num(cx)} ${num(cy)}`, `L${num(sx)} ${num(sy)}`]
    : [`M${num(sx)} ${num(sy)}`];
  commands.push(`A${num(radius)} ${num(radius)} 0 ${largeArc} ${sweep} ${num(ex)} ${num(ey)}`);
  if (close) commands.push('Z');
  return commands.join(' ');
}

function gridSvg(input: GeometrySvgInput, transform: ReturnType<typeof createTransform>): string[] {
  if (!input.showGrid) return [];
  const { theme } = input;
  const xStep = niceStep(input.viewport.xMax - input.viewport.xMin, input.width);
  const yStep = niceStep(input.viewport.yMax - input.viewport.yMin, input.height);
  const parts: string[] = [];
  const axisY = transform.toScreen({ x: 0, y: 0 }).y;
  const axisX = transform.toScreen({ x: 0, y: 0 }).x;
  const xStart = Math.ceil(input.viewport.xMin / xStep) * xStep;
  for (let value = xStart; value <= input.viewport.xMax + xStep / 1000; value += xStep) {
    const screenX = transform.toScreen({ x: value, y: 0 }).x;
    const major = Math.abs(value / xStep) % 5 < 0.001;
    parts.push(
      `<line x1="${num(screenX)}" y1="0" x2="${num(screenX)}" y2="${input.height}" stroke="${major ? theme.gridMajor : theme.gridMinor}" stroke-width="1"/>`,
    );
    if (Math.abs(value) > xStep / 1000 && axisY >= 0 && axisY <= input.height) {
      parts.push(
        text(formatTick(value, xStep), screenX, Math.min(input.height - 8, axisY + 14), theme, 10, 'middle'),
      );
    }
  }
  const yStart = Math.ceil(input.viewport.yMin / yStep) * yStep;
  for (let value = yStart; value <= input.viewport.yMax + yStep / 1000; value += yStep) {
    const screenY = transform.toScreen({ x: 0, y: value }).y;
    const major = Math.abs(value / yStep) % 5 < 0.001;
    parts.push(
      `<line x1="0" y1="${num(screenY)}" x2="${input.width}" y2="${num(screenY)}" stroke="${major ? theme.gridMajor : theme.gridMinor}" stroke-width="1"/>`,
    );
    if (Math.abs(value) > yStep / 1000 && axisX >= 0 && axisX <= input.width) {
      parts.push(
        text(formatTick(value, yStep), Math.min(input.width - 8, axisX + 14), screenY, theme, 10, 'start'),
      );
    }
  }
  if (axisY >= 0 && axisY <= input.height) {
    parts.push(
      `<line x1="0" y1="${num(axisY)}" x2="${input.width}" y2="${num(axisY)}" stroke="${theme.axis}" stroke-width="1.25"/>`,
    );
    parts.push(text('x', input.width - 14, axisY - 14, theme, 10, 'middle'));
  }
  if (axisX >= 0 && axisX <= input.width) {
    parts.push(
      `<line x1="${num(axisX)}" y1="0" x2="${num(axisX)}" y2="${input.height}" stroke="${theme.axis}" stroke-width="1.25"/>`,
    );
    parts.push(text('y', axisX + 14, 14, theme, 10, 'middle'));
  }
  return parts;
}

export function renderGeometrySvg(input: GeometrySvgInput): string {
  const transform = createTransform(input.viewport, input.width, input.height);
  const { theme } = input;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}" role="img">`,
    `<title>${esc(input.title ?? 'Geometrix geometry')}</title>`,
    `<rect width="${input.width}" height="${input.height}" fill="${theme.canvas}"/>`,
  ];

  if (input.background) {
    const background = input.background;
    const topLeft = transform.toScreen({
      x: background.x - background.width / 2,
      y: background.y + background.height / 2,
    });
    parts.push(
      `<image href="${esc(background.dataUrl)}" x="${num(topLeft.x)}" y="${num(topLeft.y)}" width="${num(background.width * Math.abs(transform.scaleX))}" height="${num(background.height * Math.abs(transform.scaleY))}" opacity="${num(background.opacity)}" preserveAspectRatio="none"/>`,
    );
  }

  parts.push(...gridSvg(input, transform));

  for (const object of input.objects) {
    if (object.style.hidden) continue;
    const computed = input.computed[object.id];
    if (!computed?.valid) continue;
    const color = object.style.color;
    const width = object.style.width;
    const shapeType = computed.shapeType ?? object.type;
    const fill = object.style.fill ? withAlpha(color, 0.12) : 'none';
    const stroke = `stroke="${color}" stroke-width="${num(width)}" stroke-linejoin="round" stroke-linecap="round"`;

    if (shapeType === 'vector' && computed.vector) {
      const a = transform.toScreen(computed.vector.start);
      const b = transform.toScreen(computed.vector.end);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const head = 11;
      parts.push(
        `<line x1="${num(a.x)}" y1="${num(a.y)}" x2="${num(b.x)}" y2="${num(b.y)}" ${stroke}/>`,
        `<path d="M${num(b.x)} ${num(b.y)} L${num(b.x - Math.cos(angle - 0.45) * head)} ${num(b.y - Math.sin(angle - 0.45) * head)} M${num(b.x)} ${num(b.y)} L${num(b.x - Math.cos(angle + 0.45) * head)} ${num(b.y - Math.sin(angle + 0.45) * head)}" fill="none" ${stroke}/>`,
      );
    } else if (computed.text) {
      const position = transform.toScreen(computed.text.position);
      parts.push(
        `<text x="${num(position.x)}" y="${num(position.y)}" fill="${color}" font-size="${num(computed.text.size)}" font-family="Inter, system-ui, sans-serif" dominant-baseline="middle">${esc(computed.text.content)}</text>`,
      );
      continue;
    } else if (computed.paths?.length) {
      for (const path of computed.paths) {
        if (path.length === 1) {
          const screen = transform.toScreen(path[0]!);
          parts.push(`<circle cx="${num(screen.x)}" cy="${num(screen.y)}" r="2.2" fill="${color}"/>`);
        } else {
          const points = path.map((point) => transform.toScreen(point));
          parts.push(
            `<polyline points="${points.map((point) => `${num(point.x)},${num(point.y)}`).join(' ')}" fill="none" ${stroke}/>`,
          );
        }
      }
    } else if (
      shapeType === 'point' ||
      shapeType === 'midpoint' ||
      shapeType === 'intersection' ||
      shapeType === 'glider' ||
      shapeType === 'reflection' ||
      shapeType === 'translation'
    ) {
      if (computed.point) {
        const screen = transform.toScreen(computed.point);
        parts.push(
          `<circle cx="${num(screen.x)}" cy="${num(screen.y)}" r="5.2" fill="${color}" stroke="${theme.pointStroke}" stroke-width="1.6"/>`,
        );
      }
    } else if (shapeType === 'segment' && computed.points && computed.points.length >= 2) {
      const a = transform.toScreen(computed.points[0]!);
      const b = transform.toScreen(computed.points[1]!);
      parts.push(`<line x1="${num(a.x)}" y1="${num(a.y)}" x2="${num(b.x)}" y2="${num(b.y)}" ${stroke}/>`);
    } else if (shapeType === 'polygon' && computed.points) {
      const points = computed.points.map((point) => transform.toScreen(point));
      parts.push(
        `<polygon points="${points.map((point) => `${num(point.x)},${num(point.y)}`).join(' ')}" fill="${fill}" ${stroke}/>`,
      );
    } else if ((shapeType === 'circle' || shapeType === 'circumcircle') && computed.circle) {
      const center = transform.toScreen(computed.circle.center);
      parts.push(
        `<circle cx="${num(center.x)}" cy="${num(center.y)}" r="${num(computed.circle.radius * Math.abs(transform.scaleX))}" fill="${fill}" ${stroke}/>`,
      );
    } else if (
      (shapeType === 'arc' || shapeType === 'sector' || shapeType === 'circularSegment') &&
      computed.arc
    ) {
      const arc = computed.arc;
      const center = transform.toScreen(arc.center);
      const radius = arc.radius * Math.abs(transform.scaleX);
      const start = -arc.startAngle;
      const end = -arc.endAngle;
      const path = arcPath(
        center.x,
        center.y,
        radius,
        start,
        end,
        arc.anticlockwise,
        shapeType === 'sector',
        shapeType !== 'arc',
      );
      parts.push(`<path d="${path}" fill="${shapeType === 'arc' ? 'none' : fill}" ${stroke}/>`);
    } else if (
      computed.conic &&
      (shapeType === 'ellipse' || shapeType === 'parabola' || shapeType === 'hyperbola')
    ) {
      for (const branch of conicPolylines(computed.conic, transform)) {
        const points = branch.map((point) => transform.toScreen(point));
        if (points.length) {
          parts.push(
            shapeType === 'ellipse'
              ? `<polygon points="${points.map((point) => `${num(point.x)},${num(point.y)}`).join(' ')}" fill="${fill}" ${stroke}/>`
              : `<polyline points="${points.map((point) => `${num(point.x)},${num(point.y)}`).join(' ')}" fill="none" ${stroke}/>`,
          );
        }
      }
    } else if (computed.line) {
      const points = clipLine(
        transform,
        computed.line.point,
        computed.line.direction,
        computed.line.minT,
        computed.line.maxT,
      );
      if (points.length === 2) {
        parts.push(
          `<line x1="${num(points[0]!.x)}" y1="${num(points[0]!.y)}" x2="${num(points[1]!.x)}" y2="${num(points[1]!.y)}" ${stroke}/>`,
        );
      }
    }

    if (shapeType === 'angle' && computed.points && computed.points.length >= 3 && computed.measurement) {
      const [p1, vertex, p2] = computed.points;
      const v = transform.toScreen(vertex!);
      const a = transform.toScreen(p1!);
      const b = transform.toScreen(p2!);
      const angle1 = Math.atan2(a.y - v.y, a.x - v.x);
      const angle2 = Math.atan2(b.y - v.y, b.x - v.x);
      const difference = normalizeAngle(angle2 - angle1);
      parts.push(
        `<path d="${arcPath(v.x, v.y, 32, angle1, angle1 + difference, difference < 0, false, false)}" fill="none" stroke="${color}" stroke-width="1.8"/>`,
        pill(
          computed.measurement.text,
          v.x + Math.cos(angle1 + difference / 2) * 48,
          v.y + Math.sin(angle1 + difference / 2) * 48,
          theme,
        ),
      );
    }
    if (shapeType === 'distance' && computed.points && computed.points.length >= 2 && computed.measurement) {
      const a = transform.toScreen(computed.points[0]!);
      const b = transform.toScreen(computed.points[1]!);
      const anchor = transform.toScreen(computed.measurement.anchor);
      parts.push(
        `<line x1="${num(a.x)}" y1="${num(a.y)}" x2="${num(b.x)}" y2="${num(b.y)}" stroke="${withAlpha(color, 0.65)}" stroke-width="1.2" stroke-dasharray="5 4"/>`,
        pill(computed.measurement.text, anchor.x, anchor.y - 18, theme),
      );
    }
    if (shapeType === 'area' && computed.measurement) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      parts.push(pill(`S = ${computed.measurement.text}`, anchor.x, anchor.y, theme));
    }
    if (shapeType === 'vectorOperation' && computed.measurement) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      parts.push(
        pill(
          `${String(object.attrs.operation ?? 'value')} = ${computed.measurement.text}`,
          anchor.x,
          anchor.y - 16,
          theme,
        ),
      );
    }
    if (shapeType === 'polygon' && computed.measurement && object.style.label) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      parts.push(pill(computed.measurement.text, anchor.x, anchor.y, theme));
    }

    if (computed.point && object.style.label) {
      const screen = transform.toScreen(computed.point);
      parts.push(text(object.name, screen.x + 10, screen.y - 12, theme, 11));
    } else if (
      (shapeType === 'segment' ||
        shapeType === 'line' ||
        shapeType === 'circle' ||
        shapeType === 'circumcircle') &&
      object.style.label
    ) {
      if (computed.measurement) {
        const anchor = transform.toScreen(computed.measurement.anchor);
        parts.push(pill(computed.measurement.text, anchor.x, anchor.y - 34, theme));
      } else if (computed.circle) {
        const top = transform.toScreen({
          x: computed.circle.center.x,
          y: computed.circle.center.y + computed.circle.radius,
        });
        parts.push(pill(object.name, top.x, top.y - 14, theme));
      }
    } else if (computed.conic && object.style.label) {
      const center = transform.toScreen(computed.conic.center);
      parts.push(pill(object.name, center.x, center.y - 16, theme));
    } else if (shapeType === 'vector' && computed.vector && object.style.label) {
      const midpoint = {
        x: (computed.vector.start.x + computed.vector.end.x) / 2,
        y: (computed.vector.start.y + computed.vector.end.y) / 2,
      };
      const screen = transform.toScreen(midpoint);
      parts.push(pill(object.name, screen.x, screen.y - 16, theme));
    } else if (
      (shapeType === 'locus' || shapeType === 'trace') &&
      computed.paths?.[0]?.length &&
      object.style.label
    ) {
      const screen = transform.toScreen(computed.paths[0][0]!);
      parts.push(pill(object.name, screen.x, screen.y - 14, theme));
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}
