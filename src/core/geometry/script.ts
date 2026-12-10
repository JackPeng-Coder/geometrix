import type { GeometryObject } from '../document/types';
import { createGeometryObject } from '../document/defaults';
import { detectExpression } from '../graph/detect';
import type { GeometryType } from '../document/types';

export interface GeometryScriptError {
  line: number;
  message: string;
}

export interface GeometryScriptResult {
  ok: boolean;
  objects: GeometryObject[];
  graphSources: string[];
  title?: string;
  changes: number;
  error?: GeometryScriptError;
}

export const GEOMETRY_SCRIPT_SYNTAX = [
  'point A 0 0',
  'segment s A B',
  'line l A B',
  'ray r A B',
  'circle c A B',
  'midpoint M A B',
  'polygon P A B C',
  'vector v A B',
  'text T 0 2 "Hello"',
  'move A 1 2',
  'color s #2D5DA8',
  'hide s / show s',
  'delete A',
  'rename A Origin',
  'title My worksheet',
  'graph y = sin(x)',
  'clear',
  '# comments are ignored',
];

const POINT_LIKE = new Set<GeometryType>([
  'point',
  'midpoint',
  'intersection',
  'glider',
  'reflection',
  'translation',
]);

const DERIVED: Record<string, GeometryType> = {
  segment: 'segment',
  line: 'line',
  ray: 'ray',
  circle: 'circle',
  midpoint: 'midpoint',
  vector: 'vector',
};

function cloneObject(object: GeometryObject): GeometryObject {
  return {
    ...object,
    parents: [...object.parents],
    attrs: { ...object.attrs },
    style: { ...object.style },
  };
}

function tokenize(line: string): string[] | null {
  const tokens: string[] = [];
  let index = 0;
  while (index < line.length) {
    while (/\s/.test(line[index] ?? '')) index += 1;
    if (index >= line.length) break;
    if (line[index] === '#') {
      const color = /^#[0-9a-fA-F]{6}(?=\s|$)/.exec(line.slice(index));
      if (color) {
        tokens.push(color[0]);
        index += color[0].length;
        continue;
      }
      break;
    }
    if (line[index] === '"') {
      index += 1;
      let value = '';
      while (index < line.length && line[index] !== '"') {
        value += line[index];
        index += 1;
      }
      if (index >= line.length) return null;
      index += 1;
      tokens.push(value);
    } else {
      let value = '';
      while (index < line.length && !/\s/.test(line[index] ?? '')) {
        if (line[index] === '#' && value === '') break;
        value += line[index];
        index += 1;
      }
      if (value) tokens.push(value);
      if (line[index] === '#') break;
    }
  }
  return tokens;
}

function validName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(name);
}

function numberAt(tokens: string[], index: number): number | null {
  const value = Number(tokens[index]);
  return Number.isFinite(value) && Math.abs(value) <= 1e6 ? value : null;
}

function fail(line: number, message: string, objects: GeometryObject[]): GeometryScriptResult {
  return {
    ok: false,
    objects,
    graphSources: [],
    changes: 0,
    error: { line, message },
  };
}

