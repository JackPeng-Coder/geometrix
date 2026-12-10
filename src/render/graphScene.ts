import type { GraphExpression, GridMode, ViewportState, AngleMode } from '../core/document/types';
import type {
  AnalysisPoint,
  DetectedExpression,
  Point,
  RegressionResult,
  Segment,
} from '../core/graph/types';
import { formatNumber } from '../core/math';
import { sampleExpression, sampleImplicit } from '../core/graph/sample';
import { createTransform } from './viewport';
import type { ViewportTransform } from './viewport';
import { drawGrid } from './grid';
import type { RenderTheme } from './theme';
import { withAlpha } from './theme';

export interface InspectionPoint {
  x: number;
  y: number;
  kind: AnalysisPoint['kind'] | 'curve';
  expressionIds: string[];
  label?: string;
}

export interface GraphSceneInput {
  expressions: GraphExpression[];
  detected: Record<string, DetectedExpression>;
  viewport: ViewportState;
  width: number;
  height: number;
  theme: RenderTheme;
  params: Record<string, number>;
  angleMode: AngleMode;
  grid: GridMode;
  selectedId: string | null;
  hoveredId: string | null;
  cursor: Point | null;
  inspection: InspectionPoint | null;
  data: Array<{ x: number; y: number }>;
  fit: RegressionResult | null;
  showResiduals: boolean;
  analysis: AnalysisPoint[];
}

export interface SceneHit {
  id: string;
  kind: 'curve' | 'point';
  segments: Array<{ points: Point[] }>;
  point?: Point;
}

export interface GraphSceneResult {
  hits: SceneHit[];
}

function pathSegments(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  segments: Segment[],
): void {
  ctx.beginPath();
  for (const segment of segments) {
    let started = false;
    for (const point of segment.points) {
      const screen = transform.toScreen(point);
      if (!Number.isFinite(screen.x) || !Number.isFinite(screen.y)) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(screen.x, screen.y);
        started = true;
      } else {
        ctx.lineTo(screen.x, screen.y);
      }
    }
  }
  ctx.stroke();
}

function screenSegments(transform: ViewportTransform, segments: Segment[]): Array<{ points: Point[] }> {
  return segments.map((segment) => ({
    points: segment.points
      .map((point) => transform.toScreen(point))
      .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
  }));
}

function drawPoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  theme: RenderTheme,
  radius = 5,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radius + 1.8, 0, Math.PI * 2);
  ctx.fillStyle = theme.canvas;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = theme.pointStroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  theme: RenderTheme,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = theme.pointStroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawInspectionBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  point: Point,
  width: number,
  height: number,
  theme: RenderTheme,
): void {
  ctx.font = theme.fontUi;
  const paddingX = 8;
  const boxWidth = ctx.measureText(text).width + paddingX * 2;
  const boxHeight = 22;
  let left = point.x + 12;
  let top = point.y - boxHeight - 12;
  if (left + boxWidth > width - 6) left = point.x - boxWidth - 12;
  if (top < 6) top = point.y + 12;
  left = Math.max(6, Math.min(width - boxWidth - 6, left));
  top = Math.max(6, Math.min(height - boxHeight - 6, top));

  ctx.beginPath();
  ctx.roundRect(left, top, boxWidth, boxHeight, 5);
  ctx.fillStyle = withAlpha(theme.canvas, 0.96);
  ctx.fill();
  ctx.strokeStyle = withAlpha(theme.text, 0.18);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = theme.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + paddingX, top + boxHeight / 2 + 0.5);
}

