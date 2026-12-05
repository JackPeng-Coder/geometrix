import { describe, expect, it } from 'vitest';
import { createDefaultDocument, createGraphExpression } from './defaults';
import { deserializeDocument, normalizeDocument, serializeDocument } from './serialize';

describe('document serialization', () => {
  it('round-trips a document without losing expressions or settings', () => {
    const doc = createDefaultDocument('zh');
    doc.title = 'Circles and waves';
    doc.settings.theme = 'dark';
    doc.graph.expressions.push(createGraphExpression('y = cos(x)', 3));

    const restored = deserializeDocument(serializeDocument(doc));

    expect(restored.title).toBe('Circles and waves');
    expect(restored.settings.theme).toBe('dark');
    expect(restored.settings.language).toBe('zh');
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
});
