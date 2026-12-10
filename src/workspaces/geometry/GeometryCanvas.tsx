import { useEffect, useRef, useState } from 'react';
import type {
  GeometryBackgroundImage,
  GeometryObject,
  ThemeMode,
  ViewportState,
} from '../../core/document/types';
import type { GeometryComputed, Vec2 } from '../../core/geometry/types';
import type { GeometryTool } from '../../core/geometry/tools';
import { hitTest } from '../../core/geometry';
import { formatNumber } from '../../core/math';
import { drawGeometryScene } from '../../render/geometryScene';
import type { GeometryPreview } from '../../render/geometryScene';
import { renderTheme } from '../../render/theme';
import {
  createTransform,
  niceStep,
  normalizeViewportKeepX,
  panViewport,
  zoomByFactor,
  zoomViewport,
} from '../../render/viewport';
import { useCanvasSurface } from '../../components/useCanvasSurface';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';

interface GeometryCanvasProps {
  objects: GeometryObject[];
  computed: Record<string, GeometryComputed>;
  backgroundImage?: GeometryBackgroundImage | null;
  viewport: ViewportState;
  theme: ThemeMode;
  contrast?: boolean;
  presentation?: boolean;
  selectedId: string | null;
  tool: GeometryTool;
  showGrid: boolean;
  preview: GeometryPreview | null;
  ignoreHitId?: string | null;
  onClick: (world: Vec2, hitId: string | null) => void;
  onDragStart: () => void;
  onDragPoint: (id: string, point: Vec2) => void;
  onViewportChange: (viewport: ViewportState) => void;
  onCursor: (point: Vec2 | null) => void;
}

interface PointerInfo {
  x: number;
  y: number;
}

