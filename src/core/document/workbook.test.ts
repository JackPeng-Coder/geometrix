import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from './defaults';
import {
  createGeometryWorkbook,
  mergeGeometryWorkbook,
  parseGeometryWorkbook,
  serializeGeometryWorkbook,
} from './workbook';

describe('geometry workbook', () => {
  it('round-trips objects and macros with a title', () => {
    const doc = createDefaultDocument('en');
    doc.title = 'Worksheet';
    const workbook = createGeometryWorkbook(doc);
    expect(workbook.version).toBe(1);
    expect(workbook.objects).toHaveLength(8);
    expect(workbook.objects[0]?.type).toBe('point');

    const parsed = parseGeometryWorkbook(serializeGeometryWorkbook(doc));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.workbook.title).toBe('Worksheet');
      expect(parsed.workbook.objects).toHaveLength(8);
    }
  });

  it('rejects invalid JSON, missing objects, and empty geometry', () => {
    expect(parseGeometryWorkbook('{')).toMatchObject({ ok: false });
    expect(parseGeometryWorkbook('{"version":1}')).toMatchObject({ ok: false });
    expect(parseGeometryWorkbook('{"objects":[]}')).toMatchObject({ ok: false });
    expect(parseGeometryWorkbook('{"objects":[{"type":"bogus"}]}')).toMatchObject({ ok: false });
  });

  it('merges copies with fresh ids, remapped parents, and unique names', () => {
    const doc = createDefaultDocument('en');
    const workbook = createGeometryWorkbook(doc);
    const makeId = (() => {
      let counter = 0;
      return (prefix: string) => `${prefix}_import_${(counter += 1)}`;
    })();
    const merged = mergeGeometryWorkbook(doc, workbook, makeId);
    expect(merged.objects).toHaveLength(8);
    expect(merged.objects.every((object) => object.id.startsWith('object_import_'))).toBe(true);
    const segment = merged.objects.find((object) => object.type === 'segment')!;
    expect(segment.parents.every((parent) => parent.startsWith('object_import_'))).toBe(true);
    expect(new Set(merged.objects.map((object) => object.name)).size).toBe(8);
    expect(merged.objects.find((object) => object.name === 'A2')?.type).toBe('point');
  });

  it('remaps macro recipes and inputs independently', () => {
    const doc = createDefaultDocument('en');
    const source = doc.geometry.objects.find((object) => object.type === 'midpoint')!;
    doc.geometry.macros.push({
      id: 'macro_source',
      name: 'Tool',
      uses: 4,
      inputs: source.parents,
      objects: doc.geometry.objects.filter(
        (object) => source.parents.includes(object.id) || object.id === source.id,
      ),
    });
    const workbook = createGeometryWorkbook(doc);
    const merged = mergeGeometryWorkbook(
      doc,
      workbook,
      (
        (n) => (prefix: string) =>
          `${prefix}_${(n += 1)}`
      )(0),
    );
    const macro = merged.macros[0]!;
    expect(macro.uses).toBe(0);
    expect(macro.name).toBe('Tool2');
    expect(macro.objects).toHaveLength(3);
    expect(macro.inputs).toHaveLength(2);
    for (const input of macro.inputs) {
      expect(macro.objects.some((object) => object.id === input)).toBe(true);
    }
  });
});
