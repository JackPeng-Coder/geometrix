import { describe, expect, it } from 'vitest';
import { runGeometryScript } from './script';

describe('geometry command script', () => {
  it('builds points, shapes, styles, text, title, and graph expressions', () => {
    const result = runGeometryScript(
      [
        '# a small worksheet',
        'point A 0 0',
        'point B 4 0',
        'segment s A B',
        'circle c A B',
        'midpoint M A B',
        'vector v A B',
        'polygon P A B M',
        'text T 0 2 "Hello world"',
        'color s #2D5DA8',
        'hide c',
        'rename M Mid',
        'title Scripted worksheet',
        'graph y = sin(x)',
      ].join('\n'),
      [],
    );
    expect(result.ok, JSON.stringify(result.error)).toBe(true);
    expect(result.changes).toBe(13);
    expect(result.title).toBe('Scripted worksheet');
    expect(result.graphSources).toEqual(['y = sin(x)']);
    expect(result.objects.map((object) => object.name)).toEqual(['A', 'B', 's', 'c', 'Mid', 'v', 'P', 'T']);
    const segment = result.objects.find((object) => object.name === 's')!;
    const a = result.objects.find((object) => object.name === 'A')!;
    const b = result.objects.find((object) => object.name === 'B')!;
    expect(segment.parents).toEqual([a.id, b.id]);
    expect(segment.style.color).toBe('#2D5DA8');
    expect(result.objects.find((object) => object.name === 'c')?.style.hidden).toBe(true);
    expect(result.objects.find((object) => object.name === 'T')?.attrs).toMatchObject({
      x: 0,
      y: 2,
      text: 'Hello world',
    });
  });

  it('moves free points and deletes descendants', () => {
    const built = runGeometryScript(
      ['point A 0 0', 'point B 4 0', 'segment s A B', 'midpoint M A B', 'point C 9 9'].join('\n'),
      [],
    );
    expect(built.ok).toBe(true);
    const moved = runGeometryScript('move A 2 3', built.objects);
    expect(moved.objects.find((object) => object.name === 'A')?.attrs).toMatchObject({ x: 2, y: 3 });
    const deleted = runGeometryScript('delete A', built.objects);
    expect(deleted.objects.map((object) => object.name)).toEqual(['B', 'C']);

    const derived = runGeometryScript('move M 1 1', built.objects);
    expect(derived.ok).toBe(false);
    expect(derived.error?.message).toContain('free points');
  });

  it('fails transactionally on bad references, duplicates, and invalid numbers', () => {
    const scripts = [
      ['point A 0 0', 'segment s A Missing'],
      ['point A 0 0', 'point A 1 1'],
      ['point A nope 0'],
      ['segment s A B'],
      ['delete A'],
      ['point A 0 0', 'graph sin('],
      ['point A 0 0', 'unknown A'],
      ['text T 0 0 "unterminated'],
    ];
    for (const lines of scripts) {
      const result = runGeometryScript(lines.join('\n'), []);
      expect(result.ok).toBe(false);
      expect(result.error?.line).toBeGreaterThan(0);
      expect(result.objects).toHaveLength(0);
    }
  });

  it('clears the script working set', () => {
    const built = runGeometryScript(['point A 0 0', 'point B 1 0', 'segment s A B'].join('\n'), []);
    const cleared = runGeometryScript('clear', built.objects);
    expect(cleared.ok).toBe(true);
    expect(cleared.objects).toHaveLength(0);
  });

  it('rejects invalid color values and polygon arity', () => {
    expect(runGeometryScript('point A 0 0\ncolor A red', []).ok).toBe(false);
    expect(runGeometryScript('point A 0 0\npoint B 1 0\npolygon P A B', []).ok).toBe(false);
  });
});
