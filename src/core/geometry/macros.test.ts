import { describe, expect, it } from 'vitest';
import type { GeometryObject } from '../document/types';
import { instantiateGeometryMacro, recordGeometryMacro } from './macros';

const style = { color: '#2D5DA8', hidden: false, label: true, fill: false, width: 2 };

function point(id: string, name: string, x: number, y: number): GeometryObject {
  return { id, type: 'point', name, parents: [], attrs: { x, y }, style };
}

const objects: GeometryObject[] = [
  point('a', 'A', 0, 0),
  point('b', 'B', 4, 0),
  {
    id: 's',
    type: 'segment',
    name: 's',
    parents: ['a', 'b'],
    attrs: {},
    style,
  },
  {
    id: 'm',
    type: 'midpoint',
    name: 'M',
    parents: ['s'],
    attrs: {},
    style,
  },
  {
    id: 'free',
    type: 'point',
    name: 'C',
    parents: [],
    attrs: { x: 9, y: 9 },
    style,
  },
];

describe('geometry macros', () => {
  it('records the selected object and its ancestors only', () => {
    const macro = recordGeometryMacro('tool1', 'Midpoint tool', objects, 'm');
    expect(macro).not.toBeNull();
    expect(macro?.objects.map((object) => object.id)).toEqual(['a', 'b', 's', 'm']);
    expect(macro?.inputs).toEqual(['a', 'b']);
  });

  it('rejects missing objects and recipes without free points', () => {
    expect(recordGeometryMacro('x', 'Missing', objects, 'nope')).toBeNull();
    const noFreePoints: GeometryObject[] = [
      { id: 'm', type: 'midpoint', name: 'M', parents: ['missing'], attrs: {}, style },
    ];
    expect(recordGeometryMacro('x', 'No inputs', noFreePoints, 'm')).toBeNull();
  });

  it('stamps a translated, fully remapped copy', () => {
    const macro = recordGeometryMacro('tool1', 'Midpoint tool', objects, 'm')!;
    let next = 0;
    const clones = instantiateGeometryMacro(
      macro,
      { x: 10, y: 5 },
      (prefix) => `${prefix}_${(next += 1)}`,
      objects.map((object) => object.name),
    );
    expect(clones).toHaveLength(4);
    expect(clones.map((object) => object.id)).toEqual(['macro_1', 'macro_2', 'macro_3', 'macro_4']);
    expect(clones[0]?.attrs).toMatchObject({ x: 10, y: 5 });
    expect(clones[1]?.attrs).toMatchObject({ x: 14, y: 5 });
    expect(clones[2]?.parents).toEqual(['macro_1', 'macro_2']);
    expect(clones[3]?.parents).toEqual(['macro_3']);
    expect(clones.every((object) => !object.parents.includes('a'))).toBe(true);
    expect(new Set(clones.map((object) => object.name)).size).toBe(4);
    expect(clones[3]?.name).not.toBe('M');
  });
});
