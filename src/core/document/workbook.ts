import type { GeometrixDocument, GeometryMacro, GeometryObject } from './types';
import { normalizeDocument } from './serialize';

export interface GeometryWorkbook {
  version: 1;
  title: string;
  objects: GeometryObject[];
  macros: GeometryMacro[];
}

export interface GeometryWorkbookImport {
  workbook: GeometryWorkbook;
  objects: GeometryObject[];
  macros: GeometryMacro[];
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

function cloneObject(object: GeometryObject): GeometryObject {
  return {
    ...object,
    parents: [...object.parents],
    attrs: { ...object.attrs },
    style: { ...object.style },
  };
}

export function createGeometryWorkbook(doc: GeometrixDocument): GeometryWorkbook {
  return {
    version: 1,
    title: doc.title,
    objects: doc.geometry.objects.map(cloneObject),
    macros: doc.geometry.macros.map((macro) => ({
      ...macro,
      inputs: [...macro.inputs],
      objects: macro.objects.map(cloneObject),
    })),
  };
}

export function serializeGeometryWorkbook(doc: GeometrixDocument): string {
  return JSON.stringify(createGeometryWorkbook(doc), null, 2);
}

export function parseGeometryWorkbook(
  json: string,
): { ok: true; workbook: GeometryWorkbook } | { ok: false; error: string } {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { ok: false, error: 'The workbook is not valid JSON.' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ok: false, error: 'The workbook must be a JSON object.' };
  }
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.objects)) {
    return { ok: false, error: 'The workbook has no objects array.' };
  }
  const normalized = normalizeDocument({
    version: 1,
    title: typeof raw.title === 'string' ? raw.title : 'Imported workbook',
    geometry: {
      objects: raw.objects,
      macros: Array.isArray(raw.macros) ? raw.macros : [],
    },
  });
  if (!normalized.geometry.objects.length && !normalized.geometry.macros.length) {
    return { ok: false, error: 'The workbook has no valid geometry.' };
  }
  return {
    ok: true,
    workbook: {
      version: 1,
      title: normalized.title,
      objects: normalized.geometry.objects,
      macros: normalized.geometry.macros,
    },
  };
}

/** Appends workbook objects and macros with fresh ids, remapped parents, and unique names. */
export function mergeGeometryWorkbook(
  doc: GeometrixDocument,
  workbook: GeometryWorkbook,
  makeId: (prefix: string) => string,
): GeometryWorkbookImport {
  const usedNames = new Set(doc.geometry.objects.map((object) => object.name));
  const objectIds = new Map<string, string>();
  for (const object of workbook.objects) objectIds.set(object.id, makeId('object'));
  const objects = workbook.objects.slice(0, 500 - doc.geometry.objects.length).map((source) => {
    const object = cloneObject(source);
    object.id = objectIds.get(source.id)!;
    object.name = uniqueName(source.name, usedNames);
    object.parents = source.parents
      .map((parent) => objectIds.get(parent))
      .filter((parent): parent is string => Boolean(parent));
    return object;
  });

  const usedMacroNames = new Set(doc.geometry.macros.map((macro) => macro.name));
  const macros = workbook.macros.slice(0, 30 - doc.geometry.macros.length).map((source) => {
    const ids = new Map<string, string>();
    for (const object of source.objects) ids.set(object.id, makeId('macro'));
    const recipe = source.objects.map((item) => {
      const object = cloneObject(item);
      object.id = ids.get(item.id)!;
      object.name = uniqueName(item.name, usedNames);
      object.parents = item.parents
        .map((parent) => ids.get(parent))
        .filter((parent): parent is string => Boolean(parent));
      return object;
    });
    return {
      id: makeId('macro'),
      name: uniqueName(source.name, usedMacroNames),
      uses: 0,
      inputs: source.inputs.map((input) => ids.get(input)).filter((input): input is string => Boolean(input)),
      objects: recipe,
    };
  });

  return { workbook, objects, macros };
}
