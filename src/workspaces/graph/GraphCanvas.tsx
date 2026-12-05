import { useEffect, useRef, useState } from 'react';
import type {
  AngleMode,
  GraphExpression,
  GridMode,
  ViewportState,
} from '../../core/document/types';
import type { DetectedExpression, AnalysisPoint, RegressionResult } from '../../core/graph/types';
import { formatNumber } from '../../core/math';
import { findNearestHit, drawGraphScene } from '../../render/graphScene';
import type { SceneHit } from '../../render/graphScene';
import { renderTheme } from '../../render/theme';
import {
  createTransform,
  normalizeViewport,
  panViewport,
  zoomByFactor,
  zoomViewport,
} from '../../render/viewport';
import { useCanvasSurface } from '../../components/useCanvasSurface';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';
import type { ThemeMode } from '../../core/document/types';

interface GraphCanvasProps {
  expressions: GraphExpression[];
  detected: Record<string, DetectedExpression>;
  viewport: ViewportState;
  params: Record<string, number>;
  angleMode: AngleMode;
  grid: GridMode;
  theme: ThemeMode;
  selectedId: string | null;
  data: Array<{ x: number; y: number }>;
  fit: RegressionResult | null;
  showResiduals: boolean;
  analysis: AnalysisPoint[];
  onViewportChange: (viewport: ViewportState, history?: boolean) => void;
  onSelect: (id: string | null) => void;
  onCursor: (point: { x: number; y: number } | null) => void;
}

interface PointerInfo {
  x: number;
  y: number;
}