function drawFit(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  fit: RegressionResult,
  theme: RenderTheme,
): void {
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = withAlpha(theme.blue, 0.8);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  let started = false;
  for (let index = 0; index <= 360; index += 1) {
    const x = transform.xMin + ((transform.xMax - transform.xMin) * index) / 360;
    const y = fit.predict(x);
    if (!Number.isFinite(y)) {
      started = false;
      continue;
    }
    const screen = transform.toScreen({ x, y });
    if (!started) {
      ctx.moveTo(screen.x, screen.y);
      started = true;
    } else {
      ctx.lineTo(screen.x, screen.y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function drawGraphScene(ctx: CanvasRenderingContext2D, input: GraphSceneInput): GraphSceneResult {
  const transform = createTransform(input.viewport, input.width, input.height);
  const { theme } = input;
  ctx.clearRect(0, 0, input.width, input.height);
  ctx.fillStyle = theme.canvas;
  ctx.fillRect(0, 0, input.width, input.height);
  drawGrid(ctx, transform, theme, input.grid);

  if (input.fit && input.data.length >= 2) {
    drawFit(ctx, transform, input.fit, theme);
  }

  if (input.showResiduals && input.fit) {
    ctx.save();
    ctx.strokeStyle = withAlpha(theme.blue, 0.35);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (const point of input.data) {
      const predicted = input.fit.predict(point.x);
      if (!Number.isFinite(predicted)) continue;
      const a = transform.toScreen(point);
      const b = transform.toScreen({ x: point.x, y: predicted });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  const hits: SceneHit[] = [];
  const ordered = [...input.expressions].sort((a, b) => {
    const aSelected = a.id === input.selectedId || a.id === input.hoveredId;
    const bSelected = b.id === input.selectedId || b.id === input.hoveredId;
    return Number(aSelected) - Number(bSelected);
  });

  for (const expression of ordered) {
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
    const active = expression.id === input.selectedId;
    const hovered = expression.id === input.hoveredId;
    const sampled = sampleExpression(detected, input.viewport, {
      width: input.width,
      height: input.height,
      params: input.params,
      angleMode: input.angleMode,
    });

    if (detected.kind === 'point') {
      for (const point of sampled.points) {
        const screen = transform.toScreen(point);
        drawPoint(ctx, screen.x, screen.y, expression.color, theme, active || hovered ? 6 : 5);
        hits.push({ id: expression.id, kind: 'point', segments: [], point: screen });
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
        ctx.fillStyle = withAlpha(expression.color, active || hovered ? 0.2 : 0.13);
        for (const cell of implicit.cells) {
          const a = transform.toScreen({ x: cell.xMin, y: cell.yMax });
          const b = transform.toScreen({ x: cell.xMax, y: cell.yMin });
          ctx.fillRect(a.x, a.y, b.x - a.x + 0.6, b.y - a.y + 0.6);
        }
      }
      ctx.strokeStyle = expression.color;
      ctx.lineWidth = active ? 3 : hovered ? 2.8 : 2.2;
      ctx.lineJoin = 'round';
      pathSegments(ctx, transform, implicit.segments);
      hits.push({
        id: expression.id,
        kind: 'curve',
        segments: screenSegments(transform, implicit.segments),
      });
      continue;
    }

    const segments = sampled.curves.segments;
    if (segments.length === 0) continue;
    if (hovered || active) {
      ctx.save();
      ctx.strokeStyle = withAlpha(expression.color, 0.22);
      ctx.lineWidth = active ? 8 : 7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      pathSegments(ctx, transform, segments);
      ctx.restore();
    }
    ctx.strokeStyle = expression.color;
    ctx.lineWidth = active ? 3.1 : hovered ? 2.8 : 2.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    pathSegments(ctx, transform, segments);
    hits.push({
      id: expression.id,
      kind: 'curve',
      segments: screenSegments(transform, segments),
    });
  }

  for (const point of input.data) {
    const screen = transform.toScreen(point);
    drawPoint(ctx, screen.x, screen.y, theme.blue, theme, 4.2);
  }

  for (const point of input.analysis) {
    const screen = transform.toScreen(point);
    if (screen.x < -20 || screen.x > input.width + 20 || screen.y < -20 || screen.y > input.height + 20) {
      continue;
    }
    if (point.kind === 'root') {
      drawPoint(ctx, screen.x, screen.y, theme.accent, theme, 4);
    } else if (point.kind === 'extremum') {
      drawDiamond(ctx, screen.x, screen.y, 5, theme.gold, theme);
    } else if (point.kind === 'intersection') {
      ctx.beginPath();
      ctx.rect(screen.x - 4, screen.y - 4, 8, 8);
      ctx.fillStyle = theme.blue;
      ctx.fill();
      ctx.strokeStyle = theme.pointStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  if (input.inspection) {
    const point = input.inspection;
    const screen = transform.toScreen(point);
    if (screen.x >= -40 && screen.x <= input.width + 40 && screen.y >= -40 && screen.y <= input.height + 40) {
      const color =
        input.expressions.find((expression) => point.expressionIds.includes(expression.id))?.color ??
        theme.accent;
      if (point.kind === 'extremum') {
        drawDiamond(ctx, screen.x, screen.y, 6, theme.gold, theme);
      } else if (point.kind === 'intersection') {
        ctx.beginPath();
        ctx.rect(screen.x - 5, screen.y - 5, 10, 10);
        ctx.fillStyle = theme.blue;
        ctx.fill();
        ctx.strokeStyle = theme.pointStroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        drawPoint(ctx, screen.x, screen.y, point.kind === 'curve' ? color : theme.accent, theme, 5.5);
      }
      drawInspectionBadge(
        ctx,
        `(${formatNumber(point.x, 6)}, ${formatNumber(point.y, 6)})`,
        screen,
        input.width,
        input.height,
        theme,
      );
    }
  }

  if (input.cursor) {
    const screen = transform.toScreen(input.cursor);
    if (screen.x >= 0 && screen.x <= input.width && screen.y >= 0 && screen.y <= input.height) {
      ctx.save();
      ctx.strokeStyle = withAlpha(theme.text, 0.12);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(screen.x, 0);
      ctx.lineTo(screen.x, input.height);
      ctx.moveTo(0, screen.y);
      ctx.lineTo(input.width, screen.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, 5, 0, Math.PI * 2);
      ctx.strokeStyle = withAlpha(theme.accent, 0.8);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  return { hits };
}

export function findNearestHit(hits: SceneHit[], point: Point, threshold = 10): string | null {
  let bestId: string | null = null;
  let bestDistance = threshold;
  for (const hit of hits) {
    if (hit.kind === 'point' && hit.point) {
      const distance = Math.hypot(hit.point.x - point.x, hit.point.y - point.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestId = hit.id;
      }
      continue;
    }
    for (const segment of hit.segments) {
      for (let index = 0; index < segment.points.length - 1; index += 1) {
        const a = segment.points[index]!;
        const b = segment.points[index + 1]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const denominator = dx * dx + dy * dy;
        if (denominator < 1e-9) continue;
        const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator));
        const distance = Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
        if (distance < bestDistance) {
          bestDistance = distance;
          bestId = hit.id;
        }
      }
    }
  }
  return bestId;
}
