import { describe, expect, it } from 'vitest';
import { createDefaultDocument } from '../document/defaults';
import {
  applyPluginActions,
  conditionAllows,
  createPluginDocumentView,
  executePluginCommand,
  parsePluginManifest,
  validatePluginManifest,
} from './index';
import type { PluginManifest } from './index';

const sample = {
  id: 'sample.tools',
  name: 'Sample tools',
  version: '1.0.0',
  description: 'A safe plugin.',
  permissions: ['addGraphExpression', 'addGeometryPoint', 'setTitle', 'addDataPoints'],
  commands: [
    {
      id: 'parabola',
      label: 'Add parabola',
      permission: 'addGraphExpression',
      action: { type: 'addGraphExpression', source: 'y = x^2 - 2' },
    },
    {
      id: 'point',
      label: 'Add plugin point',
      permission: 'addGeometryPoint',
      condition: { type: 'expressionCountAtLeast', value: 1 },
      action: { type: 'addGeometryPoint', x: 1, y: 2, name: 'P' },
    },
    {
      id: 'title',
      label: 'Title',
      permission: 'setTitle',
      action: { type: 'setTitle', title: 'Plugin worksheet' },
    },
    {
      id: 'data',
      label: 'Data',
      permission: 'addDataPoints',
      action: {
        type: 'addDataPoints',
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
      },
    },
  ],
};

describe('plugin manifest validation', () => {
  it('accepts a valid manifest and freezes a read-only document view', () => {
    const result = parsePluginManifest(JSON.stringify(sample));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.manifest.commands).toHaveLength(4);
    const doc = createDefaultDocument('en');
    const view = createPluginDocumentView(doc);
    expect(view.expressionCount).toBe(2);
    expect(view.expressionSources).toHaveLength(2);
    expect(Object.isFrozen(view)).toBe(true);
    expect(Object.isFrozen(view.expressionSources)).toBe(true);
    expect(view.title).toBe('Untitled exploration');
  });

  it('rejects malformed manifests and unsafe expressions', () => {
    expect(parsePluginManifest('{')).toMatchObject({ ok: false });
    expect(validatePluginManifest({ ...sample, id: 'X' })).toMatchObject({ ok: false });
    expect(validatePluginManifest({ ...sample, version: 'one' })).toMatchObject({ ok: false });
    expect(validatePluginManifest({ ...sample, commands: [] })).toMatchObject({ ok: false });
    expect(
      validatePluginManifest({
        ...sample,
        commands: [
          {
            id: 'bad',
            label: 'Bad',
            permission: 'addGraphExpression',
            action: { type: 'addGraphExpression', source: 'sin(' },
          },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validatePluginManifest({
        ...sample,
        commands: [
          {
            id: 'bad',
            label: 'Bad',
            permission: 'setTheme',
            action: { type: 'addGraphExpression', source: 'y = x' },
          },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validatePluginManifest({
        ...sample,
        commands: [
          {
            id: 'bad',
            label: 'Bad',
            permission: 'setTitle',
            action: { type: 'setTitle', title: 'x' },
            condition: { type: 'unknown' },
          },
        ],
      }),
    ).toMatchObject({ ok: false });
    expect(
      validatePluginManifest({
        ...sample,
        commands: [
          {
            id: 'bad',
            label: 'Bad',
            permission: 'setTheme',
            action: { type: 'setTheme', theme: 'green' },
          },
        ],
      }),
    ).toMatchObject({ ok: false });
  });

  it('evaluates conditions against the snapshot', () => {
    const doc = createDefaultDocument('en');
    const view = createPluginDocumentView(doc);
    expect(conditionAllows({ type: 'always' }, view)).toBe(true);
    expect(conditionAllows({ type: 'expressionCountAtLeast', value: 2 }, view)).toBe(true);
    expect(conditionAllows({ type: 'expressionCountAtLeast', value: 3 }, view)).toBe(false);
    expect(conditionAllows({ type: 'geometryObjectCountAtLeast', value: 8 }, view)).toBe(true);
    expect(conditionAllows({ type: 'titleIncludes', value: 'EXPLORATION' }, view)).toBe(true);
    expect(conditionAllows({ type: 'themeIs', value: 'dark' }, view)).toBe(false);
  });

  it('executes only registered, permitted commands', () => {
    const manifest = parsePluginManifest(JSON.stringify(sample));
    expect(manifest.ok).toBe(true);
    if (!manifest.ok) return;
    const view = createPluginDocumentView(createDefaultDocument('en'));
    expect(executePluginCommand(manifest.manifest, 'parabola', view)).toMatchObject({ ok: true });
    expect(executePluginCommand(manifest.manifest, 'missing', view)).toMatchObject({ ok: false });
    const forbidden: PluginManifest = {
      ...manifest.manifest,
      commands: [{ ...manifest.manifest.commands[0]!, permission: 'setTitle' }],
    };
    expect(executePluginCommand(forbidden, 'parabola', view)).toMatchObject({ ok: false });
  });
});

describe('plugin action application', () => {
  it('applies declarative actions without mutating the input document', () => {
    const manifest = parsePluginManifest(JSON.stringify(sample));
    expect(manifest.ok).toBe(true);
    if (!manifest.ok) return;
    const doc = createDefaultDocument('en');
    const before = JSON.stringify(doc);
    const view = createPluginDocumentView(doc);
    const first = executePluginCommand(manifest.manifest, 'parabola', view);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const next = applyPluginActions(doc, first.actions);
    expect(doc.graph.expressions).toHaveLength(2);
    expect(next.graph.expressions).toHaveLength(3);
    expect(next.graph.expressions[2]?.source).toBe('y = x^2 - 2');
    expect(JSON.stringify(doc)).toBe(before);

    const second = executePluginCommand(manifest.manifest, 'point', createPluginDocumentView(doc));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const withPoint = applyPluginActions(doc, second.actions);
    expect(withPoint.geometry.objects).toHaveLength(9);
    expect(withPoint.geometry.objects.at(-1)?.name).toBe('P');
    expect(withPoint.geometry.objects.at(-1)?.attrs).toMatchObject({ x: 1, y: 2 });
  });

  it('applies title, data, theme, angle, viewport, and grid actions', () => {
    const doc = createDefaultDocument('en');
    const next = applyPluginActions(doc, [
      { type: 'setTitle', title: 'Plugin title' },
      { type: 'addDataPoints', points: [{ x: 1, y: 2 }] },
      { type: 'setTheme', theme: 'dark' },
      { type: 'setAngleMode', angleMode: 'deg' },
      { type: 'setGraphViewport', xMin: -1, xMax: 1, yMin: -2, yMax: 2 },
      { type: 'setGrid', grid: 'none' },
    ]);
    expect(next.title).toBe('Plugin title');
    expect(next.graph.data).toHaveLength(1);
    expect(next.settings.theme).toBe('dark');
    expect(next.settings.angleMode).toBe('deg');
    expect(next.graph.viewport).toEqual({ xMin: -1, xMax: 1, yMin: -2, yMax: 2 });
    expect(next.graph.grid).toBe('none');
    expect(doc.title).toBe('Untitled exploration');
  });

  it('keeps plugin geometry names unique', () => {
    const doc = createDefaultDocument('en');
    const objects = doc.geometry.objects.slice();
    const next = applyPluginActions(doc, [{ type: 'addGeometryPoint', x: 1, y: 1, name: 'A' }]);
    expect(next.geometry.objects).toHaveLength(objects.length + 1);
    expect(next.geometry.objects.at(-1)?.name).not.toBe('A');
  });
});