/** Executes a small transaction-safe geometry command language. */
export function runGeometryScript(source: string, objects: GeometryObject[]): GeometryScriptResult {
  if (source.length > 20_000) return fail(1, 'Script is too long.', objects);
  const lines = source.split(/\r?\n/);
  if (lines.length > 200) return fail(1, 'Script has too many lines.', objects);
  const working = objects.map(cloneObject);
  const byName = new Map(working.map((object) => [object.name.toUpperCase(), object]));
  const graphSources: string[] = [];
  let title: string | undefined;
  let changes = 0;

  const point = (name: string): GeometryObject | string => {
    const object = byName.get(name.toUpperCase());
    if (!object) return `Unknown object "${name}".`;
    if (!POINT_LIKE.has(object.type)) return `"${name}" is not a point.`;
    return object;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const lineNumber = index + 1;
    const tokens = tokenize(lines[index]!);
    if (!tokens) return fail(lineNumber, 'Unterminated text string.', objects);
    if (!tokens.length) continue;
    const command = tokens[0]!.toLowerCase();
    try {
      if (command === 'clear') {
        if (tokens.length !== 1) return fail(lineNumber, 'clear takes no arguments.', objects);
        working.length = 0;
        byName.clear();
        changes += 1;
        continue;
      }
      if (command === 'point') {
        if (tokens.length !== 4) return fail(lineNumber, 'Usage: point NAME x y.', objects);
        const name = tokens[1]!;
        const x = numberAt(tokens, 2);
        const y = numberAt(tokens, 3);
        if (!validName(name)) return fail(lineNumber, 'Invalid object name.', objects);
        if (byName.has(name.toUpperCase())) return fail(lineNumber, `"${name}" already exists.`, objects);
        if (x === null || y === null) return fail(lineNumber, 'Coordinates must be finite numbers.', objects);
        const object = createGeometryObject('point', name, [], { x, y }, working.length);
        working.push(object);
        byName.set(name.toUpperCase(), object);
        changes += 1;
        continue;
      }
      if (command === 'polygon') {
        if (tokens.length < 5) return fail(lineNumber, 'Usage: polygon NAME A B C [...].', objects);
        const name = tokens[1]!;
        if (!validName(name)) return fail(lineNumber, 'Invalid object name.', objects);
        if (byName.has(name.toUpperCase())) return fail(lineNumber, `"${name}" already exists.`, objects);
        const parents: GeometryObject[] = [];
        for (const parentName of tokens.slice(2)) {
          const parent = point(parentName);
          if (typeof parent === 'string') return fail(lineNumber, parent, objects);
          parents.push(parent);
        }
        const object = createGeometryObject(
          'polygon',
          name,
          parents.map((parent) => parent.id),
          {},
          working.length,
        );
        working.push(object);
        byName.set(name.toUpperCase(), object);
        changes += 1;
        continue;
      }
      if (command === 'text') {
        if (tokens.length !== 5) return fail(lineNumber, 'Usage: text NAME x y "content".', objects);
        const name = tokens[1]!;
        const x = numberAt(tokens, 2);
        const y = numberAt(tokens, 3);
        if (!validName(name)) return fail(lineNumber, 'Invalid object name.', objects);
        if (byName.has(name.toUpperCase())) return fail(lineNumber, `"${name}" already exists.`, objects);
        if (x === null || y === null) return fail(lineNumber, 'Coordinates must be finite numbers.', objects);
        const object = createGeometryObject(
          'text',
          name,
          [],
          { x, y, text: tokens[4]!.slice(0, 200), size: 14 },
          working.length,
        );
        working.push(object);
        byName.set(name.toUpperCase(), object);
        changes += 1;
        continue;
      }
      if (command === 'graph') {
        if (tokens.length < 2) return fail(lineNumber, 'Usage: graph EXPRESSION.', objects);
        const expression = tokens.slice(1).join(' ');
        const detected = detectExpression(expression);
        if (detected.kind === 'empty' || detected.kind === 'invalid') {
          return fail(
            lineNumber,
            `Invalid graph expression: ${detected.error?.message ?? expression}.`,
            objects,
          );
        }
        graphSources.push(expression);
        changes += 1;
        continue;
      }
      if (command === 'title') {
        if (tokens.length < 2) return fail(lineNumber, 'Usage: title TEXT.', objects);
        title = tokens.slice(1).join(' ').slice(0, 120);
        changes += 1;
        continue;
      }
      if (command === 'delete') {
        if (tokens.length !== 2) return fail(lineNumber, 'Usage: delete NAME.', objects);
        const target = byName.get(tokens[1]!.toUpperCase());
        if (!target) return fail(lineNumber, `Unknown object "${tokens[1]}".`, objects);
        const doomed = new Set([target.id]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const object of working) {
            if (!doomed.has(object.id) && object.parents.some((parent) => doomed.has(parent))) {
              doomed.add(object.id);
              grew = true;
            }
          }
        }
        for (let objectIndex = working.length - 1; objectIndex >= 0; objectIndex -= 1) {
          const object = working[objectIndex]!;
          if (doomed.has(object.id)) {
            byName.delete(object.name.toUpperCase());
            working.splice(objectIndex, 1);
          }
        }
        changes += 1;
        continue;
      }
      if (command === 'move') {
        if (tokens.length !== 4) return fail(lineNumber, 'Usage: move NAME x y.', objects);
        const target = byName.get(tokens[1]!.toUpperCase());
        if (!target) return fail(lineNumber, `Unknown object "${tokens[1]}".`, objects);
        if (target.type !== 'point' || target.parents.length) {
          return fail(lineNumber, 'move only works on free points.', objects);
        }
        const x = numberAt(tokens, 2);
        const y = numberAt(tokens, 3);
        if (x === null || y === null) return fail(lineNumber, 'Coordinates must be finite numbers.', objects);
        target.attrs = { ...target.attrs, x, y };
        changes += 1;
        continue;
      }
      if (command === 'color') {
        if (tokens.length !== 3) return fail(lineNumber, 'Usage: color NAME #RRGGBB.', objects);
        const target = byName.get(tokens[1]!.toUpperCase());
        if (!target) return fail(lineNumber, `Unknown object "${tokens[1]}".`, objects);
        if (!/^#[0-9a-f]{6}$/i.test(tokens[2]!)) return fail(lineNumber, 'Color must be #RRGGBB.', objects);
        target.style = { ...target.style, color: tokens[2]! };
        changes += 1;
        continue;
      }
      if (command === 'hide' || command === 'show') {
        if (tokens.length !== 2) return fail(lineNumber, `Usage: ${command} NAME.`, objects);
        const target = byName.get(tokens[1]!.toUpperCase());
        if (!target) return fail(lineNumber, `Unknown object "${tokens[1]}".`, objects);
        target.style = { ...target.style, hidden: command === 'hide' };
        changes += 1;
        continue;
      }
      if (command === 'rename') {
        if (tokens.length !== 3) return fail(lineNumber, 'Usage: rename NAME NEW_NAME.', objects);
        const target = byName.get(tokens[1]!.toUpperCase());
        if (!target) return fail(lineNumber, `Unknown object "${tokens[1]}".`, objects);
        const name = tokens[2]!;
        if (!validName(name)) return fail(lineNumber, 'Invalid object name.', objects);
        if (byName.has(name.toUpperCase())) return fail(lineNumber, `"${name}" already exists.`, objects);
        byName.delete(target.name.toUpperCase());
        target.name = name;
        byName.set(name.toUpperCase(), target);
        changes += 1;
        continue;
      }
      const type = DERIVED[command];
      if (type) {
        if (tokens.length !== 4) return fail(lineNumber, `Usage: ${command} NAME A B.`, objects);
        const name = tokens[1]!;
        if (!validName(name)) return fail(lineNumber, 'Invalid object name.', objects);
        if (byName.has(name.toUpperCase())) return fail(lineNumber, `"${name}" already exists.`, objects);
        const first = point(tokens[2]!);
        const second = point(tokens[3]!);
        if (typeof first === 'string') return fail(lineNumber, first, objects);
        if (typeof second === 'string') return fail(lineNumber, second, objects);
        const object = createGeometryObject(type, name, [first.id, second.id], {}, working.length);
        working.push(object);
        byName.set(name.toUpperCase(), object);
        changes += 1;
        continue;
      }
      return fail(lineNumber, `Unknown command "${tokens[0]}".`, objects);
    } catch {
      return fail(lineNumber, 'The command could not be executed.', objects);
    }
  }

  return { ok: true, objects: working, graphSources, title, changes };
}
