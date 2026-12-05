import type { ViewportState } from '../core/document/types';
import type { Point } from '../core/graph/types';

export interface ViewportTransform extends ViewportState {
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  toScreen: (point: Point) => Point;
  toWorld: (point: Point) => Point;
}

export function clampViewport(viewport: ViewportState): ViewportState {
  const xMin = Number.isFinite(viewport.xMin) ? viewport.xMin : -10;
  const xMax = Number.isFinite(viewport.xMax) ? viewport.xMax : 10;
  const yMin = Number.isFinite(viewport.yMin) ? viewport.yMin : -6;
  const yMax = Number.isFinite(viewport.yMax) ? viewport.yMax : 6;
  const safeXMin = Math.min(xMin, xMax - 1e-9);
  const safeYMin = Math.min(yMin, yMax - 1e-9);
  const xRange = Math.max(1e-9, Math.min(1e12, xMax - safeXMin));
  const yRange = Math.max(1e-9, Math.min(1e12, yMax - safeYMin));
  return { xMin: safeXMin, xMax: safeXMin + xRange, yMin: safeYMin, yMax: safeYMin + yRange };
}

export function createTransform(
  viewport: ViewportState,
  width: number,
  height: number,
): ViewportTransform {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const safe = clampViewport(viewport);
  const scaleX = safeWidth / (safe.xMax - safe.xMin);
  const scaleY = safeHeight / (safe.yMax - safe.yMin);
  return {
    ...safe,
    width: safeWidth,
    height: safeHeight,
    scaleX,
    scaleY,
    toScreen: (point) => ({
      x: (point.x - safe.xMin) * scaleX,
      y: (safe.yMax - point.y) * scaleY,
    }),
    toWorld: (point) => ({
      x: safe.xMin + point.x / scaleX,
      y: safe.yMax - point.y / scaleY,
    }),
  };
}

function containViewport(safe: ViewportState, width: number, height: number): ViewportState {
  const xRange = safe.xMax - safe.xMin;
  const yRange = safe.yMax - safe.yMin;
  const scale = Math.min(width / xRange, height / yRange);
  const centerX = (safe.xMin + safe.xMax) / 2;
  const centerY = (safe.yMin + safe.yMax) / 2;
  return clampViewport({
    xMin: centerX - width / (2 * scale),
    xMax: centerX + width / (2 * scale),
    yMin: centerY - height / (2 * scale),
    yMax: centerY + height / (2 * scale),
  });
}

export function normalizeViewport(
  viewport: ViewportState,
  width: number,
  height: number,
): ViewportState {
  if (width <= 0 || height <= 0) return clampViewport(viewport);
  const safe = clampViewport(viewport);
  if (height > width) {
    // Portrait screens keep the vertical range readable and derive the
    // horizontal range; otherwise the default 20×12 view collapses into a
    // very tall coordinate system with tiny curves.
    const yRange = safe.yMax - safe.yMin;
    const xRange = (yRange * width) / height;
    const centerX = (safe.xMin + safe.xMax) / 2;
    return clampViewport({
      xMin: centerX - xRange / 2,
      xMax: centerX + xRange / 2,
      yMin: safe.yMin,
      yMax: safe.yMax,
    });
  }
  return containViewport(safe, width, height);
}

export function normalizeViewportKeepX(
  viewport: ViewportState,
  width: number,
  height: number,
): ViewportState {
  if (width <= 0 || height <= 0) return clampViewport(viewport);
  return containViewport(clampViewport(viewport), width, height);
}

export function zoomViewport(
  viewport: ViewportState,
  factor: number,
  anchorWorld: Point,
  _width: number,
  _height: number,
): ViewportState {
  const safeFactor = Math.max(0.05, Math.min(20, factor));
  const safe = clampViewport(viewport);
  return clampViewport({
    xMin: anchorWorld.x - (anchorWorld.x - safe.xMin) * safeFactor,
    xMax: anchorWorld.x + (safe.xMax - anchorWorld.x) * safeFactor,
    yMin: anchorWorld.y - (anchorWorld.y - safe.yMin) * safeFactor,
    yMax: anchorWorld.y + (safe.yMax - anchorWorld.y) * safeFactor,
  });
}

export function panViewport(
  viewport: ViewportState,
  dxPixels: number,
  dyPixels: number,
  width: number,
  height: number,
): ViewportState {
  const safe = clampViewport(viewport);
  const worldDx = (dxPixels / Math.max(1, width)) * (safe.xMax - safe.xMin);
  const worldDy = (dyPixels / Math.max(1, height)) * (safe.yMax - safe.yMin);
  return clampViewport({
    xMin: safe.xMin - worldDx,
    xMax: safe.xMax - worldDx,
    yMin: safe.yMin + worldDy,
    yMax: safe.yMax + worldDy,
  });
}

export function zoomByFactor(
  viewport: ViewportState,
  factor: number,
  width: number,
  height: number,
): ViewportState {
  const center = {
    x: (viewport.xMin + viewport.xMax) / 2,
    y: (viewport.yMin + viewport.yMax) / 2,
  };
  return zoomViewport(viewport, factor, center, width, height);
}

export function fitViewportToPoints(
  points: Point[],
  width: number,
  height: number,
  padding = 0.15,
): ViewportState {
  if (points.length === 0) return { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
  let xMin = Number.POSITIVE_INFINITY;
  let xMax = Number.NEGATIVE_INFINITY;
  let yMin = Number.POSITIVE_INFINITY;
  let yMax = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    xMin = Math.min(xMin, point.x);
    xMax = Math.max(xMax, point.x);
    yMin = Math.min(yMin, point.y);
    yMax = Math.max(yMax, point.y);
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) {
    return { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
  }
  let xRange = Math.max(1e-6, xMax - xMin);
  let yRange = Math.max(1e-6, yMax - yMin);
  const padX = xRange * padding;
  const padY = yRange * padding;
  xRange += padX * 2;
  yRange += padY * 2;
  const cx = (xMin + xMax) / 2;
  const cy = (yMin + yMax) / 2;
  return normalizeViewport(
    { xMin: cx - xRange / 2, xMax: cx + xRange / 2, yMin: cy - yRange / 2, yMax: cy + yRange / 2 },
    width,
    height,
  );
}

export function niceStep(range: number, pixels: number, targetPixels = 80): number {
  const safeRange = Math.max(1e-12, range);
  const raw = (safeRange * targetPixels) / Math.max(1, pixels);
  const exponent = Math.floor(Math.log10(raw));
  const fraction = raw / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}

export function formatTick(value: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  if (Math.abs(value) < step / 1000) return '0';
  if (Math.abs(value) >= 1e6 || (Math.abs(value) < 1e-4 && value !== 0)) {
    return value.toExponential(1).replace('e+', 'e');
  }
  return value.toFixed(Math.min(6, decimals)).replace(/\.?0+$/, '');
}

export function screenDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
