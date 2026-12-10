import type { GeometryMacro, GeometryObject } from '../document/types';

const MAX_OBJECTS = 80;

function cloneObject(object: GeometryObject): GeometryObject {
  return {
    ...object,
    parents: [...object.parents],
    attrs: { ...object.attrs },
    style: { ...object.style },
  };
}

/** Records the selected object plus every ancestor as a reusable construction. */
export function recordGeometryMacro(
  id: string,
  name: string,
  objects: GeometryObject[],
  selectedId: string,
): GeometryMacro | null {
  const byId = new Map(objects.map((object) => [object.id, object]));
  if (!byId.has(selectedId)) return null;
  const needed = new Set<string>();
  const visit = (objectId: string) => {
    if (needed.has(objectId)) return;
    const object = byId.get(objectId);
    if (!object) return;
    needed.add(objectId);
    object.parents.forEach(visit);
  };
  visit(selectedId);
  if (needed.size > MAX_OBJECTS) return null;
  const recipe = objects.filter((object) => needed.has(object.id)).map(cloneObject);
  const inputs = recipe
    .filter((object) => object.type === 'point' && object.parents.length === 0)
    .map((object) => object.id);
  if (!inputs.length) return null;
  return {
    id,
    name: name.trim().slice(0, 40) || 'Tool',
    uses: 0,
    inputs,
    objects: recipe,
  };
}

function uniqueName(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (used.has(`${base}${index}`)) index += 1;
  const name = `${base}${index}`;
  used.add(name);
  return name;
}

/**
 * Stamps a recorded construction at a translation offset, remapping every id
 * and parent link so the copy is independent of the original.
 */
export function instantiateGeometryMacro(
  macro: GeometryMacro,
  offset: { x: number; y: number },
  makeId: (prefix: string) => string,
  existingNames: Iterable<string> = [],
): GeometryObject[] {
  const used = new Set(existingNames);
  const idMap = new Map<string, string>();
  for (const object of macro.objects) {
    idMap.set(object.id, makeId('macro'));
  }
  return macro.objects.map((source) => {
    const object = cloneObject(source);
    object.id = idMap.get(source.id)!;
    object.name = uniqueName(source.name, used);
    object.parents = source.parents
      .map((parent) => idMap.get(parent))
      .filter((parent): parent is string => Boolean(parent));
    object.attrs = { ...source.attrs };
    if (object.type === 'point' && object.parents.length === 0) {
      object.attrs.x = Number(source.attrs.x ?? 0) + offset.x;
      object.attrs.y = Number(source.attrs.y ?? 0) + offset.y;
    }
    return object;
  });
}