export function GeometryCanvas(props: GeometryCanvasProps) {
  const t = useT();
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [backgroundElement, setBackgroundElement] = useState<HTMLImageElement | null>(null);
  const pointersRef = useRef(new Map<number, PointerInfo>());
  const dragRef = useRef<{
    start: PointerInfo;
    viewport: ViewportState;
    moved: boolean;
    pointId: string | null;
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

  useEffect(() => {
    const source = props.backgroundImage?.dataUrl;
    if (!source) return;
    let cancelled = false;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      if (!cancelled) setBackgroundElement(image);
    };
    image.onerror = () => {
      if (!cancelled) setBackgroundElement(null);
    };
    image.src = source;
    return () => {
      cancelled = true;
    };
  }, [props.backgroundImage?.dataUrl]);

  const theme = renderTheme(props.theme, {
    contrast: props.contrast,
    presentation: props.presentation,
  });

  const { ref, size } = useCanvasSurface(
    (ctx, width, height) => {
      drawGeometryScene(ctx, {
        objects: props.objects,
        computed: props.computed,
        viewport: props.viewport,
        width,
        height,
        theme,
        selectedId: props.selectedId,
        hoveredId,
        preview: props.preview,
        showGrid: props.showGrid,
        background:
          props.backgroundImage && backgroundElement
            ? { image: backgroundElement, ...props.backgroundImage }
            : null,
      });
    },
    [
      props.objects,
      props.computed,
      props.backgroundImage,
      backgroundElement,
      props.viewport,
      props.theme,
      props.selectedId,
      props.showGrid,
      props.preview,
      hoveredId,
    ],
  );

  useEffect(() => {
    if (size.width < 10 || size.height < 10) return;
    const normalized = normalizeViewportKeepX(props.viewport, size.width, size.height);
    const current = props.viewport;
    const changed =
      Math.abs(normalized.xMin - current.xMin) > 1e-6 ||
      Math.abs(normalized.xMax - current.xMax) > 1e-6 ||
      Math.abs(normalized.yMin - current.yMin) > 1e-6 ||
      Math.abs(normalized.yMax - current.yMax) > 1e-6;
    if (changed) onViewportChange(normalized);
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
      onViewportChange(zoomViewport(viewportRef.current, factor, anchor, size.width, size.height));
    };
    canvas.addEventListener('wheel', handler, { passive: false });
    return () => canvas.removeEventListener('wheel', handler);
  }, [ref, size.width, size.height, onViewportChange]);

  const position = (event: React.PointerEvent<HTMLCanvasElement>): PointerInfo => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const worldAt = (screen: PointerInfo): Vec2 =>
    createTransform(props.viewport, size.width, size.height).toWorld(screen);

  const snap = (world: Vec2): Vec2 => {
    if (!props.showGrid) return world;
    const step = niceStep(props.viewport.xMax - props.viewport.xMin, size.width, 55) / 5;
    if (!Number.isFinite(step) || step <= 0) return world;
    return {
      x: Math.round(world.x / step) * step,
      y: Math.round(world.y / step) * step,
    };
  };

  const findHit = (screen: PointerInfo): string | null => {
    const transform = createTransform(props.viewport, size.width, size.height);
    const objects = props.ignoreHitId
      ? props.objects.filter((object) => object.id !== props.ignoreHitId)
      : props.objects;
    return hitTest(objects, props.computed, transform.toWorld(screen), 10 / transform.scaleX, {
      ignorePoints: props.tool === 'intersection' || props.tool === 'glider',
    });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    const point = position(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size === 2) {
      const points = [...pointersRef.current.values()];
      const first = points[0]!;
      const second = points[1]!;
      pinchRef.current = {
        distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
        midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
        viewport: props.viewport,
      };
      dragRef.current = null;
      return;
    }
    if (pointersRef.current.size !== 1) return;

    const hitId = findHit(point);
    const hitObject = props.objects.find((object) => object.id === hitId);
    const canDragPoint =
      props.tool === 'move' &&
      (hitObject?.type === 'point' ||
        hitObject?.type === 'glider' ||
        (hitObject?.type === 'text' && hitObject.attrs.dynamic !== true)) &&
      !hitObject.style.hidden;
    if (canDragPoint && hitId) {
      props.onDragStart();
      dragRef.current = { start: point, viewport: props.viewport, moved: false, pointId: hitId };
    } else {
      dragRef.current = { start: point, viewport: props.viewport, moved: false, pointId: null };
    }
    setDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = position(event);
    const world = worldAt(point);
    setCursor(world);
    props.onCursor(world);

    if (!pointersRef.current.has(event.pointerId)) {
      setHoveredId(findHit(point));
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
      const zoomed = zoomViewport(
        snapshot.viewport,
        snapshot.distance / distance,
        anchor,
        size.width,
        size.height,
      );
      props.onViewportChange(
        panViewport(
          zoomed,
          midpoint.x - snapshot.midpoint.x,
          midpoint.y - snapshot.midpoint.y,
          size.width,
          size.height,
        ),
      );
      return;
    }

    if (!dragRef.current) return;
    const dx = point.x - dragRef.current.start.x;
    const dy = point.y - dragRef.current.start.y;
    if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;

    if (dragRef.current.pointId) {
      props.onDragPoint(dragRef.current.pointId, snap(worldAt(point)));
    } else {
      props.onViewportChange(panViewport(dragRef.current.viewport, dx, dy, size.width, size.height));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = position(event);
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      const drag = dragRef.current;
      if (drag && !drag.moved) {
        props.onClick(snap(worldAt(point)), findHit(point));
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
    props.onViewportChange(zoomByFactor(props.viewport, factor, size.width, size.height));
  };

  const reset = () => {
    props.onViewportChange(
      normalizeViewportKeepX({ xMin: -8, xMax: 8, yMin: -5, yMax: 5 }, size.width, size.height),
    );
  };

  return (
    <div
      className={`canvas-area ${dragging ? 'canvas-area--dragging' : 'canvas-area--pannable'} ${
        props.tool === 'move' ? '' : 'canvas-area--construct'
      }`}
    >
      <canvas
        ref={ref}
        tabIndex={0}
        aria-label={t('a11y.canvas')}
        onKeyDown={(event) => {
          const pan = (dx: number, dy: number) => {
            event.preventDefault();
            onViewportChange(panViewport(props.viewport, dx, dy, size.width, size.height));
          };
          if (event.key === 'ArrowLeft') pan(40, 0);
          else if (event.key === 'ArrowRight') pan(-40, 0);
          else if (event.key === 'ArrowUp') pan(0, 40);
          else if (event.key === 'ArrowDown') pan(0, -40);
          else if (event.key === '+' || event.key === '=') {
            event.preventDefault();
            onViewportChange(zoomByFactor(props.viewport, 0.8, size.width, size.height));
          } else if (event.key === '-' || event.key === '_') {
            event.preventDefault();
            onViewportChange(zoomByFactor(props.viewport, 1.25, size.width, size.height));
          } else if (event.key === '0') {
            event.preventDefault();
            onViewportChange(
              normalizeViewportKeepX({ xMin: -8, xMax: 8, yMin: -5, yMax: 5 }, size.width, size.height),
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
      {cursor ? (
        <div className="canvas-coords">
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
        <button
          className="btn btn--ghost"
          onClick={() => zoom(0.72)}
          title={t('graph.view.zoomIn')}
          aria-label={t('graph.view.zoomIn')}
        >
          <Icon name="zoomIn" size={16} />
        </button>
        <button
          className="btn btn--ghost"
          onClick={() => zoom(1 / 0.72)}
          title={t('graph.view.zoomOut')}
          aria-label={t('graph.view.zoomOut')}
        >
          <Icon name="zoomOut" size={16} />
        </button>
        <div className="canvas-toolbar__divider" />
        <button
          className="btn btn--ghost"
          onClick={reset}
          title={t('graph.view.reset')}
          aria-label={t('graph.view.reset')}
        >
          <Icon name="reset" size={16} />
        </button>
      </div>
    </div>
  );
}
