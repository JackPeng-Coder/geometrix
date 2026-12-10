import type { AngleMode, GraphExpression, GridMode, ViewportState } from '../core/document/types';
import type { DetectedExpression, RegressionResult, Segment } from '../core/graph/types';
import { sampleExpression, sampleImplicit } from '../core/graph/sample';
import { createTransform } from './viewport';
import type { ViewportTransform } from './viewport';
import { formatTick, niceStep } from './viewport';
import type { RenderTheme } from './theme';
import { withAlpha } from './theme';

export interface GraphSvgInput {
  expressions: GraphExpression[];
  detected: Record<string, DetectedExpression>;
  viewport: ViewportState;
  width: number;
  height: number;
  theme: RenderTheme;
  params: Record<string, number>;
  angleMode: AngleMode;
  grid: GridMode;
  data: Array<{ x: number; y: number }>;
  fit: RegressionResult | null;
  showResiduals: boolean;
  title?: string;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function num(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

function pathData(transform: ViewportTransform, segments: Segment[]): string {
  const commands: string[] = [];
  for (const segment of segments) {
    let started = false;
    for (const point of segment.points) {
      const screen = transform.toScreen(point);
      if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) {
        started = false;
        continue;
      }
      commands.push(`${started ? 'L' : 'M'}${num(screen.x)} ${num(screen.y)}`);
      started = true;
    }
  }
  return commands.join(' ');
}

function svgText(
  text: string,
  x: number,
  y: number,
  theme: RenderTheme,
  anchor: 'start' | 'middle' | 'end' = 'middle',
): string {
  return `<text x="${num(x)}" y="${num(y)}" fill="${theme.label}" font-size="10" font-family="Inter, system-ui, sans-serif" text-anchor="${anchor}" dominant-baseline="middle" paint-order="stroke" stroke="${theme.halo}" stroke-width="2.5">${escapeXml(text)}</text>`;
}

function cartesianGrid(transform: ViewportTransform, theme: RenderTheme): string {
  const { width, height } = transform;
  const xStep = niceStep(transform.xMax - transform.xMin, width);
  const yStep = niceStep(transform.yMax - transform.yMin, height);
  const majorEvery = 5;
  const parts: string[] = [];
  const axisY = transform.toScreen({ x: 0, y: 0 }).y;
  const axisX = transform.toScreen({ x: 0, y: 0 }).x;
  const xAxisVisible = axisY >= 0 && axisY <= height;
  const yAxisVisible = axisX >= 0 && axisX <= width;
  const xLabelY = Math.min(height - 12, Math.max(12, xAxisVisible ? axisY : height - 14));
  const yLabelX = Math.min(width - 8, Math.max(8, yAxisVisible ? axisX : 14));

  const startX = Math.ceil(transform.xMin / xStep) * xStep;
  for (let value = startX; value <= transform.xMax + xStep * 0.01; value += xStep) {
    const screenX = transform.toScreen({ x: value, y: 0 }).x;
    if (screenX < -1 || screenX > width + 1) continue;
    const major = Math.round(value / xStep) % majorEvery === 0;
    parts.push(
      `<line x1="${num(screenX)}" y1="0" x2="${num(screenX)}" y2="${height}" stroke="${major ? theme.gridMajor : theme.gridMinor}" stroke-width="1"/>`,
    );
    if (Math.abs(value) > xStep / 1000 && (major || width > 300)) {
      const anchor = screenX < 20 ? 'start' : screenX > width - 20 ? 'end' : 'middle';
      const labelX = screenX < 20 ? screenX + 2 : screenX > width - 20 ? screenX - 2 : screenX;
      parts.push(
        svgText(formatTick(value, xStep), labelX, xLabelY + (xAxisVisible ? 12 : -12), theme, anchor),
      );
    }
  }

  const startY = Math.ceil(transform.yMin / yStep) * yStep;
  for (let value = startY; value <= transform.yMax + yStep * 0.01; value += yStep) {
    const screenY = transform.toScreen({ x: 0, y: value }).y;
    if (screenY < -1 || screenY > height + 1) continue;
    const major = Math.round(value / yStep) % majorEvery === 0;
    parts.push(
      `<line x1="0" y1="${num(screenY)}" x2="${width}" y2="${num(screenY)}" stroke="${major ? theme.gridMajor : theme.gridMinor}" stroke-width="1"/>`,
    );
    if (Math.abs(value) > yStep / 1000 && (major || height > 700)) {
      const labelY = screenY < 12 ? screenY + 2 : screenY > height - 12 ? screenY - 2 : screenY;
      parts.push(
        svgText(
          formatTick(value, yStep),
          yLabelX + (yAxisVisible ? -10 : 10),
          labelY,
          theme,
          yAxisVisible ? 'end' : 'start',
        ),
      );
    }
  }

  if (xAxisVisible) {
    parts.push(
      `<line x1="0" y1="${num(axisY)}" x2="${width}" y2="${num(axisY)}" stroke="${theme.axis}" stroke-width="1.25"/>`,
    );
    parts.push(svgText('x', width - 14, axisY - 14, theme));
  }
  if (yAxisVisible) {
    parts.push(
      `<line x1="${num(axisX)}" y1="0" x2="${num(axisX)}" y2="${height}" stroke="${theme.axis}" stroke-width="1.25"/>`,
    );
    parts.push(svgText('y', axisX + 14, 14, theme));
  }
  return parts.join('');
}

function polarGrid(transform: ViewportTransform, theme: RenderTheme): string {
  const { width, height } = transform;
  const center = transform.toScreen({ x: 0, y: 0 });
  const radius = Math.max(
    1,
    niceStep(Math.max(transform.xMax - transform.xMin, transform.yMax - transform.yMin), width),
  );
  const reach = Math.hypot(width, height);
  const parts: string[] = [];
  for (let value = radius; value * transform.scaleX < reach / 2; value += radius) {
    parts.push(
      `<circle cx="${num(center.x)}" cy="${num(center.y)}" r="${num(value * transform.scaleX)}" fill="none" stroke="${theme.gridMinor}" stroke-width="1"/>`,
    );
  }
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
    parts.push(
      `<line x1="${num(center.x)}" y1="${num(center.y)}" x2="${num(center.x + Math.cos(angle) * reach)}" y2="${num(center.y - Math.sin(angle) * reach)}" stroke="${theme.gridMinor}" stroke-width="1"/>`,
    );
  }
  parts.push(
    `<circle cx="${num(center.x)}" cy="${num(center.y)}" r="2" fill="${theme.axis}"/>`,
    svgText('θ', center.x + 18, center.y - 14, theme),
  );
  return parts.join('');
}

