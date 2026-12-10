import type { GeometryObject, ViewportState } from '../core/document/types';
import type { GeometryComputed, Vec2 } from '../core/geometry/types';
import { conicPolylines } from '../core/geometry/conic';
import type { GeometryTool } from '../core/geometry/tools';
import { createTransform } from './viewport';
import type { ViewportTransform } from './viewport';
import { drawGrid } from './grid';
import type { RenderTheme } from './theme';
import { withAlpha } from './theme';

export interface GeometryPreview {
  tool: GeometryTool;
  points: Vec2[];
  cursor: Vec2 | null;
}

export interface GeometryBackgroundRender {
  image: CanvasImageSource;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

export interface GeometrySceneInput {
  objects: GeometryObject[];
  computed: Record<string, GeometryComputed>;
  viewport: ViewportState;
  width: number;
  height: number;
  theme: RenderTheme;
  selectedId: string | null;
  hoveredId: string | null;
  preview: GeometryPreview | null;
  showGrid: boolean;
  background?: GeometryBackgroundRender | null;
}

export function clipLine(
  transform: ViewportTransform,
  point: Vec2,
  direction: Vec2,
  minT = Number.NEGATIVE_INFINITY,
  maxT = Number.POSITIVE_INFINITY,
): Array<{ x: number; y: number }> {
  let t0 = minT;
  let t1 = maxT;
  const constraints: Array<[number, number]> = [
    [-direction.x, point.x - transform.xMin],
    [direction.x, transform.xMax - point.x],
    [-direction.y, point.y - transform.yMin],
    [direction.y, transform.yMax - point.y],
  ];
  for (const [p, q] of constraints) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return [];
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  }
  if (t0 > t1) return [];
  const start = { x: point.x + direction.x * t0, y: point.y + direction.y * t0 };
  const end = { x: point.x + direction.x * t1, y: point.y + direction.y * t1 };
  return [transform.toScreen(start), transform.toScreen(end)];
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  theme: RenderTheme,
): void {
  ctx.font = theme.fontUi;
  const width = ctx.measureText(text).width + 12;
  const height = 20;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 5);
  ctx.fillStyle = withAlpha(theme.canvas, 0.92);
  ctx.fill();
  ctx.strokeStyle = withAlpha(theme.text, 0.12);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = theme.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  theme: RenderTheme,
): void {
  ctx.font = theme.fontUi;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = theme.halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = theme.text;
  ctx.fillText(text, x, y);
}

