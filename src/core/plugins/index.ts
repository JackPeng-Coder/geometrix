import type { AngleMode, GeometrixDocument, GeometryObject, GridMode, ThemeMode } from '../document/types';
import { createGraphExpression, createGeometryObject, createId } from '../document/defaults';
import { nextName } from '../geometry/engine';
import { detectExpression } from '../graph/detect';

export type PluginPermission =
  | 'setTitle'
  | 'addGraphExpression'
  | 'addDataPoints'
  | 'setTheme'
  | 'setAngleMode'
  | 'addGeometryPoint'
  | 'setGraphViewport'
  | 'setGrid';

export type PluginCondition =
  | { type: 'always' }
  | { type: 'expressionCountAtLeast'; value: number }
  | { type: 'geometryObjectCountAtLeast'; value: number }
  | { type: 'titleIncludes'; value: string }
  | { type: 'themeIs'; value: ThemeMode };

export type PluginAction =
  | { type: 'setTitle'; title: string }
  | { type: 'addGraphExpression'; source: string }
  | { type: 'addDataPoints'; points: Array<{ x: number; y: number }> }
  | { type: 'setTheme'; theme: ThemeMode }
  | { type: 'setAngleMode'; angleMode: AngleMode }
  | { type: 'addGeometryPoint'; x: number; y: number; name?: string }
  | { type: 'setGraphViewport'; xMin: number; xMax: number; yMin: number; yMax: number }
  | { type: 'setGrid'; grid: GridMode };

export interface PluginCommand {
  id: string;
  label: string;
  description?: string;
  permission: PluginPermission;
  condition?: PluginCondition;
  action: PluginAction;
}

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
  permissions: PluginPermission[];
  commands: PluginCommand[];
}

export interface PluginDocumentView {
  readonly title: string;
  readonly theme: ThemeMode;
  readonly angleMode: AngleMode;
  readonly expressionCount: number;
  readonly expressionSources: readonly string[];
  readonly dataPointCount: number;
  readonly geometryObjectCount: number;
  readonly geometryNames: readonly string[];
  readonly surfaceCount: number;
  readonly curveCount: number;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,48}$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i;
