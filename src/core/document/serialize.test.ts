import { describe, expect, it } from 'vitest';
import { createDefaultDocument, createGraphExpression } from './defaults';
import { deserializeDocument, normalizeDocument, serializeDocument } from './serialize';

describe('document serialization', () => {
  it('round-trips a document without losing expressions or settings', () => {
    const doc = createDefaultDocument('zh');
    doc.title = 'Circles and waves';
    doc.settings.theme = 'dark';
    doc.settings.presentation = true;
    doc.settings.highContrast = true;
    doc.graph.expressions.push(createGraphExpression('y = cos(x)', 3));

    const restored = deserializeDocument(serializeDocument(doc));

    expect(restored.title).toBe('Circles and waves');
    expect(restored.settings.theme).toBe('dark');
    expect(restored.settings.language).toBe('zh');
    expect(restored.settings.presentation).toBe(true);
    expect(restored.settings.highContrast).toBe(true);
    expect(restored.graph.expressions.map((e) => e.source)).toEqual([
      'y = sin(x)',
      'x^2 + y^2 = 9',
      'y = cos(x)',
    ]);
  });

  it('rejects unknown versions and non-objects', () => {
    expect(() => normalizeDocument({ version: 99 })).toThrow(/version/i);
    expect(() => normalizeDocument(null)).toThrow(/JSON object/i);
    expect(() => deserializeDocument('{oops')).toThrow(/valid JSON/i);
  });

  it('drops unknown fields and clamps hostile values', () => {
    const doc = normalizeDocument({
      version: 1,
      title: 'x'.repeat(300),
      evil: '<script>',
      graph: {
        expressions: [{ source: 'y=x', color: 'javascript:alert(1)', hidden: 'yes' }],
        viewport: { xMin: 5, xMax: -5, yMin: 0, yMax: 1 },
        grid: 'weird',
      },
      three: { resolution: 100000, opacity: -10 },
    });

    expect(doc.title.length).toBe(120);
    expect(doc).not.toHaveProperty('evil');
    expect(doc.graph.expressions[0]?.color).toMatch(/^#/);
    expect(doc.graph.viewport.xMin).toBeLessThan(doc.graph.viewport.xMax);
    expect(doc.three.resolution).toBe(160);
    expect(doc.three.opacity).toBe(0.05);
    expect(doc.graph.grid).toBe('cartesian');
  });

  it('round-trips 3D geometry objects and transforms', () => {
    const doc = normalizeDocument({
      version: 1,
      three: {
        objects: [
          {
            id: 'p1',
            type: 'point',
            name: 'P1',
            color: '#2D5DA8',
            hidden: false,
            points: [[1, 2, 3]],
          },
          {
            id: 'poly1',
            type: 'polygon',
            name: 'poly1',
            color: '#6F7F3F',
            hidden: false,
            points: [
              [0, 0, 0],
              [2, 0, 0],
              [0, 0, 2],
            ],
          },
          {
            id: 'bad',
            type: 'segment',
            name: 's',
            points: [[0, 0, 0]],
          },
        ],
        transform: { translate: [1, 2, 3], rotate: [0, 45, 90], scale: 2 },
      },
    });

    expect(doc.three.objects.map((object) => object.type)).toEqual(['point', 'polygon']);
    expect(doc.three.objects[1]?.points).toHaveLength(3);
    expect(doc.three.transform).toEqual({
      translate: [1, 2, 3],
      rotate: [0, 45, 90],
      scale: 2,
    });
  });

  it('round-trips 3D animation settings and curve traces', () => {
    const doc = normalizeDocument({
      version: 1,
      three: {
        animation: { duration: 12, speed: 2.5, loop: false },
        curves: [
          {
            id: 'curve1',
            source: '(cos(t), sin(t), time)',
            color: '#2D5DA8',
            hidden: false,
            tMin: 0,
            tMax: Math.PI * 2,
            trace: true,
          },
        ],
      },
    });
    expect(doc.three.animation).toEqual({ duration: 12, speed: 2.5, loop: false });
    expect(doc.three.curves[0]?.trace).toBe(true);
    expect(doc.three.curves[0]?.source).toContain('time');

    const clamped = normalizeDocument({
      version: 1,
      three: { animation: { duration: 1000, speed: 0, loop: 'yes' } },
    });
    expect(clamped.three.animation).toEqual({ duration: 60, speed: 0.1, loop: true });
  });

  it('round-trips parametric surfaces with clamped ranges', () => {
    const doc = normalizeDocument({
      version: 1,
      three: {
        parametricSurfaces: [
          {
            id: 'ps1',
            source: '((2 + cos(v)) cos(u), (2 + cos(v)) sin(u), sin(v))',
            color: '#1F8A8A',
            hidden: false,
            uMin: 0,
            uMax: Math.PI * 2,
            vMin: 0,
            vMax: Math.PI * 2,
          },
          {
            id: 'ps2',
            source: '(u, v, u + v)',
            uMin: 3,
            uMax: 2,
            vMin: 5,
            vMax: 5,
          },
        ],
      },
    });
    expect(doc.three.parametricSurfaces).toHaveLength(2);
    expect(doc.three.parametricSurfaces[0]?.source).toContain('cos(v)');
    expect(doc.three.parametricSurfaces[0]?.uMax).toBeCloseTo(Math.PI * 2);
    const clamped = doc.three.parametricSurfaces[1]!;
    expect(clamped.uMax - clamped.uMin).toBeGreaterThan(0);
    expect(clamped.vMax - clamped.vMin).toBeGreaterThan(0);
    expect(clamped.color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('round-trips implicit surfaces with domains', () => {
    const doc = normalizeDocument({
      version: 1,
      three: {
        implicitSurfaces: [
          {
            id: 'imp1',
            source: 'F(x,y,z) = x^2 + y^2 + z^2 - 4',
            color: '#9B4F96',
            hidden: false,
            xMin: -3,
            xMax: 3,
            yMin: -3,
            yMax: 3,
            zMin: -3,
            zMax: 3,
          },
          {
            id: 'imp2',
            source: 'x + y + z',
            xMin: 2,
            xMax: 1,
            yMin: 0,
            yMax: 0,
            zMin: 5,
            zMax: 5,
          },
        ],
      },
    });
    expect(doc.three.implicitSurfaces).toHaveLength(2);
    expect(doc.three.implicitSurfaces[0]?.source).toContain('z^2 - 4');
    expect(doc.three.implicitSurfaces[0]?.xMin).toBe(-3);
    const clamped = doc.three.implicitSurfaces[1]!;
    expect(clamped.xMax - clamped.xMin).toBeGreaterThan(0);
    expect(clamped.yMax - clamped.yMin).toBeGreaterThan(0);
    expect(clamped.zMax - clamped.zMin).toBeGreaterThan(0);
  });

  it('round-trips geometry background images and clamps controls', () => {
    const doc = normalizeDocument({
      version: 1,
      geometry: {
        backgroundImage: {
          dataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
          x: 2,
          y: -1,
          width: 12,
          height: 8,
          opacity: 0.4,
        },
      },
    });
    expect(doc.geometry.backgroundImage).toMatchObject({
      x: 2,
      y: -1,
      width: 12,
      height: 8,
      opacity: 0.4,
    });

    const clamped = normalizeDocument({
      version: 1,
      geometry: {
        backgroundImage: {
          dataUrl: 'javascript:alert(1)',
          width: 999,
        },
      },
    });
    expect(clamped.geometry.backgroundImage).toBeNull();
  });

  it('round-trips geometry macros and drops invalid inputs', () => {
    const style = { color: '#2D5DA8', hidden: false, label: true, fill: false, width: 2 };
    const doc = normalizeDocument({
      version: 1,
      geometry: {
        macros: [
          {
            id: 'macro1',
            name: 'Midpoint',
            uses: 3,
            inputs: ['a', 'b', 'missing'],
            objects: [
              { id: 'a', type: 'point', name: 'A', parents: [], attrs: { x: 0, y: 0 }, style },
              { id: 'b', type: 'point', name: 'B', parents: [], attrs: { x: 4, y: 0 }, style },
              {
                id: 'm',
                type: 'midpoint',
                name: 'M',
                parents: ['a', 'b'],
                attrs: {},
                style,
              },
            ],
          },
        ],
      },
    });
    expect(doc.geometry.macros).toHaveLength(1);
    expect(doc.geometry.macros[0]?.inputs).toEqual(['a', 'b']);
    expect(doc.geometry.macros[0]?.uses).toBe(3);
    expect(doc.geometry.macros[0]?.objects).toHaveLength(3);
  });

  it('round-trips CAS history steps', () => {
    const doc = normalizeDocument({
      version: 1,
      cas: {
        history: [
          {
            id: 'cas_1',
            operation: 'system',
            input: 'x + y = 3, x - y = 1',
            output: '{x = 2, y = 1}',
            latex: '\\begin{cases} x = 2 \\\\ y = 1 \\end{cases}',
            steps: ['Write the system.', 'Solve.', 'Solution.'],
            ok: true,
            time: 1,
          },
        ],
      },
    });
    expect(doc.cas.history[0]?.steps).toEqual(['Write the system.', 'Solve.', 'Solution.']);
  });

  it('prunes geometry parents that do not exist', () => {
    const doc = normalizeDocument({
      version: 1,
      geometry: {
        objects: [
          { id: 'p1', type: 'point', name: 'A', parents: [], attrs: { x: 0, y: 0 } },
          { id: 's1', type: 'segment', name: 'AB', parents: ['p1', 'missing'], attrs: {} },
        ],
      },
    });

    expect(doc.geometry.objects).toHaveLength(2);
    expect(doc.geometry.objects[1]?.parents).toEqual(['p1']);
  });

  it('round-trips sketchpad geometry types and glider parameters', () => {
    const doc = normalizeDocument({
      version: 1,
      geometry: {
        objects: [
          { id: 'a', type: 'point', name: 'A', parents: [], attrs: { x: 0, y: 0 } },
          { id: 'b', type: 'point', name: 'B', parents: [], attrs: { x: 4, y: 0 } },
          { id: 's', type: 'segment', name: 's', parents: ['a', 'b'], attrs: {} },
          { id: 'g', type: 'glider', name: 'G', parents: ['s'], attrs: { t: 0.5 } },
          {
            id: 'pb',
            type: 'perpendicularBisector',
            name: 'm',
            parents: ['a', 'b'],
            attrs: {},
          },
          { id: 'ab', type: 'angleBisector', name: 'n', parents: ['b', 'a', 'b'], attrs: {} },
          { id: 'cc', type: 'circumcircle', name: 'k', parents: ['a', 'b', 'a'], attrs: {} },
          { id: 'el', type: 'ellipse', name: 'e', parents: ['a', 'b', 'a'], attrs: {} },
          { id: 'pa', type: 'parabola', name: 'p', parents: ['a', 'b'], attrs: {} },
          { id: 'hy', type: 'hyperbola', name: 'h', parents: ['a', 'b', 'a'], attrs: {} },
          { id: 'cs', type: 'circularSegment', name: 'q', parents: ['a', 'b', 'a'], attrs: {} },
          { id: 'v', type: 'vector', name: 'v', parents: ['a', 'b'], attrs: {} },
          {
            id: 'vo',
            type: 'vectorOperation',
            name: 'vo',
            parents: ['v', 'v'],
            attrs: { operation: 'dot' },
          },
          {
            id: 'vs',
            type: 'vectorOperation',
            name: 'vs',
            parents: ['v'],
            attrs: { operation: 'scale', factor: 2 },
          },
          { id: 'tr', type: 'translation', name: 'Q', parents: ['a', 'v'], attrs: {} },
          { id: 'rot', type: 'rotation', name: 'R', parents: ['a', 'b'], attrs: { angle: 1.5 } },
          { id: 'dil', type: 'dilation', name: 'D', parents: ['a', 'b'], attrs: { factor: 2.5 } },
          { id: 'lo', type: 'locus', name: 'lo', parents: ['a', 'g'], attrs: {} },
          { id: 'tc', type: 'trace', name: 'tc', parents: ['a'], attrs: { path: '0,0;1,1' } },
          {
            id: 'tx',
            type: 'text',
            name: 'tx',
            parents: [],
            attrs: { x: 1, y: 2, text: 'Hello', size: 16 },
          },
          { id: 'dt', type: 'text', name: 'dt', parents: ['s'], attrs: { dynamic: true } },
          { id: 'r', type: 'reflection', name: 'P', parents: ['g', 's'], attrs: {} },
        ],
      },
    });
    const restored = deserializeDocument(serializeDocument(doc));

    expect(restored.geometry.objects.map((object) => object.type)).toEqual([
      'point',
      'point',
      'segment',
      'glider',
      'perpendicularBisector',
      'angleBisector',
      'circumcircle',
      'ellipse',
      'parabola',
      'hyperbola',
      'circularSegment',
      'vector',
      'vectorOperation',
      'vectorOperation',
      'translation',
      'rotation',
      'dilation',
      'locus',
      'trace',
      'text',
      'text',
      'reflection',
    ]);
    expect(restored.geometry.objects.find((object) => object.id === 'g')?.attrs.t).toBe(0.5);
    expect(restored.geometry.objects.find((object) => object.id === 'rot')?.attrs.angle).toBe(1.5);
    expect(restored.geometry.objects.find((object) => object.id === 'dil')?.attrs.factor).toBe(2.5);
    expect(restored.geometry.objects.find((object) => object.id === 'tc')?.attrs.path).toBe('0,0;1,1');
    expect(restored.geometry.objects.find((object) => object.id === 'vo')?.attrs.operation).toBe('dot');
    expect(restored.geometry.objects.find((object) => object.id === 'vs')?.attrs.factor).toBe(2);
    expect(restored.geometry.objects.find((object) => object.id === 'tx')?.attrs).toMatchObject({
      text: 'Hello',
      x: 1,
      y: 2,
      size: 16,
    });
  });
});
