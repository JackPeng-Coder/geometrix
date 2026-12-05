import { describe, expect, it } from 'vitest';
import {
  createTransform,
  niceStep,
  normalizeViewport,
  panViewport,
  zoomViewport,
} from './viewport';

const viewport = { xMin: -10, xMax: 10, yMin: -5, yMax: 5 };

describe('viewport transforms', () => {
  it('round-trips world and screen coordinates', () => {
    const transform = createTransform(viewport, 800, 400);
    const screen = transform.toScreen({ x: 2, y: 1 });
    expect(screen.x).toBeCloseTo(480);
    expect(screen.y).toBeCloseTo(160);
    const world = transform.toWorld(screen);
    expect(world.x).toBeCloseTo(2);
    expect(world.y).toBeCloseTo(1);
  });

  it('keeps the anchor under the cursor while zooming', () => {
    const anchor = { x: 3, y: -2 };
    const transform = createTransform(viewport, 800, 400);
    const screen = transform.toScreen(anchor);
    const zoomed = zoomViewport(viewport, 0.5, anchor, 800, 400);
    const zoomedTransform = createTransform(zoomed, 800, 400);
    const world = zoomedTransform.toWorld(screen);
    expect(world.x).toBeCloseTo(anchor.x, 6);
    expect(world.y).toBeCloseTo(anchor.y, 6);
  });

  it('pans in screen space and preserves equal scales', () => {
    const panned = panViewport(viewport, 80, -40, 800, 400);
    expect(panned.xMin).toBeCloseTo(-12);
    expect(panned.yMin).toBeCloseTo(-6);
    const normalized = normalizeViewport({ xMin: 0, xMax: 10, yMin: 0, yMax: 10 }, 1000, 500);
    expect((normalized.xMax - normalized.xMin) / 1000).toBeCloseTo(
      (normalized.yMax - normalized.yMin) / 500,
      8,
    );
  });

  it('keeps the whole requested range visible when fitting a wide plot', () => {
    const contained = normalizeViewport({ xMin: -1, xMax: 6, yMin: -1, yMax: 13 }, 1000, 500);
    expect(contained.yMin).toBeLessThanOrEqual(-1);
    expect(contained.yMax).toBeGreaterThanOrEqual(13);
    expect((contained.xMax - contained.xMin) / 1000).toBeCloseTo(
      (contained.yMax - contained.yMin) / 500,
      8,
    );
  });

  it('chooses readable grid steps', () => {
    expect(niceStep(20, 800)).toBe(2);
    expect(niceStep(2, 800)).toBe(0.2);
    expect(niceStep(2000, 800)).toBe(200);
    expect([0.1, 0.2, 0.5, 1, 2, 5, 10]).toContain(niceStep(10, 800));
  });
});