function normalizeAngle(angle: number): number {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function screenCircumcircle(
  points: Array<{ x: number; y: number }>,
): { center: { x: number; y: number }; radius: number } | null {
  const [a, b, c] = points;
  if (!a || !b || !c) return null;
  const denominator = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(denominator) < 1e-9) return null;
  const aa = a.x * a.x + a.y * a.y;
  const bb = b.x * b.x + b.y * b.y;
  const cc = c.x * c.x + c.y * c.y;
  const center = {
    x: (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / denominator,
    y: (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / denominator,
  };
  return { center, radius: Math.hypot(a.x - center.x, a.y - center.y) };
}

export function drawGeometryScene(ctx: CanvasRenderingContext2D, input: GeometrySceneInput): void {
  const transform = createTransform(input.viewport, input.width, input.height);
  const { theme } = input;
  ctx.clearRect(0, 0, input.width, input.height);
  ctx.fillStyle = theme.canvas;
  ctx.fillRect(0, 0, input.width, input.height);
  if (input.background) {
    const background = input.background;
    const topLeft = transform.toScreen({
      x: background.x - background.width / 2,
      y: background.y + background.height / 2,
    });
    ctx.save();
    ctx.globalAlpha = background.opacity;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      background.image,
      topLeft.x,
      topLeft.y,
      background.width * Math.abs(transform.scaleX),
      background.height * Math.abs(transform.scaleY),
    );
    ctx.restore();
  }
  drawGrid(ctx, transform, theme, input.showGrid ? 'cartesian' : 'none');

  const ordered = [...input.objects].sort((a, b) => {
    const aSelected = a.id === input.selectedId || a.id === input.hoveredId;
    const bSelected = b.id === input.selectedId || b.id === input.hoveredId;
    return Number(aSelected) - Number(bSelected);
  });

  for (const object of ordered) {
    if (object.style.hidden) continue;
    const computed = input.computed[object.id];
    if (!computed?.valid) continue;
    const active = object.id === input.selectedId;
    const hovered = object.id === input.hoveredId;
    const color = object.style.color;
    const lineWidth = object.style.width + (active ? 1 : 0);
    const shapeType = computed.shapeType ?? object.type;
    const shapeObject =
      shapeType === object.type ? object : ({ ...object, type: shapeType } as GeometryObject);

    if (active || hovered) {
      ctx.save();
      ctx.strokeStyle = withAlpha(color, 0.22);
      ctx.lineWidth = lineWidth + 7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawObjectShape(ctx, transform, shapeObject, computed, input.theme, true);
      ctx.restore();
    }

    drawObjectShape(ctx, transform, shapeObject, computed, theme, false, lineWidth, color);

    if (shapeType === 'angle' && computed.points && computed.points.length >= 3 && computed.measurement) {
      const [p1, vertex, p2] = computed.points;
      const v = transform.toScreen(vertex!);
      const a = transform.toScreen(p1!);
      const b = transform.toScreen(p2!);
      const angle1 = Math.atan2(a.y - v.y, a.x - v.x);
      const angle2 = Math.atan2(b.y - v.y, b.x - v.x);
      const difference = normalizeAngle(angle2 - angle1);
      ctx.beginPath();
      ctx.arc(v.x, v.y, 32, angle1, angle1 + difference, difference < 0);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      const mid = angle1 + difference / 2;
      drawPill(ctx, computed.measurement.text, v.x + Math.cos(mid) * 48, v.y + Math.sin(mid) * 48, theme);
    }

    if (shapeType === 'distance' && computed.points && computed.points.length >= 2 && computed.measurement) {
      const a = transform.toScreen(computed.points[0]!);
      const b = transform.toScreen(computed.points[1]!);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = withAlpha(color, 0.65);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
      const anchor = transform.toScreen(computed.measurement.anchor);
      drawPill(ctx, computed.measurement.text, anchor.x, anchor.y - 18, theme);
    }

    if (shapeType === 'area' && computed.measurement) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      drawPill(ctx, `S = ${computed.measurement.text}`, anchor.x, anchor.y, theme);
    }

    if (shapeType === 'vectorOperation' && computed.measurement) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      drawPill(
        ctx,
        `${String(object.attrs.operation ?? 'value')} = ${computed.measurement.text}`,
        anchor.x,
        anchor.y - 16,
        theme,
      );
    }

    if (shapeType === 'polygon' && computed.measurement && object.style.label) {
      const anchor = transform.toScreen(computed.measurement.anchor);
      drawPill(ctx, computed.measurement.text, anchor.x, anchor.y, theme);
    }

    if (computed.point && object.style.label) {
      const screen = transform.toScreen(computed.point);
      drawLabel(ctx, object.name, screen.x + 10, screen.y - 12, theme);
    } else if (
      (shapeType === 'segment' ||
        shapeType === 'line' ||
        shapeType === 'circle' ||
        shapeType === 'circumcircle') &&
      object.style.label
    ) {
      if (computed.measurement) {
        const anchor = transform.toScreen(computed.measurement.anchor);
        drawPill(ctx, computed.measurement.text, anchor.x, anchor.y - 34, theme);
      } else if (computed.circle) {
        const top = transform.toScreen({
          x: computed.circle.center.x,
          y: computed.circle.center.y + computed.circle.radius,
        });
        drawPill(ctx, object.name, top.x, top.y - 14, theme);
      }
    } else if (computed.conic && object.style.label) {
      const center = transform.toScreen(computed.conic.center);
      drawPill(ctx, object.name, center.x, center.y - 16, theme);
    } else if (shapeType === 'vector' && computed.vector && object.style.label) {
      const midpoint = {
        x: (computed.vector.start.x + computed.vector.end.x) / 2,
        y: (computed.vector.start.y + computed.vector.end.y) / 2,
      };
      const screen = transform.toScreen(midpoint);
      drawPill(ctx, object.name, screen.x, screen.y - 16, theme);
    } else if (
      (shapeType === 'locus' || shapeType === 'trace') &&
      computed.paths?.[0]?.length &&
      object.style.label
    ) {
      const screen = transform.toScreen(computed.paths[0][0]!);
      drawPill(ctx, object.name, screen.x, screen.y - 14, theme);
    }

    if (active && !computed.point && !computed.text) {
      const marker = computed.measurement
        ? transform.toScreen(computed.measurement.anchor)
        : computed.points?.[0]
          ? transform.toScreen(computed.points[0])
          : null;
      if (marker) drawLabel(ctx, object.name, marker.x + 12, marker.y + 16, theme);
    }
  }

  if (input.preview) {
    drawPreview(ctx, transform, input.preview, theme);
  }
}