function pointerPosition(event: React.PointerEvent<HTMLCanvasElement>): PointerInfo {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function GraphCanvas(props: GraphCanvasProps) {
  const t = useT();
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const hitsRef = useRef<SceneHit[]>([]);
  const pointersRef = useRef(new Map<number, PointerInfo>());
  const dragRef = useRef<{
    start: PointerInfo;
    viewport: ViewportState;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    distance: number;
    midpoint: PointerInfo;
    viewport: ViewportState;
  } | null>(null);
  const viewportRef = useRef(props.viewport);
  const { onViewportChange } = props;

  useEffect(() => {
    viewportRef.current = props.viewport;
  }, [props.viewport]);

  const theme = renderTheme(props.theme);
  const { ref, size } = useCanvasSurface(
    (ctx, width, height) => {
      hitsRef.current = drawGraphScene(ctx, {
        expressions: props.expressions,
        detected: props.detected,
        viewport: props.viewport,
        width,
        height,
        theme,
        params: props.params,
        angleMode: props.angleMode,
        grid: props.grid,
        selectedId: props.selectedId,
        hoveredId,
        cursor,
        data: props.data,
        fit: props.fit,
        showResiduals: props.showResiduals,
        analysis: props.analysis,
      }).hits;
    },
    [
      props.expressions,
      props.detected,
      props.viewport,
      props.params,
      props.angleMode,
      props.grid,
      props.theme,
      props.selectedId,
      props.data,
      props.fit,
      props.showResiduals,
      props.analysis,
      cursor,
      hoveredId,
    ],
  );

  useEffect(() => {
    if (size.width < 10 || size.height < 10) return;
    const normalized = normalizeViewport(props.viewport, size.width, size.height);
    const current = props.viewport;
    const changed =
      Math.abs(normalized.xMin - current.xMin) > 1e-6 ||
      Math.abs(normalized.xMax - current.xMax) > 1e-6 ||
      Math.abs(normalized.yMin - current.yMin) > 1e-6 ||
      Math.abs(normalized.yMax - current.yMax) > 1e-6;
    if (changed) onViewportChange(normalized, false);
  }, [props.viewport, size.width, size.height, onViewportChange]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const handler = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const transform = createTransform(viewportRef.current, size.width, size.height);
      const anchor = transform.toWorld(screen);
      const factor = Math.exp(event.deltaY * 0.0014);
      onViewportChange(
        zoomViewport(viewportRef.current, factor, anchor, size.width, size.height),
        false,
      );
    };
    canvas.addEventListener('wheel', handler, { passive: false });
    return () => canvas.removeEventListener('wheel', handler);
  }, [ref, size.width, size.height, onViewportChange]);

  const updateHover = (screen: PointerInfo) => {
    const hit = findNearestHit(hitsRef.current, screen, 10);
    setHoveredId(hit);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    const point = pointerPosition(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 1) {
      dragRef.current = { start: point, viewport: props.viewport, moved: false };
      setDragging(true);
    } else if (pointersRef.current.size === 2) {
      const points = [...pointersRef.current.values()];
      const first = points[0]!;
      const second = points[1]!;
      pinchRef.current = {
        distance: Math.hypot(first.x - second.x, first.y - second.y),
        midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
        viewport: props.viewport,
      };
      dragRef.current = null;
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = pointerPosition(event);
    const transform = createTransform(props.viewport, size.width, size.height);
    const world = transform.toWorld(point);
    setCursor(world);
    props.onCursor(world);

    if (!pointersRef.current.has(event.pointerId)) {
      updateHover(point);
      return;
    }
    pointersRef.current.set(event.pointerId, point);

    if (pointersRef.current.size >= 2 && pinchRef.current) {
      const points = [...pointersRef.current.values()];
      const first = points[0]!;
      const second = points[1]!;
      const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
      const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
      const snapshot = pinchRef.current;
      const snapshotTransform = createTransform(snapshot.viewport, size.width, size.height);
      const anchor = snapshotTransform.toWorld(snapshot.midpoint);
      const zoomed = zoomViewport(snapshot.viewport, snapshot.distance / distance, anchor, size.width, size.height);
      props.onViewportChange(
        panViewport(zoomed, midpoint.x - snapshot.midpoint.x, midpoint.y - snapshot.midpoint.y, size.width, size.height),
        false,
      );
      return;
    }

    if (dragRef.current) {
      const dx = point.x - dragRef.current.start.x;
      const dy = point.y - dragRef.current.start.y;
      if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        props.onViewportChange(
          panViewport(dragRef.current.viewport, dx, dy, size.width, size.height),
          false,
        );
      }
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      const drag = dragRef.current;
      if (drag && !drag.moved) {
        const hit = findNearestHit(hitsRef.current, pointerPosition(event), 10);
        props.onSelect(hit);
      }
      dragRef.current = null;
      setDragging(false);
    }
  };

  const handlePointerLeave = () => {
    if (pointersRef.current.size === 0) {
      setCursor(null);
      setHoveredId(null);
      props.onCursor(null);
    }
  };

  const zoom = (factor: number) => {
    props.onViewportChange(zoomByFactor(props.viewport, factor, size.width, size.height), false);
  };

  const reset = () => {
    props.onViewportChange(
      normalizeViewport({ xMin: -10, xMax: 10, yMin: -6.2, yMax: 6.2 }, size.width, size.height),
      true,
    );
  };

  return (
    <div className={`canvas-area ${dragging ? 'canvas-area--dragging' : 'canvas-area--pannable'}`}>
      <canvas
        ref={ref}
        tabIndex={0}
        aria-label={t('a11y.canvas')}
        onKeyDown={(event) => {
          const pan = (dx: number, dy: number) => {
            event.preventDefault();
            onViewportChange(panViewport(props.viewport, dx, dy, size.width, size.height), false);
          };
          if (event.key === 'ArrowLeft') pan(40, 0);
          else if (event.key === 'ArrowRight') pan(-40, 0);
          else if (event.key === 'ArrowUp') pan(0, 40);
          else if (event.key === 'ArrowDown') pan(0, -40);
          else if (event.key === '+' || event.key === '=') {
            event.preventDefault();
            props.onViewportChange(zoomByFactor(props.viewport, 0.8, size.width, size.height), false);
          } else if (event.key === '-' || event.key === '_') {
            event.preventDefault();
            props.onViewportChange(zoomByFactor(props.viewport, 1.25, size.width, size.height), false);
          } else if (event.key === '0') {
            event.preventDefault();
            props.onViewportChange(
              normalizeViewport({ xMin: -10, xMax: 10, yMin: -6.2, yMax: 6.2 }, size.width, size.height),
              true,
            );
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div className="canvas-badge canvas-hint">
        <span className="canvas-hint__dot" />
        <span>{t('graph.tip.select')}</span>
      </div>
      {cursor ? (
        <div className="canvas-coords" aria-live="off">
          <Icon name="target" size={11} />
          <span>
            x <strong>{formatNumber(cursor.x, 3)}</strong>
          </span>
          <span>
            y <strong>{formatNumber(cursor.y, 3)}</strong>
          </span>
        </div>
      ) : null}
      <div className="canvas-toolbar">
        <button className="btn btn--ghost" onClick={() => zoom(0.72)} title={t('graph.view.zoomIn')} aria-label={t('graph.view.zoomIn')}>
          <Icon name="zoomIn" size={16} />
        </button>
        <button className="btn btn--ghost" onClick={() => zoom(1 / 0.72)} title={t('graph.view.zoomOut')} aria-label={t('graph.view.zoomOut')}>
          <Icon name="zoomOut" size={16} />
        </button>
        <div className="canvas-toolbar__divider" />
        <button className="btn btn--ghost" onClick={reset} title={t('graph.view.reset')} aria-label={t('graph.view.reset')}>
          <Icon name="reset" size={16} />
        </button>
      </div>
    </div>
  );
}