function fitPath(transform: ViewportTransform, fit: RegressionResult): string {
  const commands: string[] = [];
  let started = false;
  for (let index = 0; index <= 360; index += 1) {
    const x = transform.xMin + ((transform.xMax - transform.xMin) * index) / 360;
    const y = fit.predict(x);
    if (!Number.isFinite(y)) {
      started = false;
      continue;
    }
    const screen = transform.toScreen({ x, y });
    commands.push(`${started ? 'L' : 'M'}${num(screen.x)} ${num(screen.y)}`);
    started = true;
  }
  return commands.join(' ');
}

/** Serializes the current graph view as a standalone vector SVG. */
export function renderGraphSvg(input: GraphSvgInput): string {
  const transform = createTransform(input.viewport, input.width, input.height);
  const { theme } = input;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}" role="img">`,
    `<title>${escapeXml(input.title ?? 'Geometrix graph')}</title>`,
    `<rect width="${input.width}" height="${input.height}" fill="${theme.canvas}"/>`,
  ];

  if (input.grid === 'cartesian') parts.push(cartesianGrid(transform, theme));
  else if (input.grid === 'polar') parts.push(polarGrid(transform, theme));

  if (input.fit && input.data.length >= 2) {
    parts.push(
      `<path d="${fitPath(transform, input.fit)}" fill="none" stroke="${withAlpha(theme.blue, 0.8)}" stroke-width="1.8" stroke-dasharray="6 5"/>`,
    );
  }

  if (input.showResiduals && input.fit) {
    for (const point of input.data) {
      const predicted = input.fit.predict(point.x);
      if (!Number.isFinite(predicted)) continue;
      const a = transform.toScreen(point);
      const b = transform.toScreen({ x: point.x, y: predicted });
      parts.push(
        `<line x1="${num(a.x)}" y1="${num(a.y)}" x2="${num(b.x)}" y2="${num(b.y)}" stroke="${withAlpha(theme.blue, 0.35)}" stroke-width="1" stroke-dasharray="3 3"/>`,
      );
    }
  }

  for (const expression of input.expressions) {
    if (expression.hidden) continue;
    const detected = input.detected[expression.id];
    if (
      !detected ||
      detected.kind === 'empty' ||
      detected.kind === 'invalid' ||
      detected.kind === 'slider' ||
      detected.kind === 'function'
    ) {
      continue;
    }
    const sampled = sampleExpression(detected, input.viewport, {
      width: input.width,
      height: input.height,
      params: input.params,
      angleMode: input.angleMode,
    });

    if (detected.kind === 'point') {
      for (const point of sampled.points) {
        const screen = transform.toScreen(point);
        parts.push(
          `<circle cx="${num(screen.x)}" cy="${num(screen.y)}" r="5" fill="${expression.color}" stroke="${theme.pointStroke}" stroke-width="1.4"/>`,
        );
      }
      continue;
    }

    if (detected.kind === 'implicit' || detected.kind === 'inequality') {
      const implicit = sampleImplicit(detected, input.viewport, {
        width: input.width,
        height: input.height,
        params: input.params,
        angleMode: input.angleMode,
      });
      if (detected.comparison && detected.comparison !== '=') {
        for (const cell of implicit.cells) {
          const a = transform.toScreen({ x: cell.xMin, y: cell.yMax });
          const b = transform.toScreen({ x: cell.xMax, y: cell.yMin });
          parts.push(
            `<rect x="${num(a.x)}" y="${num(a.y)}" width="${num(b.x - a.x + 0.6)}" height="${num(b.y - a.y + 0.6)}" fill="${expression.color}" fill-opacity="0.13"/>`,
          );
        }
      }
      const path = pathData(transform, implicit.segments);
      if (path) {
        parts.push(
          `<path d="${path}" fill="none" stroke="${expression.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`,
        );
      }
      continue;
    }

    const path = pathData(transform, sampled.curves.segments);
    if (path) {
      parts.push(
        `<path d="${path}" fill="none" stroke="${expression.color}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }
  }

  for (const point of input.data) {
    const screen = transform.toScreen(point);
    parts.push(
      `<circle cx="${num(screen.x)}" cy="${num(screen.y)}" r="4.2" fill="${theme.blue}" stroke="${theme.pointStroke}" stroke-width="1.4"/>`,
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