function drawObjectShape(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  object: GeometryObject,
  computed: GeometryComputed,
  theme: RenderTheme,
  halo: boolean,
  lineWidth = object.style.width,
  color = object.style.color,
): void {
  const stroke = color;
  const width = halo ? lineWidth + 7 : lineWidth;
  ctx.strokeStyle = stroke;
  ctx.fillStyle = withAlpha(color, object.style.fill ? 0.12 : 0);
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (object.type === 'vector' && computed.vector) {
    const { start, end } = computed.vector;
    const a = transform.toScreen(start);
    const b = transform.toScreen(end);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const head = halo ? 16 : 11;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(angle - 0.45) * head, b.y - Math.sin(angle - 0.45) * head);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(angle + 0.45) * head, b.y - Math.sin(angle + 0.45) * head);
    ctx.stroke();
    return;
  }

  if (computed.text) {
    const position = transform.toScreen(computed.text.position);
    ctx.font = `${computed.text.size}px "Inter Variable", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (halo) {
      ctx.strokeStyle = theme.halo;
      ctx.lineWidth = 4;
      ctx.strokeText(computed.text.content, position.x, position.y);
    } else {
      ctx.fillStyle = color;
      ctx.fillText(computed.text.content, position.x, position.y);
    }
    return;
  }

  if (computed.paths?.length) {
    ctx.lineWidth = halo ? lineWidth + 7 : Math.max(1, lineWidth - 0.4);
    for (const path of computed.paths) {
      if (path.length === 1) {
        const screen = transform.toScreen(path[0]!);
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, halo ? 6 : 2.2, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(color, halo ? 0.25 : 0.9);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      path.forEach((world, index) => {
        const screen = transform.toScreen(world);
        if (index === 0) ctx.moveTo(screen.x, screen.y);
        else ctx.lineTo(screen.x, screen.y);
      });
      ctx.stroke();
    }
    return;
  }

  if (
    object.type === 'point' ||
    object.type === 'midpoint' ||
    object.type === 'intersection' ||
    object.type === 'glider' ||
    object.type === 'reflection' ||
    object.type === 'translation'
  ) {
    if (!computed.point) return;
    const screen = transform.toScreen(computed.point);
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, halo ? 11 : 5.2, 0, Math.PI * 2);
    if (halo) {
      ctx.fillStyle = withAlpha(color, 0.18);
      ctx.fill();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = theme.pointStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    return;
  }

  if (object.type === 'segment' && computed.points && computed.points.length >= 2) {
    const a = transform.toScreen(computed.points[0]!);
    const b = transform.toScreen(computed.points[1]!);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    return;
  }

  if (object.type === 'polygon' && computed.points) {
    ctx.beginPath();
    computed.points.forEach((point, index) => {
      const screen = transform.toScreen(point);
      if (index === 0) ctx.moveTo(screen.x, screen.y);
      else ctx.lineTo(screen.x, screen.y);
    });
    ctx.closePath();
    if (object.style.fill) ctx.fill();
    ctx.stroke();
    return;
  }

  if ((object.type === 'circle' || object.type === 'circumcircle') && computed.circle) {
    const center = transform.toScreen(computed.circle.center);
    const radius = computed.circle.radius * transform.scaleX;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    if (object.style.fill) ctx.fill();
    ctx.stroke();
    return;
  }

  if (
    (object.type === 'arc' || object.type === 'sector' || object.type === 'circularSegment') &&
    computed.arc
  ) {
    const arc = computed.arc;
    const center = transform.toScreen(arc.center);
    const radius = arc.radius * transform.scaleX;
    const start = -arc.startAngle;
    const end = -arc.endAngle;
    const anticlockwise = arc.anticlockwise;
    ctx.beginPath();
    if (object.type === 'sector') {
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + Math.cos(start) * radius, center.y + Math.sin(start) * radius);
      ctx.arc(center.x, center.y, radius, start, end, anticlockwise);
      ctx.closePath();
      if (object.style.fill) ctx.fill();
      ctx.stroke();
    } else if (object.type === 'circularSegment') {
      ctx.arc(center.x, center.y, radius, start, end, anticlockwise);
      ctx.closePath();
      if (object.style.fill) ctx.fill();
      ctx.stroke();
    } else {
      ctx.arc(center.x, center.y, radius, start, end, anticlockwise);
      ctx.stroke();
    }
    return;
  }

  if (
    computed.conic &&
    (object.type === 'ellipse' || object.type === 'parabola' || object.type === 'hyperbola')
  ) {
    for (const branch of conicPolylines(computed.conic, transform)) {
      ctx.beginPath();
      branch.forEach((world, index) => {
        const screen = transform.toScreen(world);
        if (index === 0) ctx.moveTo(screen.x, screen.y);
        else ctx.lineTo(screen.x, screen.y);
      });
      if (object.type === 'ellipse' && object.style.fill) {
        ctx.closePath();
        ctx.fill();
      }
      ctx.stroke();
    }
    return;
  }

  if (computed.line) {
    const points = clipLine(
      transform,
      computed.line.point,
      computed.line.direction,
      computed.line.minT,
      computed.line.maxT,
    );
    if (points.length === 2) {
      ctx.beginPath();
      ctx.moveTo(points[0]!.x, points[0]!.y);
      ctx.lineTo(points[1]!.x, points[1]!.y);
      ctx.stroke();
    }
  }
}

function drawPreview(
  ctx: CanvasRenderingContext2D,
  transform: ViewportTransform,
  preview: GeometryPreview,
  theme: RenderTheme,
): void {
  if (preview.points.length === 0) return;
  const points = [...preview.points];
  if (preview.cursor && preview.tool !== 'polygon') points.push(preview.cursor);
  if (preview.tool === 'polygon' && preview.cursor) points.push(preview.cursor);
  const screen = points.map((point) => transform.toScreen(point));
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = withAlpha(theme.accent, 0.08);
  ctx.lineWidth = 1.8;

  if (preview.tool === 'circle' && screen.length >= 2) {
    const center = screen[0]!;
    const edge = screen[1]!;
    const radius = Math.hypot(edge.x - center.x, edge.y - center.y);
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  } else if (preview.tool === 'polygon' && screen.length >= 2) {
    ctx.beginPath();
    screen.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    if (preview.cursor) {
      const first = screen[0]!;
      ctx.lineTo(first.x, first.y);
    }
    ctx.stroke();
    if (screen.length >= 3) {
      ctx.fill();
    }
  } else if (preview.tool === 'perpendicularBisector' && screen.length >= 2) {
    const a = screen[0]!;
    const b = screen[1]!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const magnitude = Math.hypot(dx, dy) || 1;
    const nx = -dy / magnitude;
    const ny = dx / magnitude;
    const reach = Math.max(ctx.canvas.width, ctx.canvas.height) * 2;
    ctx.beginPath();
    ctx.moveTo(mid.x - nx * reach, mid.y - ny * reach);
    ctx.lineTo(mid.x + nx * reach, mid.y + ny * reach);
    ctx.stroke();
  } else if (preview.tool === 'circumcircle' && screen.length >= 3) {
    const circle = screenCircumcircle(screen);
    if (circle) {
      ctx.beginPath();
      ctx.arc(circle.center.x, circle.center.y, circle.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (
    (preview.tool === 'segment' ||
      preview.tool === 'line' ||
      preview.tool === 'ray' ||
      preview.tool === 'midpoint' ||
      preview.tool === 'distance' ||
      preview.tool === 'vector' ||
      preview.tool === 'perpendicular' ||
      preview.tool === 'parallel') &&
    screen.length >= 2
  ) {
    ctx.beginPath();
    ctx.moveTo(screen[0]!.x, screen[0]!.y);
    ctx.lineTo(screen[1]!.x, screen[1]!.y);
    ctx.stroke();
  } else if ((preview.tool === 'angle' || preview.tool === 'angleBisector') && screen.length >= 2) {
    ctx.beginPath();
    screen.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  } else if (preview.tool === 'point') {
    const point = screen[0]!;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const point of screen) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = theme.accent;
    ctx.fill();
  }
  ctx.restore();
}