const ACTION_TYPES: PluginPermission[] = [
  'setTitle',
  'addGraphExpression',
  'addDataPoints',
  'setTheme',
  'setAngleMode',
  'addGeometryPoint',
  'setGraphViewport',
  'setGrid',
];
const MAX_MANIFEST_LENGTH = 60_000;
const MAX_COMMANDS = 20;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function text(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function fail(path: string, message: string): { ok: false; error: string } {
  return { ok: false, error: `${path}: ${message}` };
}

function validateCondition(value: unknown, path: string): PluginCondition | { error: string } {
  if (value === undefined) return { type: 'always' };
  if (!isRecord(value) || typeof value.type !== 'string') {
    return { error: `${path}: condition needs a type.` };
  }
  if (value.type === 'always') return { type: 'always' };
  if (value.type === 'expressionCountAtLeast' || value.type === 'geometryObjectCountAtLeast') {
    if (!finite(value.value, 0, 500)) return { error: `${path}: value must be 0..500.` };
    return { type: value.type, value: value.value };
  }
  if (value.type === 'titleIncludes') {
    if (!text(value.value, 120)) return { error: `${path}: value must be a title string.` };
    return { type: 'titleIncludes', value: value.value };
  }
  if (value.type === 'themeIs') {
    if (value.value !== 'light' && value.value !== 'dark') {
      return { error: `${path}: theme must be light or dark.` };
    }
    return { type: 'themeIs', value: value.value };
  }
  return { error: `${path}: unknown condition type.` };
}

function validateAction(value: unknown, path: string): PluginAction | { error: string } {
  if (!isRecord(value) || typeof value.type !== 'string') {
    return { error: `${path}: action needs a type.` };
  }
  switch (value.type) {
    case 'setTitle':
      return text(value.title, 120)
        ? { type: 'setTitle', title: value.title }
        : { error: `${path}: title must be 1..120 characters.` };
    case 'addGraphExpression': {
      if (!text(value.source, 400)) return { error: `${path}: source must be 1..400 characters.` };
      const detected = detectExpression(value.source);
      if (detected.kind === 'empty' || detected.kind === 'invalid') {
        return { error: `${path}: invalid graph expression.` };
      }
      return { type: 'addGraphExpression', source: value.source };
    }
    case 'addDataPoints': {
      if (!Array.isArray(value.points) || value.points.length < 1 || value.points.length > 100) {
        return { error: `${path}: points must contain 1..100 entries.` };
      }
      const points: Array<{ x: number; y: number }> = [];
      for (const [index, point] of value.points.entries()) {
        if (!isRecord(point) || !finite(point.x, -1e6, 1e6) || !finite(point.y, -1e6, 1e6)) {
          return { error: `${path}.points[${index}]: x and y must be finite.` };
        }
        points.push({ x: point.x, y: point.y });
      }
      return { type: 'addDataPoints', points };
    }
    case 'setTheme':
      return value.theme === 'light' || value.theme === 'dark'
        ? { type: 'setTheme', theme: value.theme }
        : { error: `${path}: theme must be light or dark.` };
    case 'setAngleMode':
      return value.angleMode === 'rad' || value.angleMode === 'deg'
        ? { type: 'setAngleMode', angleMode: value.angleMode }
        : { error: `${path}: angleMode must be rad or deg.` };
    case 'addGeometryPoint':
      if (
        !finite(value.x, -1e6, 1e6) ||
        !finite(value.y, -1e6, 1e6) ||
        (value.name !== undefined && !text(value.name, 16))
      ) {
        return { error: `${path}: point coordinates or name are invalid.` };
      }
      return {
        type: 'addGeometryPoint',
        x: value.x,
        y: value.y,
        ...(value.name === undefined ? {} : { name: value.name }),
      };
    case 'setGraphViewport': {
      if (
        !finite(value.xMin, -1e6, 1e6) ||
        !finite(value.xMax, -1e6, 1e6) ||
        !finite(value.yMin, -1e6, 1e6) ||
        !finite(value.yMax, -1e6, 1e6) ||
        value.xMin >= value.xMax ||
        value.yMin >= value.yMax
      ) {
        return { error: `${path}: viewport bounds are invalid.` };
      }
      return {
        type: 'setGraphViewport',
        xMin: value.xMin,
        xMax: value.xMax,
        yMin: value.yMin,
        yMax: value.yMax,
      };
    }
    case 'setGrid':
      return value.grid === 'cartesian' || value.grid === 'polar' || value.grid === 'none'
        ? { type: 'setGrid', grid: value.grid }
        : { error: `${path}: grid must be cartesian, polar, or none.` };
    default:
      return { error: `${path}: unknown action type.` };
  }
}

export function validatePluginManifest(
  value: unknown,
): { ok: true; manifest: PluginManifest } | { ok: false; error: string } {
  if (!isRecord(value)) return { ok: false, error: 'Manifest must be a JSON object.' };
  if (!text(value.id, 60) || !ID_PATTERN.test(value.id)) {
    return fail('id', 'use 3-49 lowercase letters, digits, dots, dashes, or underscores.');
  }
  if (!text(value.name, 60)) return fail('name', 'must be 1..60 characters.');
  if (!text(value.version, 30) || !VERSION_PATTERN.test(value.version)) {
    return fail('version', 'must look like 1.0.0.');
  }
  if (value.description !== undefined && !text(value.description, 240)) {
    return fail('description', 'must be 1..240 characters.');
  }
  if (!Array.isArray(value.permissions) || value.permissions.length < 1 || value.permissions.length > 20) {
    return fail('permissions', 'must contain 1..20 permissions.');
  }
  const permissions: PluginPermission[] = [];
  for (const permission of value.permissions) {
    if (typeof permission !== 'string' || !ACTION_TYPES.includes(permission as PluginPermission)) {
      return fail('permissions', 'contains an unknown permission.');
    }
    if (!permissions.includes(permission as PluginPermission)) {
      permissions.push(permission as PluginPermission);
    }
  }
  if (!Array.isArray(value.commands) || value.commands.length < 1 || value.commands.length > MAX_COMMANDS) {
    return fail('commands', 'must contain 1..20 commands.');
  }
  const commands: PluginCommand[] = [];
  const commandIds = new Set<string>();
  for (const [index, raw] of value.commands.entries()) {
    const path = `commands[${index}]`;
    if (!isRecord(raw)) return fail(path, 'must be an object.');
    if (!text(raw.id, 40) || !/^[a-z0-9][a-z0-9._-]{1,39}$/.test(raw.id)) {
      return fail(`${path}.id`, 'use 2-40 lowercase letters, digits, dots, dashes, or underscores.');
    }
    if (commandIds.has(raw.id)) return fail(`${path}.id`, 'duplicate command id.');
    if (!text(raw.label, 60)) return fail(`${path}.label`, 'must be 1..60 characters.');
    if (raw.description !== undefined && !text(raw.description, 160)) {
      return fail(`${path}.description`, 'must be 1..160 characters.');
    }
    if (typeof raw.permission !== 'string' || !ACTION_TYPES.includes(raw.permission as PluginPermission)) {
      return fail(`${path}.permission`, 'unknown permission.');
    }
    if (!permissions.includes(raw.permission as PluginPermission)) {
      return fail(`${path}.permission`, 'is not granted by the manifest permissions.');
    }
    const action = validateAction(raw.action, `${path}.action`);
    if ('error' in action) return { ok: false, error: action.error };
    if (action.type !== raw.permission) {
      return fail(`${path}.permission`, 'must match the action type.');
    }
    const condition = validateCondition(raw.condition, `${path}.condition`);
    if ('error' in condition) return { ok: false, error: condition.error };
    commandIds.add(raw.id);
    commands.push({
      id: raw.id,
      label: raw.label,
      ...(raw.description ? { description: raw.description } : {}),
      permission: raw.permission as PluginPermission,
      condition,
      action,
    });
  }
  return {
    ok: true,
    manifest: {
      id: value.id,
      name: value.name,
      version: value.version,
      ...(value.description ? { description: value.description } : {}),
      permissions,
      commands,
    },
  };
}

export function parsePluginManifest(
  textValue: string,
): { ok: true; manifest: PluginManifest } | { ok: false; error: string } {
  if (textValue.length > MAX_MANIFEST_LENGTH) {
    return { ok: false, error: 'Manifest is too large.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(textValue);
  } catch {
    return { ok: false, error: 'Manifest is not valid JSON.' };
  }
  return validatePluginManifest(parsed);
}

export function createPluginDocumentView(doc: GeometrixDocument): PluginDocumentView {
  const view: PluginDocumentView = {
    title: doc.title,
    theme: doc.settings.theme,
    angleMode: doc.settings.angleMode,
    expressionCount: doc.graph.expressions.length,
    expressionSources: doc.graph.expressions.map((expression) => expression.source),
    dataPointCount: doc.graph.data.length,
    geometryObjectCount: doc.geometry.objects.length,
    geometryNames: doc.geometry.objects.map((object) => object.name),
    surfaceCount: doc.three.surfaces.length,
    curveCount: doc.three.curves.length,
  };
  return Object.freeze({
    ...view,
    expressionSources: Object.freeze(view.expressionSources),
    geometryNames: Object.freeze(view.geometryNames),
  }) as PluginDocumentView;
}

export function conditionAllows(condition: PluginCondition | undefined, view: PluginDocumentView): boolean {
  if (!condition || condition.type === 'always') return true;
  switch (condition.type) {
    case 'expressionCountAtLeast':
      return view.expressionCount >= condition.value;
    case 'geometryObjectCountAtLeast':
      return view.geometryObjectCount >= condition.value;
    case 'titleIncludes':
      return view.title.toLowerCase().includes(condition.value.toLowerCase());
    case 'themeIs':
      return view.theme === condition.value;
    default:
      return false;
  }
}

export function executePluginCommand(
  manifest: PluginManifest,
  commandId: string,
  view: PluginDocumentView,
): { ok: true; actions: PluginAction[] } | { ok: false; error: string } {
  const command = manifest.commands.find((candidate) => candidate.id === commandId);
  if (!command) return { ok: false, error: 'Unknown plugin command.' };
  if (!manifest.permissions.includes(command.permission)) {
    return { ok: false, error: 'The command permission is not granted.' };
  }
  if (command.permission !== command.action.type) {
    return { ok: false, error: 'The command permission does not match its action.' };
  }
  if (!conditionAllows(command.condition, view)) {
    return { ok: false, error: 'This command is not available for the current document.' };
  }
  return { ok: true, actions: [command.action] };
}

function uniqueGeometryName(objects: GeometryObject[], requested: string | undefined): string {
  const names = new Set(objects.map((object) => object.name));
  if (requested && !names.has(requested)) return requested;
  return nextName(objects, 'point');
}

/** Applies validated plugin actions to a cloned document. Never mutates the input. */
export function applyPluginActions(doc: GeometrixDocument, actions: PluginAction[]): GeometrixDocument {
  let next: GeometrixDocument = {
    ...doc,
    settings: { ...doc.settings },
    graph: {
      ...doc.graph,
      expressions: [...doc.graph.expressions],
      data: [...doc.graph.data],
      viewport: { ...doc.graph.viewport },
      regression: { ...doc.graph.regression },
    },
    geometry: { ...doc.geometry, objects: [...doc.geometry.objects] },
  };
  for (const action of actions) {
    switch (action.type) {
      case 'setTitle':
        next = { ...next, title: action.title.slice(0, 120) };
        break;
      case 'addGraphExpression':
        next = {
          ...next,
          graph: {
            ...next.graph,
            expressions: [
              ...next.graph.expressions,
              createGraphExpression(action.source, next.graph.expressions.length),
            ].slice(-100),
          },
        };
        break;
      case 'addDataPoints':
        next = {
          ...next,
          graph: {
            ...next.graph,
            data: [
              ...next.graph.data,
              ...action.points.map((point) => ({ id: createId('data'), x: point.x, y: point.y })),
            ].slice(-2000),
          },
        };
        break;
      case 'setTheme':
        next = { ...next, settings: { ...next.settings, theme: action.theme } };
        break;
      case 'setAngleMode':
        next = { ...next, settings: { ...next.settings, angleMode: action.angleMode } };
        break;
      case 'addGeometryPoint': {
        const name = uniqueGeometryName(next.geometry.objects, action.name);
        const object = createGeometryObject(
          'point',
          name,
          [],
          { x: action.x, y: action.y },
          next.geometry.objects.length,
        );
        next = {
          ...next,
          geometry: {
            ...next.geometry,
            objects: [...next.geometry.objects, object].slice(0, 500),
          },
        };
        break;
      }
      case 'setGraphViewport':
        next = {
          ...next,
          graph: {
            ...next.graph,
            viewport: {
              xMin: action.xMin,
              xMax: action.xMax,
              yMin: action.yMin,
              yMax: action.yMax,
            },
          },
        };
        break;
      case 'setGrid':
        next = { ...next, graph: { ...next.graph, grid: action.grid } };
        break;
    }
  }
  return next;
}
