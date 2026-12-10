import { describe, expect, it } from 'vitest';
import { countTriangles, meshesToObj, meshesToStl } from './export';

const triangle = {
  name: 'Triangle',
  positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
  indices: [0, 1, 2],
};

const second = {
  name: 'Second mesh',
  positions: [2, 0, 0, 3, 0, 0, 2, 1, 0],
  indices: [0, 1, 2],
};

describe('3D mesh export', () => {
  it('writes ASCII STL with a computed normal and vertices', () => {
    const stl = meshesToStl([triangle], 'Test model');
    expect(stl).toContain('solid Test_model');
    expect(stl).toContain('facet normal 0 0 1');
    expect(stl).toContain('vertex 0 0 0');
    expect(stl).toContain('vertex 1 0 0');
    expect(stl).toContain('vertex 0 1 0');
    expect(stl.trim().endsWith('endsolid Test_model')).toBe(true);
  });

  it('writes OBJ vertices and faces with group names and offsets', () => {
    const obj = meshesToObj([triangle, second], 'Test model');
    expect(obj).toContain('o Test_model');
    expect(obj).toContain('g Triangle');
    expect(obj).toContain('g Second_mesh');
    expect(obj.match(/^v /gm)).toHaveLength(6);
    expect(obj).toContain('f 1 2 3');
    expect(obj).toContain('f 4 5 6');
  });

  it('skips incomplete triangles and counts triangles', () => {
    const loose = { name: 'Loose', positions: [0, 0, 0], indices: [0, 1] };
    expect(meshesToStl([loose])).not.toContain('facet normal');
    expect(meshesToObj([loose])).not.toContain('f ');
    expect(countTriangles([triangle, second, loose])).toBe(2);
  });
});
