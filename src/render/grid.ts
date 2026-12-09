import type { GridMode } from '../core/document/types';
import type { ViewportTransform } from './viewport';
import { formatTick, niceStep } from './viewport';
import type { RenderTheme } from './theme';

function gridLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  theme: RenderTheme,
  align: CanvasTextAlign = 'center',
  baseline: CanvasTextBaseline = 'middle',
): void {
  ctx.font = theme.fontUi;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = theme.label;
  ctx.fillText(text, x, y);
}

function safeTickText(value: number, step: number): string {
  return formatTick(value, step);
}

export function drawCartesianGrid(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  theme: RenderTheme,
): void {
  const { width, height } = transform;
  const xRange = transform.xMax - transform.xMin;
  const yRange = transform.yMax - transform.yMin;
  const step = niceStep(xRange, width);
  const yStep = niceStep(yRange, height);
  const majorEvery = 5;

  const axisY = transform.toScreen({ x: 0, y: 0 }).y;
  const axisX = transform.toScreen({ x: 0, y: 0 }).x;
  const xAxisVisible = axisY >= 0 && axisY <= height;
  const yAxisVisible = axisX >= 0 && axisX <= width;
  const xLabelY = Math.min(height - 12, Math.max(12, xAxisVisible ? axisY : height - 14));
  const yLabelX = Math.min(width - 8, Math.max(8, yAxisVisible ? axisX : 14));

  const startX = Math.ceil(transform.xMin / step) * step;
  for (let value = startX; value <= transform.xMax + step * 0.01; value += step) {
    const screenX = transform.toScreen({ x: value, y: 0 }).x;
    if (screenX < -1 || screenX > width + 1) continue;
    const major = Math.round(value / step) % majorEvery === 0;
    ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(screenX) + 0.5, 0);
    ctx.lineTo(Math.round(screenX) + 0.5, height);
    ctx.stroke();
    if (Math.abs(value) > step / 1000 && (major || width > 300)) {
      const align = screenX < 20 ? 'left' : screenX > width - 20 ? 'right' : 'center';
      const labelX = screenX < 20 ? screenX + 2 : screenX > width - 20 ? screenX - 2 : screenX;
      gridLabel(ctx, safeTickText(value, step), labelX, xLabelY + (xAxisVisible ? 12 : -12), theme, align);
    }
  }

  const startY = Math.ceil(transform.yMin / yStep) * yStep;
  for (let value = startY; value <= transform.yMax + yStep * 0.01; value += yStep) {
    const screenY = transform.toScreen({ x: 0, y: value }).y;
    if (screenY < -1 || screenY > height + 1) continue;
    const major = Math.round(value / yStep) % majorEvery === 0;
    ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(screenY) + 0.5);
    ctx.lineTo(width, Math.round(screenY) + 0.5);
    ctx.stroke();
    if (Math.abs(value) > yStep / 1000 && (major || height > 700)) {
      const baseline = screenY < 12 ? 'top' : screenY > height - 12 ? 'bottom' : 'middle';
      const labelY = screenY < 12 ? screenY + 2 : screenY > height - 12 ? screenY - 2 : screenY;
      gridLabel(
        ctx,
        safeTickText(value, yStep),
        yLabelX + (yAxisVisible ? -10 : 10),
        labelY,
        theme,
        yAxisVisible ? 'right' : 'left',
        baseline,
      );
    }
  }

  if (xAxisVisible) {
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(axisY) + 0.5);
    ctx.lineTo(width, Math.round(axisY) + 0.5);
    ctx.stroke();
    gridLabel(ctx, 'x', width - 14, axisY - 14, theme, 'center', 'middle');
  }
  if (yAxisVisible) {
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(Math.round(axisX) + 0.5, 0);
    ctx.lineTo(Math.round(axisX) + 0.5, height);
    ctx.stroke();
    gridLabel(ctx, 'y', axisX + 14, 16, theme, 'center', 'middle');
  }
}

export function drawPolarGrid(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  theme: RenderTheme,
): void {
  const { width, height } = transform;
  const origin = transform.toScreen({ x: 0, y: 0 });
  const radius = Math.max(
    Math.hypot(transform.xMin, transform.yMin),
    Math.hypot(transform.xMax, transform.yMax),
    Math.hypot(transform.xMin, transform.yMax),
    Math.hypot(transform.xMax, transform.yMin),
  );
  const step = niceStep(radius, Math.min(width, height), 64);
  const maxRadius = Math.min(width, height) * 0.75;
  ctx.strokeStyle = theme.gridMinor;
  ctx.lineWidth = 1;
  for (let r = step; r <= radius; r += step) {
    const screenRadius = r * transform.scaleX;
    if (screenRadius > Math.hypot(width, height)) break;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, screenRadius, 0, Math.PI * 2);
    ctx.stroke();
    if (screenRadius < maxRadius) {
      gridLabel(ctx, safeTickText(r, step), origin.x + screenRadius + 4, origin.y - 8, theme, 'left');
    }
  }
  const angleStep = Math.PI / 12;
  for (let angle = 0; angle < Math.PI * 2; angle += angleStep) {
    const end = {
      x: origin.x + Math.cos(angle) * Math.hypot(width, height),
      y: origin.y - Math.sin(angle) * Math.hypot(width, height),
    };
    ctx.strokeStyle =
      Math.abs(Math.sin(angle)) < 0.01 || Math.abs(Math.cos(angle)) < 0.01
        ? theme.gridMajor
        : theme.gridMinor;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }
}

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  theme: RenderTheme,
  mode: GridMode,
  showAxes = true,
): void {
  if (mode === 'polar') drawPolarGrid(ctx, transform, theme);
  else if (mode === 'cartesian') drawCartesianGrid(ctx, transform, theme);
  if (!showAxes) return;
  const origin = transform.toScreen({ x: 0, y: 0 });
  if (mode === 'none') {
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(origin.y) + 0.5);
    ctx.lineTo(transform.width, Math.round(origin.y) + 0.5);
    ctx.moveTo(Math.round(origin.x) + 0.5, 0);
    ctx.lineTo(Math.round(origin.x) + 0.5, transform.height);
    ctx.stroke();
  }
}
