import { readFile } from 'node:fs/promises';
import { strToU8, zipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { mathToLatex } from '../src/render/mathLatex';

async function openExample(page: import('@playwright/test').Page, title: string) {
  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: title }).click();
  await page.waitForTimeout(500);
}

async function addGraphExpression(
  page: import('@playwright/test').Page,
  source: string,
  functions?: Record<string, number>,
) {
  await page.locator('.panel__header button[aria-label="Add expression"]').click();
  const row = page.locator('.expr-row').last();
  const field = row.locator('math-field');
  await field.waitFor();
  await field.evaluate(
    (element, latex) => {
      const mf = element as HTMLElement & {
        setValue: (value: string, options?: { silenceNotifications?: boolean }) => void;
      };
      mf.setValue(latex, { silenceNotifications: true });
      mf.dispatchEvent(new Event('input', { bubbles: true }));
    },
    mathToLatex(source, functions) ?? '',
  );
  await page.locator('.panel__title').click();
  return row;
}

function gspFile(): Buffer {
  const record = (type: number, payload = Buffer.alloc(0)) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(payload.length, 0);
    head.writeUInt32LE(type, 4);
    const body = Buffer.concat([head, payload]);
    return body.length % 2 ? Buffer.concat([body, Buffer.from([0])]) : body;
  };
  const color = (red: number, green: number, blue: number) => (red | (green << 8) | (blue << 16)) >>> 0;
  const header = (kind: number, hidden = false, rgb: [number, number, number] = [0, 0, 0]) => {
    const payload = Buffer.alloc(28);
    payload.writeUInt32LE((kind | (hidden ? 0x10000 : 0)) >>> 0, 0);
    payload.writeUInt32LE(0x02210004, 8);
    payload.writeUInt32LE(color(...rgb), 12);
    payload.writeUInt32LE(0x2039ffff, 16);
    return payload;
  };
  const group = (kind: number, records: Buffer[], hidden = false, rgb?: [number, number, number]) =>
    Buffer.concat([record(0x07d0, header(kind, hidden, rgb)), ...records, record(0x07d7)]);
  const point = (x: number, y: number) => {
    const payload = Buffer.alloc(16);
    payload.writeDoubleLE(x, 0);
    payload.writeDoubleLE(y, 8);
    return payload;
  };
  const label = (name: string) => {
    const bytes = Buffer.from(name, 'utf8');
    const payload = Buffer.alloc(24 + bytes.length);
    payload.writeUInt16LE(bytes.length, 22);
    bytes.copy(payload, 24);
    return payload;
  };
  const refs = (...ids: number[]) => {
    const payload = Buffer.alloc(4 + ids.length * 4);
    payload.writeUInt32LE(ids.length, 0);
    ids.forEach((id, index) => payload.writeUInt32LE(id, 4 + index * 4));
    return payload;
  };
  const text = (content: string, x: number, y: number) => {
    const prefix = Buffer.alloc(16);
    prefix.writeUInt32LE(0x08fc, 0);
    prefix.writeUInt32LE(32, 4);
    prefix.writeUInt32LE(4, 8);
    prefix.writeInt16LE(x, 12);
    prefix.writeInt16LE(y, 14);
    return Buffer.concat([prefix, Buffer.from(`<VL<T4x${content}>>`, 'utf8')]);
  };
  return Buffer.concat([
    Buffer.from('GSP4'),
    group(0, [record(0x0899, point(100, 100)), record(0x07d5, label('A'))], false, [255, 0, 0]),
    group(0, [record(0x0899, point(300, 100)), record(0x07d5, label('B'))], true, [45, 93, 168]),
    group(0, [record(0x0899, point(100, 300)), record(0x07d5, label('C'))], false, [0, 170, 0]),
    group(2, [record(0x07d2, refs(1, 2)), record(0x07d5, label('s'))], false, [128, 0, 0]),
    group(3, [record(0x07d2, refs(1, 3)), record(0x07d5, label('c'))], false, [0, 128, 128]),
    group(8, [record(0x07d2, refs(1, 2, 3))]),
    group(0, [record(0x08fc, text('Sketchpad', 50, 50)), record(0x07d5, label('note'))]),
    group(999, [record(0x07d2, refs(1))]),
  ]);
}

async function setCasInput(
  page: import('@playwright/test').Page,
  source: string,
  latex = mathToLatex(source) ?? '',
) {
  const casField = page.locator('.formula-field--cas');
  const mathField = casField.locator('math-field');
  if ((await mathField.count()) === 0) {
    await casField.locator('.expr-math__display').click();
    const rawInput = casField.locator('input.expr-input');
    if ((await rawInput.count()) > 0) {
      await rawInput.fill(source);
      await page.locator('.panel__title').click();
      return;
    }
    await mathField.waitFor();
  }
  await mathField.evaluate((element, latex) => {
    const mf = element as HTMLElement & {
      setValue: (value: string, options?: { silenceNotifications?: boolean }) => void;
    };
    mf.setValue(latex, { silenceNotifications: true });
    mf.dispatchEvent(new Event('input', { bubbles: true }));
  }, latex);
  await page.locator('.panel__title').click();
}

test('slider animation, regression, and share links work end to end', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');

  await openExample(page, 'Polar rose');
  const slider = page.locator('.slider-value').first();
  const before = await slider.inputValue();
  await page.locator('.slider-play').first().click();
  await page.waitForTimeout(900);
  const during = await slider.inputValue();
  expect(during).not.toBe(before);
  await page.locator('.slider-play').first().click();

  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: 'Regression Lab' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('tab', { name: /Data/ }).click();
  await expect(page.locator('.fit-card__equation')).toBeVisible();
  await expect(page.locator('.fit-card__meta')).toContainText('R²');
  await page.getByRole('button', { name: 'Insert fit' }).click();
  await expect(page.locator('.expr-row')).toHaveCount(2);

  await page.locator('.topbar button[aria-label="Share"]').click();
  await expect(page.locator('.toast')).toBeVisible();
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  expect(shared).toContain('#d=');

  const other = await context.newPage();
  await other.goto(shared);
  await expect(other.locator('.topbar__title')).toHaveValue('Regression lab');
  await expect(other.locator('.expr-row')).toHaveCount(2);
  await other.close();

  expect(errors).toEqual([]);
});

test('user-defined functions define, display, and evaluate calls', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');

  const definition = await addGraphExpression(page, 'f(x) = x^2 + 1', { f: 1 });
  await expect(definition.locator('.kind-chip')).toHaveText('function');

  const call = await addGraphExpression(page, 'f(2)', { f: 1 });
  await expect(call.locator('.expr-value')).toContainText('5');

  const plot = await addGraphExpression(page, 'y = f(x)', { f: 1 });
  await expect(plot.locator('.kind-chip')).toHaveCount(0);

  const rows = page.locator('.expr-row');
  const beforeClosure = await rows.count();
  await addGraphExpression(page, 'g(x) = a x', { g: 1 });
  await expect(rows).toHaveCount(beforeClosure + 2);
  const closure = await addGraphExpression(page, 'g(2)', { g: 1 });
  await expect(closure.locator('.expr-value')).toContainText('2');

  await expect(page.locator('.kind-chip--error')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('graph lists display and send values to the data table', async ({ page }) => {
  await page.goto('/');
  const row = await addGraphExpression(page, '[1, 2, 3]');
  await expect(row.locator('.expr-value')).toContainText('[1, 2, 3]');
  await row.getByRole('button', { name: 'Send list to data' }).click();
  await page.getByRole('tab', { name: 'Data & regression' }).click();
  await expect(page.locator('.data-table__row')).toHaveCount(3);
  await expect(page.locator('.data-table__row').first().locator('input').nth(0)).toHaveValue('1');
  await expect(page.locator('.data-table__row').first().locator('input').nth(1)).toHaveValue('1');
  await expect(page.locator('.data-table__row').nth(2).locator('input').nth(0)).toHaveValue('3');
});

test('graph plays an explicit function through a stubbed audio context', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    const calls = { oscillators: 0, starts: 0, stops: 0, ramps: 0 };
    (window as unknown as { __audioCalls: typeof calls }).__audioCalls = calls;
    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      createOscillator() {
        calls.oscillators += 1;
        return {
          type: 'sine',
          frequency: {
            setValueAtTime: () => {},
            linearRampToValueAtTime: () => {
              calls.ramps += 1;
            },
          },
          connect: () => {},
          start: () => {
            calls.starts += 1;
          },
          stop: (when?: number) => {
            if (when === undefined) calls.stops += 1;
          },
          onended: null,
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {} },
          connect: () => {},
        };
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeAudioContext });
    Object.defineProperty(window, 'webkitAudioContext', { configurable: true, value: FakeAudioContext });
  });
  await page.goto('/');
  const audio = page.locator('.graph-audio');
  await expect(audio).toBeVisible();
  await expect(audio.locator('select')).toHaveValue(/.+/);
  await audio.getByRole('button', { name: 'Play audio' }).click();
  await expect(audio.getByRole('button', { name: 'Stop audio' })).toBeVisible();
  const calls = await page.evaluate(
    () =>
      (
        window as unknown as {
          __audioCalls: { oscillators: number; starts: number; stops: number; ramps: number };
        }
      ).__audioCalls,
  );
  expect(calls.oscillators).toBe(1);
  expect(calls.starts).toBe(1);
  expect(calls.ramps).toBeGreaterThan(100);
  await audio.getByRole('button', { name: 'Stop audio' }).click();
  await expect(audio.getByRole('button', { name: 'Play audio' })).toBeVisible();
  const stopped = await page.evaluate(
    () => (window as unknown as { __audioCalls: { stops: number } }).__audioCalls.stops,
  );
  expect(stopped).toBe(1);
  expect(errors).toEqual([]);
});

test('graph imports validated Desmos graph state JSON', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const state = {
    version: 9,
    graph: { viewport: { xmin: -5, ymin: -4, xmax: 5, ymax: 4 } },
    expressions: {
      list: [
        { type: 'expression', id: '1', latex: 'y=x^3', color: '#c74440' },
        { type: 'expression', id: '2', latex: 'y=\\cos\\left(x\\right)', hidden: true },
        { type: 'expression', id: '3', latex: 'y=x^3' },
        {
          type: 'table',
          id: '4',
          columns: [
            { latex: 'x', values: ['1', '2', '3'] },
            { latex: 'y', values: ['2', '4', '6'] },
          ],
        },
        { type: 'text', id: '5', text: 'notes' },
        { type: 'folder', id: '6', title: 'folder' },
        { type: 'expression', id: '7', latex: 'sin(' },
      ],
    },
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Import Desmos graph state' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Desmos graph state' });
  await dialog.locator('.expression-import__input').fill(JSON.stringify(state, null, 2));
  await expect(dialog.locator('.expression-import__status')).toContainText('2 expressions');
  await expect(dialog.locator('.expression-import__status')).toContainText('3 points');
  await expect(dialog.locator('.expression-import__status')).toContainText('4 skipped');
  await expect(dialog.locator('.expression-import__errors li')).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Import state' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.expr-row')).toHaveCount(4);
  await expect(page.locator('.toast')).toContainText('Imported 2 expressions and 3 points');
  await expect(page.locator('.statusbar')).toContainText('200%');

  await page.getByRole('tab', { name: 'Data & regression' }).click();
  await expect(page.locator('.data-table__row')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('graph imports validated Desmos and GeoGebra expressions', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Import expressions' }).click();
  const input = page.locator('.expression-import__input');
  await input.fill(
    [
      '# Desmos export',
      'y = \\cos\\left(x\\right)',
      'f(x) = x^2',
      'g: y = \\frac{1}{x}',
      'sin(',
      'y = \\cos\\left(x\\right)',
    ].join('\n'),
  );
  await expect(page.locator('.expression-import__status')).toContainText('3 valid');
  await expect(page.locator('.expression-import__status')).toContainText('1 skipped');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(input).toBeHidden();
  await expect(page.locator('.expr-row')).toHaveCount(5);
  await expect(page.locator('.toast')).toContainText('Imported 3 expressions');

  await page.getByRole('button', { name: 'Import expressions' }).click();
  await page.locator('.expression-import__input').fill('sin(');
  await expect(page.locator('.expression-import__errors li')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Import', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(errors).toEqual([]);
});

test('statistics panel summarizes data with histogram and box plot', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Regression Lab');
  await page.getByRole('tab', { name: /Data/ }).click();

  const panel = page.locator('.stats-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.stats-summary .stats-cell')).toHaveCount(8);
  await expect(
    panel.locator('.stats-summary .stats-cell', { hasText: 'Count' }).locator('strong'),
  ).toHaveText('6');
  await expect(
    panel.locator('.stats-summary .stats-cell', { hasText: 'Median' }).locator('strong'),
  ).toHaveText('2.5');
  await expect(panel.locator('.stats-histogram')).toBeVisible();
  await expect(panel.locator('.stats-boxplot')).toBeVisible();

  await panel.getByRole('button', { name: 'Box plot', exact: true }).click();
  await expect(panel.locator('.stats-histogram')).toBeHidden();
  await expect(panel.locator('.stats-boxplot')).toBeVisible();
  await panel.getByRole('button', { name: 'Histogram', exact: true }).click();
  await expect(panel.locator('.stats-histogram')).toBeVisible();
  await expect(panel.locator('.stats-boxplot')).toBeHidden();
  await panel.getByRole('button', { name: 'Both', exact: true }).click();

  const yAxis = panel.getByRole('button', { name: 'Y values' });
  await yAxis.click();
  await expect(yAxis).toHaveAttribute('aria-pressed', 'true');
  await expect(
    panel.locator('.stats-summary .stats-cell', { hasText: 'Median' }).locator('strong'),
  ).toHaveText('5.95');
});

test('probability panel generates samples and overlays a model', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Regression Lab');
  await page.getByRole('tab', { name: /Data/ }).click();

  const panel = page.locator('.probability-panel');
  await expect(panel).toBeVisible();
  await expect(page.locator('.stats-histogram__model')).toBeVisible();

  await panel.getByLabel('Distribution').selectOption('binomial');
  await expect(page.locator('.stats-histogram__model')).toBeVisible();
  await panel.getByLabel('Sample size').fill('20');
  await panel.getByRole('button', { name: 'Generate' }).click();
  await expect(panel.locator('.probability-sample .stats-cell').first()).toContainText('20');

  await panel.getByLabel('Distribution').selectOption('uniform');
  await expect(page.locator('.stats-histogram__model')).toBeVisible();
});

test('inference panel runs t and z tests with confidence intervals', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Regression Lab');
  await page.getByRole('tab', { name: /Data/ }).click();

  const panel = page.locator('.inference-panel');
  await expect(panel).toBeVisible();
  const decision = panel.locator('.inference-decision');
  await expect(decision).toContainText('Reject');

  await panel.getByLabel('Null mean').fill('2.6');
  await expect(decision).toContainText('Retain');
  await expect(panel.locator('.inference-interval')).toContainText('[');

  await panel.getByLabel('Test').selectOption('z');
  await expect(panel.getByLabel('Known σ')).toBeVisible();
  await panel.getByLabel('Null mean').fill('0');
  await panel.getByLabel('Known σ').fill('2');
  await expect(decision).toContainText('Reject');
  await panel.getByLabel('Confidence').selectOption('0.99');
  await expect(panel.locator('.inference-interval')).toContainText('[');
});

test('graph exports a standalone vector SVG', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Polar rose');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.topbar button[aria-label="Export SVG"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const path = await download.path();
  expect(path).not.toBeNull();
  const svg = await readFile(path!, 'utf8');
  expect(svg).toContain('<svg');
  expect(svg).toContain('<title>Polar rose</title>');
  expect(svg).toContain('<path');
  expect(svg).toContain('<line');
});

test('graph exports PDF and TikZ and prints the current view', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Polar rose');

  const pdfPromise = page.waitForEvent('download');
  await page.locator('.topbar button[aria-label="Export PDF"]').click();
  const pdfDownload = await pdfPromise;
  expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);
  const pdfPath = await pdfDownload.path();
  expect(pdfPath).not.toBeNull();
  const pdf = await readFile(pdfPath!);
  expect(pdf.subarray(0, 8).toString()).toBe('%PDF-1.4');
  expect(pdf.length).toBeGreaterThan(1200);

  const tikzPromise = page.waitForEvent('download');
  await page.locator('.topbar button[aria-label="Export TikZ"]').click();
  const tikzDownload = await tikzPromise;
  expect(tikzDownload.suggestedFilename()).toMatch(/\.tex$/);
  const tikzPath = await tikzDownload.path();
  expect(tikzPath).not.toBeNull();
  const tikz = await readFile(tikzPath!, 'utf8');
  expect(tikz).toContain('\\documentclass[tikz');
  expect(tikz).toContain('\\begin{tikzpicture}');
  expect(tikz).toContain('\\draw[');

  await page.evaluate(() => {
    (window as unknown as { __printCalls: number }).__printCalls = 0;
    window.print = () => {
      (window as unknown as { __printCalls: number }).__printCalls += 1;
    };
  });
  await page.locator('.topbar button[aria-label="Print"]').click();
  const calls = await page.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls);
  expect(calls).toBe(1);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.topbar')).toBeHidden();
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.workspace-panel')).toBeHidden();
  await expect(page.locator('.canvas-area canvas')).toBeVisible();
  await page.emulateMedia({ media: 'screen' });
});

test('presenter mode, high contrast, and embed code work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  const app = page.locator('.app');
  const settings = page.locator('.topbar button[aria-label="Settings"]');
  const dialog = page.locator('.dialog');

  await settings.click();
  await dialog.getByRole('switch', { name: 'Presenter mode' }).click();
  await dialog.getByRole('switch', { name: 'High contrast' }).click();
  await expect(app).toHaveClass(/app--presenter/);
  await expect(app).toHaveClass(/app--contrast/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.rail')).toBeHidden();
  await expect(page.locator('.workspace-panel')).toBeHidden();
  await expect(page.locator('.canvas-area canvas')).toBeVisible();

  await settings.click();
  await dialog.getByRole('switch', { name: 'Presenter mode' }).click();
  await dialog.getByRole('switch', { name: 'High contrast' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.rail')).toBeVisible();
  await expect(app).not.toHaveClass(/app--presenter/);

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('embed');
  await page.getByRole('button', { name: 'Copy embed code' }).click();
  const code = page.locator('.embed-dialog__code');
  await expect(code).toBeVisible();
  await expect(code).toHaveValue(/<iframe src="http/);
  await expect(code).toHaveValue(/title="Untitled exploration"/);
  await page.keyboard.press('Escape');
  await expect(code).toBeHidden();
  expect(errors).toEqual([]);
});

test('sandboxed plugins install, register commands, run, and persist', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('Manage plugins');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Plugins' });
  await expect(dialog).toBeVisible();

  await dialog.locator('.plugin-manager__input').fill('{"id":"X"}');
  await dialog.getByRole('button', { name: 'Install plugin' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();

  await dialog.getByRole('button', { name: 'Load sample' }).click();
  await dialog.getByRole('button', { name: 'Install plugin' }).click();
  await expect(dialog).toContainText('Sample tools');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('Plugin: Add parabola');
  await page.keyboard.press('Enter');
  await expect(page.locator('.expr-row')).toHaveCount(3);

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('Plugin: Add point P');
  await page.keyboard.press('Enter');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await expect(page.locator('.object-row')).toHaveCount(9);
  await expect(page.locator('.object-name').filter({ hasText: /^P$/ })).toHaveCount(1);

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('Plugin: Name this worksheet');
  await page.keyboard.press('Enter');
  await expect(page.locator('.topbar__title')).toHaveValue('Plugin worksheet');

  await page.waitForTimeout(900);
  await page.reload();
  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('Manage plugins');
  await page.keyboard.press('Enter');
  const reloaded = page.getByRole('dialog', { name: 'Plugins' });
  await expect(reloaded).toContainText('Sample tools');
  await reloaded.getByRole('button', { name: 'Remove Sample tools' }).click();
  await expect(reloaded).not.toContainText('Sample tools');
  await reloaded.getByRole('button', { name: 'Close', exact: true }).click();
  expect(errors).toEqual([]);
});

test('data panel exports the current points as CSV', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Regression Lab');
  await page.getByRole('tab', { name: 'Data & regression' }).click();
  await expect(page.locator('.data-table__row')).toHaveCount(6);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/-data\.csv$/);
  const path = await download.path();
  expect(path).not.toBeNull();
  const csv = await readFile(path!, 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('x,y');
  expect(csv).toContain('0.2,1.1');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(7);
});

test('CAS formats approximate transcendental roots as decimals', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();
  await setCasInput(page, 'sin(x)+x=4');
  await page.getByRole('button', { name: 'Solve', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result')).toContainText('4.9676');
  await expect(page.locator('.cas-result')).not.toContainText('49676080205894818029');
  await expect(page.locator('.cas-output-line')).toContainText('4.9676');
});

test('CAS solves systems and inequalities with steps', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();

  await setCasInput(page, 'x + y = 3, x - y = 1', 'x+y=3,\\;x-y=1');
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('x = 2');
  await expect(page.locator('.cas-output-line')).toContainText('y = 1');
  await expect(page.locator('.cas-steps li')).toHaveCount(3);

  await setCasInput(page, 'x^2 < 4');
  await page.getByRole('button', { name: 'Inequality', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('(-2, 2)');
  await expect(page.locator('.cas-steps li')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('CAS evaluates matrix determinants and inverses', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();

  await page.locator('.cas-example').filter({ hasText: 'det' }).click();
  await page.getByRole('button', { name: 'Evaluate', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result')).toContainText(/[−-]2/);
  await expect(page.locator('.cas-output-line')).toContainText('-2');
  await expect(page.locator('.cas-steps li')).toHaveCount(2);

  await page.locator('.cas-example').filter({ hasText: 'inv' }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result .katex')).toBeVisible();
  await expect(page.locator('.cas-output-line')).toContainText('[[0.5, 0], [0, 0.25]]');
  expect(errors).toEqual([]);
});

test('CAS evaluates complex, unit, and list examples', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();
  await page.getByRole('button', { name: 'Evaluate', exact: true }).click();

  await page.locator('.cas-example[data-example="[1, 2, 3] * 2"]').click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('[2, 4, 6]');

  await page.locator('.cas-example[data-example="abs(3 + 4i)"]').click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('5');

  await page.locator('.cas-example[data-example="convert(5 m, cm)"]').click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('500 cm');
  expect(errors).toEqual([]);
});

test('CAS limits and Taylor series work', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();
  await setCasInput(page, 'sin(x)/x');
  await page.getByRole('button', { name: 'Limit', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result')).toContainText('1');

  await setCasInput(page, 'sin(x)');
  await page.getByRole('button', { name: 'Taylor series', exact: true }).click();
  await page.locator('.cas-options .field').filter({ hasText: 'Order' }).locator('input').fill('5');
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-output-line')).toContainText('x^5');
});

test('3D implicit surfaces render and edit domains', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const panel = page.locator('.three-panel');
  await panel.getByRole('button', { name: 'Add implicit' }).click();
  const row = page.locator('.surface-row--parametric').last();
  await expect(row).toContainText('F = 0');
  await expect(row.locator('.expr-math__preview .katex')).toBeVisible();
  await expect(page.locator('.panel__count')).toHaveText('2 objects');
  const ranges = row.locator('.three-param-range input');
  await expect(ranges).toHaveCount(6);
  await expect(ranges.nth(0)).toHaveValue('-5');
  await ranges.nth(1).fill('3');
  await expect(ranges.nth(1)).toHaveValue('3');
  await page.waitForTimeout(800);
  await expect(row).not.toContainText('does not cross');
  expect(errors).toEqual([]);
});

test('3D parametric surfaces render and edit ranges', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const panel = page.locator('.three-panel');
  await panel.getByRole('button', { name: 'Add parametric' }).click();
  const row = page.locator('.surface-row--parametric');
  await expect(row).toHaveCount(1);
  await expect(row.locator('.expr-math__preview .katex')).toBeVisible();
  await expect(page.locator('.panel__count')).toHaveText('2 objects');
  const ranges = row.locator('.three-param-range input');
  await expect(ranges).toHaveCount(4);
  await expect(ranges.nth(1)).toHaveValue('6.283185307179586');
  await ranges.nth(1).fill('3.5');
  await expect(ranges.nth(1)).toHaveValue('3.5');
  await page.waitForTimeout(500);
  await expect(row).not.toContainText('finite');
  expect(errors).toEqual([]);
});

test('3D surface sources render and edit as formulas', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const surface = page.locator('.surface-row').first();
  await expect(surface.locator('.expr-math__preview .katex')).toBeVisible();
  await surface.locator('.expr-math__display').click();
  const mathField = surface.locator('math-field');
  await mathField.waitFor();
  await expect(mathField).toBeVisible();
  await page.locator('.panel__title').click();
  await expect(surface.locator('.expr-math__preview .katex')).toBeVisible();
});

test('3D objects and transforms render without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const panel = page.locator('.three-panel');
  for (const name of ['Point', 'Segment', 'Line', 'Vector', 'Polygon']) {
    await panel.getByRole('button', { name, exact: true }).click();
  }
  await expect(page.locator('.three-object-row')).toHaveCount(5);
  await expect(page.locator('.panel__count')).toContainText('6 objects');

  const editor = page.locator('.three-object-editor');
  await expect(editor).toBeVisible();
  await editor.locator('input').first().fill('1.5');

  const transform = page.locator('.three-transform');
  await transform.getByLabel('Translate X').fill('2');
  await transform.getByLabel(/Rotate.*Y/).fill('45');
  await transform.getByLabel('Scale').fill('1.5');
  await expect(transform.getByLabel('Translate X')).toHaveValue('2');
  await expect(transform.getByLabel(/Rotate.*Y/)).toHaveValue('45');
  await expect(transform.getByLabel('Scale')).toHaveValue('1.5');
  await page.waitForTimeout(400);
  expect(errors).toEqual([]);
});

test('3D animation timeline drives curves and trails', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const panel = page.locator('.three-panel');
  const clock = panel.locator('.three-animation-scrub .mono');
  await expect(clock).toContainText('0 s / 6 s');

  await panel.getByRole('button', { name: 'Play animation' }).click();
  await page.waitForTimeout(450);
  const running = await clock.textContent();
  expect(running).not.toContain('0 s / 6 s');
  await panel.getByRole('button', { name: 'Pause animation' }).click();
  const paused = await clock.textContent();
  await page.waitForTimeout(300);
  await expect(clock).toHaveText(paused ?? '');

  await panel.getByRole('button', { name: 'Reset animation' }).click();
  await expect(clock).toContainText('0 s / 6 s');
  await panel.getByLabel('Duration (s)').fill('10');
  await expect(panel.getByLabel('Duration (s)')).toHaveValue('10');
  await panel.getByLabel('Speed').fill('2');
  await expect(panel.getByLabel('Speed')).toHaveValue('2');
  await panel.getByRole('switch', { name: 'Loop' }).click();
  await expect(panel.getByRole('switch', { name: 'Loop' })).toHaveAttribute('aria-checked', 'false');

  await panel.getByRole('button', { name: 'Add curve' }).click();
  const trace = panel.getByRole('button', { name: 'Toggle curve trail' });
  await expect(trace).toHaveAttribute('aria-pressed', 'false');
  await trace.click();
  await expect(trace).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('3D workspace exports STL and OBJ meshes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="3D"]').click();
  const panel = page.locator('.three-panel');
  await panel.getByRole('button', { name: 'Polygon', exact: true }).click();

  const stlPromise = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export STL', exact: true }).click();
  const stlDownload = await stlPromise;
  expect(stlDownload.suggestedFilename()).toMatch(/\.stl$/);
  const stlPath = await stlDownload.path();
  const stl = await readFile(stlPath!, 'utf8');
  expect(stl).toContain('solid Untitled_exploration');
  expect(stl).toContain('facet normal');
  expect(stl).toContain('vertex');
  expect(stl.trim().endsWith('endsolid Untitled_exploration')).toBe(true);
  expect(stl.length).toBeGreaterThan(10000);

  const objPromise = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export OBJ', exact: true }).click();
  const objDownload = await objPromise;
  expect(objDownload.suggestedFilename()).toMatch(/\.obj$/);
  const objPath = await objDownload.path();
  const obj = await readFile(objPath!, 'utf8');
  expect(obj).toContain('o Untitled_exploration');
  expect(obj).toMatch(/^g /m);
  expect(obj).toMatch(/^v /m);
  expect(obj).toMatch(/^f /m);
  expect(errors).toEqual([]);
});

test('geometry segment construction uses existing points', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  await page.getByRole('button', { name: 'Point', exact: true }).click();
  await page.mouse.click(box.x + 120, box.y + 120);
  await page.mouse.click(box.x + 260, box.y + 220);
  const points = page.locator('.object-row');
  await expect(points.filter({ hasText: 'D' })).toHaveCount(1);

  const before = await page.locator('.object-row').count();
  await page.getByRole('button', { name: 'Segment', exact: true }).click();
  await page.mouse.click(box.x + 120, box.y + 120);
  await page.mouse.click(box.x + 260, box.y + 220);
  await expect(page.locator('.object-row')).toHaveCount(before + 1);
});

test('geometry line, perpendicular, and parallel tools create objects', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const d = { x: box.x + 260, y: box.y + 220 };
  const e = { x: box.x + 520, y: box.y + 300 };
  const f = { x: box.x + 640, y: box.y + 200 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [d, e, f]) await page.mouse.click(point.x, point.y);

  const before = await page.locator('.object-row').count();
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await page.mouse.click(d.x, d.y);
  await page.mouse.click(e.x, e.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 1);

  const midpoint = { x: (d.x + e.x) / 2, y: (d.y + e.y) / 2 };
  await page.getByRole('button', { name: 'Perpendicular', exact: true }).click();
  await page.mouse.click(midpoint.x, midpoint.y);
  await page.mouse.click(f.x, f.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 2);

  await page.getByRole('button', { name: 'Parallel', exact: true }).click();
  const linePoint = {
    x: d.x + (e.x - d.x) * 0.25,
    y: d.y + (e.y - d.y) * 0.25,
  };
  await page.mouse.click(linePoint.x, linePoint.y);
  await page.mouse.click(f.x, f.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);
});

test('geometry arc, sector, and circular segment tools create regions', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const a = { x: box.x + 260, y: box.y + 220 };
  const b = { x: box.x + 520, y: box.y + 300 };
  const c = { x: box.x + 640, y: box.y + 200 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [a, b, c]) await page.mouse.click(point.x, point.y);

  const before = await page.locator('.object-row').count();
  await page.getByRole('button', { name: 'Arc', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 1);

  await page.getByRole('button', { name: 'Sector', exact: true }).click();
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 2);

  await page.getByRole('button', { name: 'Circular segment', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);
});

test('geometry conic tools create ellipses, parabolas, and hyperbolas', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const a = { x: box.x + 260, y: box.y + 260 };
  const b = { x: box.x + 520, y: box.y + 260 };
  const c = { x: box.x + 260, y: box.y + 420 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [a, b, c]) await page.mouse.click(point.x, point.y);

  const before = await page.locator('.object-row').count();
  for (const tool of ['Ellipse', 'Hyperbola']) {
    await page.getByRole('button', { name: tool, exact: true }).click();
    for (const point of [a, b, c]) await page.mouse.click(point.x, point.y);
    await expect(page.locator('.object-row')).toHaveCount(before + (tool === 'Ellipse' ? 1 : 2));
  }

  await page.getByRole('button', { name: 'Parabola', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);
});

test('geometry vectors translate points', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const a = { x: box.x + 280, y: box.y + 300 };
  const b = { x: box.x + 460, y: box.y + 240 };
  const c = { x: box.x + 280, y: box.y + 430 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [a, b, c]) await page.mouse.click(point.x, point.y);

  const rows = page.locator('.object-row');
  const before = await rows.count();
  await page.getByRole('button', { name: 'Vector', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(rows).toHaveCount(before + 1);
  await expect(rows.last()).toContainText('|v|');

  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await page.mouse.click(c.x, c.y);
  await page.mouse.click((a.x + b.x) / 2, (a.y + b.y) / 2);
  await expect(rows).toHaveCount(before + 2);
  await expect(rows.last()).toContainText('G(');
});

test('geometry vector products, magnitude, and scaling work', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const a = { x: box.x + 280, y: box.y + 300 };
  const b = { x: box.x + 400, y: box.y + 300 };
  const c = { x: box.x + 280, y: box.y + 390 };
  const d = { x: box.x + 360, y: box.y + 450 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [a, b, c, d]) await page.mouse.click(point.x, point.y);
  await page.getByRole('button', { name: 'Vector', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.click(c.x, c.y);
  await page.mouse.click(d.x, d.y);

  const rows = page.locator('.object-row');
  const before = await rows.count();
  const firstVector = { x: a.x + (b.x - a.x) * 0.25, y: a.y };
  const firstMidpoint = { x: (a.x + b.x) / 2, y: a.y };
  const secondMidpoint = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };

  await page.getByRole('button', { name: 'Dot product', exact: true }).click();
  await page.mouse.click(firstVector.x, firstVector.y);
  await page.mouse.click(secondMidpoint.x, secondMidpoint.y);
  await expect(rows).toHaveCount(before + 1);
  await expect(rows.last()).toContainText('dot');

  await page.getByRole('button', { name: 'Cross product', exact: true }).click();
  await page.mouse.click(firstVector.x, firstVector.y);
  await page.mouse.click(secondMidpoint.x, secondMidpoint.y);
  await expect(rows).toHaveCount(before + 2);
  await expect(rows.last()).toContainText('cross');

  await page.getByRole('button', { name: 'Magnitude', exact: true }).click();
  await page.mouse.click(firstMidpoint.x, firstMidpoint.y);
  await expect(rows).toHaveCount(before + 3);
  await expect(rows.last()).toContainText('magnitude');

  await page.getByRole('button', { name: 'Scale vector', exact: true }).click();
  await page.mouse.click(firstVector.x, firstVector.y);
  await expect(rows).toHaveCount(before + 4);
  await expect(rows.last()).toContainText('|v|');
});

test('geometry reflects, translates, rotates, and dilates whole objects', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const p1 = { x: box.x + 260, y: box.y + 240 };
  const p2 = { x: box.x + 440, y: box.y + 240 };
  const m1 = { x: box.x + 260, y: box.y + 420 };
  const m2 = { x: box.x + 440, y: box.y + 420 };
  const v1 = { x: box.x + 560, y: box.y + 300 };
  const v2 = { x: box.x + 700, y: box.y + 300 };
  const center = { x: box.x + 260, y: box.y + 600 };
  const points = [p1, p2, m1, m2, v1, v2, center];
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of points) await page.mouse.click(point.x, point.y);

  const rows = page.locator('.object-row');
  await page.getByRole('button', { name: 'Segment', exact: true }).click();
  await page.mouse.click(p1.x, p1.y);
  await page.mouse.click(p2.x, p2.y);
  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await page.mouse.click(m1.x, m1.y);
  await page.mouse.click(m2.x, m2.y);
  await page.getByRole('button', { name: 'Vector', exact: true }).click();
  await page.mouse.click(v1.x, v1.y);
  await page.mouse.click(v2.x, v2.y);

  const before = await rows.count();
  const source = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const mirror = { x: (m1.x + m2.x) / 2, y: (m1.y + m2.y) / 2 };
  const vector = { x: (v1.x + v2.x) / 2, y: (v1.y + v2.y) / 2 };

  await page.getByRole('button', { name: 'Reflect', exact: true }).click();
  await page.mouse.click(source.x, source.y);
  await page.mouse.click(mirror.x, mirror.y);
  await expect(rows).toHaveCount(before + 1);

  await page.getByRole('button', { name: 'Translate', exact: true }).click();
  await page.mouse.click(source.x, source.y);
  await page.mouse.click(vector.x, vector.y);
  await expect(rows).toHaveCount(before + 2);

  await page.getByRole('button', { name: 'Rotate', exact: true }).click();
  await expect(page.getByLabel('Angle (°)')).toHaveValue('90');
  await page.getByLabel('Angle (°)').fill('45');
  await page.mouse.click(source.x, source.y);
  await page.mouse.click(center.x, center.y);
  await expect(rows).toHaveCount(before + 3);

  await page.getByRole('button', { name: 'Dilate', exact: true }).click();
  await page.getByLabel('Factor').fill('1.5');
  await page.mouse.click(source.x, source.y);
  await page.mouse.click(center.x, center.y);
  await expect(rows).toHaveCount(before + 4);
  await expect(rows.last()).toContainText('length');
});

test('geometry loci and traces follow glider-driven points', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const a = { x: box.x + 260, y: box.y + 300 };
  const b = { x: box.x + 520, y: box.y + 300 };
  const c = { x: box.x + 300, y: box.y + 460 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [a, b, c]) await page.mouse.click(point.x, point.y);

  await page.getByRole('button', { name: 'Line', exact: true }).click();
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);

  const gliderAt = { x: box.x + 380, y: box.y + 300 };
  await page.getByRole('button', { name: 'Point on object', exact: true }).click();
  await page.mouse.click(gliderAt.x, gliderAt.y);

  const dependentAt = { x: (gliderAt.x + c.x) / 2, y: (gliderAt.y + c.y) / 2 };
  await page.getByRole('button', { name: 'Midpoint', exact: true }).click();
  await page.mouse.click(gliderAt.x, gliderAt.y);
  await page.mouse.click(c.x, c.y);

  const rows = page.locator('.object-row');
  const before = await rows.count();
  await page.getByRole('button', { name: 'Locus', exact: true }).click();
  await page.mouse.click(dependentAt.x, dependentAt.y);
  await page.mouse.click(gliderAt.x, gliderAt.y);
  await expect(rows).toHaveCount(before + 1);
  await expect(rows.last()).toContainText('locus');

  await page.getByRole('button', { name: 'Trace', exact: true }).click();
  await page.mouse.click(dependentAt.x, dependentAt.y);
  await expect(rows).toHaveCount(before + 2);
  const traceRow = rows.filter({ hasText: 'trace' });
  const beforeDrag = await traceRow.locator('.object-detail').textContent();

  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.mouse.move(gliderAt.x, gliderAt.y);
  await page.mouse.down();
  await page.mouse.move(gliderAt.x + 90, gliderAt.y, { steps: 8 });
  await page.mouse.up();
  await expect(traceRow.locator('.object-detail')).not.toHaveText(beforeDrag ?? '');
});

test('geometry text, dynamic measurement text, and style editing work', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const p = { x: box.x + 280, y: box.y + 260 };
  const q = { x: box.x + 480, y: box.y + 260 };
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  await page.mouse.click(p.x, p.y);
  await page.mouse.click(q.x, q.y);
  await page.getByRole('button', { name: 'Segment', exact: true }).click();
  await page.mouse.click(p.x, p.y);
  await page.mouse.click(q.x, q.y);

  const rows = page.locator('.object-row');
  const beforeText = await rows.count();
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await page.mouse.click(box.x + 300, box.y + 430);
  await expect(rows).toHaveCount(beforeText + 1);
  const textRow = rows.last();
  await expect(textRow).toContainText('Text');

  const content = page.locator('.style-editor textarea');
  await content.fill('Hello Geometrix');
  await expect(textRow).toContainText('Hello Geometrix');

  await page.locator('.style-editor input[type="color"]').fill('#ff0000');
  await expect(textRow.locator('.object-dot')).toHaveCSS('background-color', 'rgb(255, 0, 0)');

  await page.getByRole('button', { name: 'Dynamic text', exact: true }).click();
  await page.mouse.click((p.x + q.x) / 2, p.y);
  await expect(rows).toHaveCount(beforeText + 2);
  const dynamicRow = rows.last();
  await expect(dynamicRow).toContainText('=');
  const beforeDrag = await dynamicRow.locator('.object-detail').textContent();

  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.mouse.move(q.x, q.y);
  await page.mouse.down();
  await page.mouse.move(q.x + 80, q.y + 80, { steps: 6 });
  await page.mouse.up();
  await expect(dynamicRow.locator('.object-detail')).not.toHaveText(beforeDrag ?? '');
});

test('geometry imports and persists a background image', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();

  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.locator('input[type="file"][accept*="image"]').setInputFiles({
    name: 'red.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  const preview = page.getByRole('img', { name: 'Background preview' });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('src', /^data:image\/(webp|jpeg|png);base64,/);

  await page.getByLabel('Opacity').fill('1');
  await expect(page.getByLabel('Opacity')).toHaveValue('1');
  await page.getByLabel('X', { exact: true }).fill('1');
  await page.getByLabel('Y', { exact: true }).fill('-1');
  await page.getByLabel('W', { exact: true }).fill('8');
  await page.getByLabel('H', { exact: true }).fill('8');

  const redPixels = () =>
    page.locator('.canvas-area canvas').evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d')!;
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let index = 0; index < data.length; index += 16) {
        if ((data[index] ?? 0) > 150 && (data[index + 1] ?? 255) < 150) count += 1;
      }
      return count;
    });
  await expect.poll(redPixels).toBeGreaterThan(100);

  await page.waitForTimeout(900);
  await page.reload();
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await expect(page.getByRole('img', { name: 'Background preview' })).toBeVisible();
  await expect.poll(redPixels).toBeGreaterThan(100);

  await page.getByRole('button', { name: 'Remove background' }).click();
  await expect(page.getByRole('img', { name: 'Background preview' })).toBeHidden();
  expect(errors).toEqual([]);
});

test('geometry exports a standalone SVG with shapes and background', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#2d5da8';
    context.fillRect(0, 0, 32, 32);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.locator('input[type="file"][accept*="image"]').setInputFiles({
    name: 'blue.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await expect(page.getByRole('img', { name: 'Background preview' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('.topbar button[aria-label="Export SVG"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.svg$/);
  const path = await download.path();
  const svg = await readFile(path!, 'utf8');
  expect(svg).toContain('<svg');
  expect(svg).toContain('<title>Untitled exploration</title>');
  expect(svg).toContain('<polygon');
  expect(svg).toContain('<circle');
  expect(svg).toContain('<line');
  expect(svg).toContain('<text');
  expect(svg).toContain('<image href="data:image/');
  expect(svg).toContain('stroke="#');
  expect(svg).toContain('stroke-width="2"');
  expect(svg.endsWith('</svg>')).toBe(true);
});

test('geometry imports native GeoGebra .ggb archives', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<geogebra format="5.0">
  <construction title="Native GGB">
    <element type="point" label="A"><coords x="1" y="2" z="1"/><objColor r="1" g="0" b="0"/></element>
    <element type="point" label="B" visible="false"><coords x="4" y="2" z="1"/></element>
    <element type="segment" label="s"><start-point x="1" y="2" z="1"/><end-point x="4" y="2" z="1"/></element>
    <element type="circle" label="c"><center-point x="1" y="2" z="1"/><point-on-circle x="4" y="2" z="1"/></element>
    <element type="polygon" label="poly1"><point x="0" y="0" z="1"/><point x="3" y="0" z="1"/><point x="0" y="3" z="1"/></element>
    <element type="text" label="t1"><content val="Imported GeoGebra"/><coords x="0" y="4" z="1"/></element>
    <element type="function" label="f"><expression exp="x^3" type="explicit"/></element>
    <element type="numeric" label="a"><value val="2"/></element>
    <element type="image" label="unsupported"><coords x="0" y="0" z="1"/></element>
  </construction>
</geogebra>`;
  const archive = Buffer.from(zipSync({ 'geogebra.xml': strToU8(xml) }));
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();
  const input = page.locator('input[type="file"][accept*=".ggb"]');
  await input.setInputFiles({ name: 'sample.ggb', mimeType: 'application/zip', buffer: archive });
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 13);
  await expect(page.locator('.object-name').filter({ hasText: /^A2$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^B2$/ })).toHaveCount(1);
  await expect(page.locator('.toast')).toContainText('Imported 13 objects and 2 expressions');
  await page.locator('.rail__item[aria-label="Graph"]').click();
  await expect(page.locator('.expr-row')).toHaveCount(4);

  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const after = await page.locator('.object-row').count();
  await input.setInputFiles({
    name: 'invalid.ggb',
    mimeType: 'application/zip',
    buffer: Buffer.from('not a zip'),
  });
  await expect(page.locator('.toast')).toContainText('Could not import that GeoGebra file');
  await expect(page.locator('.object-row')).toHaveCount(after);
  expect(errors).toEqual([]);
});

test('geometry imports native Geometer\u2019s Sketchpad .gsp files', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();
  const input = page.locator('input[type="file"][accept*=".gsp"]');
  await input.setInputFiles({
    name: 'sketch.gsp',
    mimeType: 'application/octet-stream',
    buffer: gspFile(),
  });
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 7);
  await expect(page.locator('.object-name').filter({ hasText: /^A2$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^B2$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^C2$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^note$/ })).toHaveCount(1);
  await expect(page.locator('.toast')).toContainText('Imported 7 objects (1 skipped)');

  const after = await page.locator('.object-row').count();
  await input.setInputFiles({
    name: 'invalid.gsp',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not a sketchpad file'),
  });
  await expect(page.locator('.toast')).toContainText('Could not import that Geometer');
  await expect(page.locator('.object-row')).toHaveCount(after);
  expect(errors).toEqual([]);
});

test('geometry exports and imports GeoJSON features', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export GeoJSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.geojson$/);
  const path = await download.path();
  const geojson = await readFile(path!, 'utf8');
  const parsed = JSON.parse(geojson);
  expect(parsed.type).toBe('FeatureCollection');
  expect(parsed.features.length).toBeGreaterThanOrEqual(8);
  expect(
    parsed.features.some((feature: { geometry: { type: string } }) => feature.geometry.type === 'Polygon'),
  ).toBe(true);
  expect(
    parsed.features.some((feature: { geometry: { type: string } }) => feature.geometry.type === 'LineString'),
  ).toBe(true);
  expect(
    parsed.features.some((feature: { geometry: { type: string } }) => feature.geometry.type === 'Point'),
  ).toBe(true);
  expect(parsed.features[0].properties).toHaveProperty('color');

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('new');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();
  const importFile = () =>
    page.locator('input[type="file"][accept*=".geojson"]').setInputFiles({
      name: 'shapes.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(geojson, 'utf8'),
    });
  await importFile();
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 17);
  await expect(page.locator('.object-name').filter({ hasText: /^A2$/ })).toHaveCount(1);
  await importFile();
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 34);
  expect(errors).toEqual([]);
});

test('geometry runs a transactional command script', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await page.getByRole('button', { name: 'Geometry command script' }).click();
  const script = page.locator('.geometry-script__input');
  await script.fill(
    [
      '# end-to-end script',
      'clear',
      'point A -2 0',
      'point B 2 0',
      'segment s A B',
      'circle c A B',
      'midpoint M A B',
      'polygon P A B M',
      'text T -1 -2 "Hello geometry"',
      'color s #2D5DA8',
      'title Scripted geometry',
      'graph y = x^2',
    ].join('\n'),
  );
  await page.getByRole('button', { name: 'Run script' }).click();
  await expect(script).toBeHidden();
  await expect(page.locator('.object-row')).toHaveCount(7);
  await expect(page.locator('.object-name').filter({ hasText: /^s$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^T$/ })).toHaveCount(1);
  await expect(page.locator('.topbar__title')).toHaveValue('Scripted geometry');

  await page.locator('.rail__item[aria-label="Graph"]').click();
  await expect(page.locator('.expr-row')).toHaveCount(3);
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();

  await page.getByRole('button', { name: 'Geometry command script' }).click();
  await script.fill('segment broken A Missing');
  await page.getByRole('button', { name: 'Run script' }).click();
  await expect(page.getByRole('alert')).toContainText('Line 1');
  await expect(page.locator('.object-row')).toHaveCount(before);
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(errors).toEqual([]);
});

test('geometry copies and replays the construction protocol', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await page.getByRole('tab', { name: 'Construction protocol' }).click();
  const count = await page.locator('.protocol-list li').count();
  expect(count).toBeGreaterThan(2);

  await page.getByRole('button', { name: 'Copy geometry workbook' }).click();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain('"objects"');
  expect(clipboard).toContain('"type": "point"');

  await page.getByRole('button', { name: 'Replay construction' }).click();
  await expect(page.locator('.geometry-hint__count')).toContainText(`/${count}`);
  await page.waitForTimeout(700);
  await expect(page.getByRole('button', { name: 'Stop replay' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop replay' }).click();
  await expect(page.getByRole('button', { name: 'Replay construction' })).toBeVisible();
});

test('geometry workbook imports into a new document with remapped ids', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await page.locator('.object-row').filter({ hasText: 'M' }).first().click();
  await page.getByRole('button', { name: 'Record tool' }).click();
  await expect(page.locator('.macro-row')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Construction protocol' }).click();

  await page.getByRole('button', { name: 'Copy geometry workbook' }).click();
  let workbook = '';
  await expect
    .poll(async () => {
      workbook = await page.evaluate(() => navigator.clipboard.readText());
      return workbook;
    })
    .toContain('"macros"');

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('new');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();
  const importFile = () =>
    page.locator('input[type="file"][accept="application/json,.json"]').setInputFiles({
      name: 'workbook.json',
      mimeType: 'application/json',
      buffer: Buffer.from(workbook, 'utf8'),
    });
  await page.getByRole('tab', { name: 'Construction protocol' }).click();
  await importFile();
  await page.getByRole('tab', { name: 'Objects', exact: true }).click();
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 8);
  await expect(page.locator('.object-name').filter({ hasText: /^A2$/ })).toHaveCount(1);
  await expect(page.locator('.macro-row')).toHaveCount(1);
  await expect(page.locator('.macro-row')).toContainText('Tool 1');

  await page.getByRole('tab', { name: 'Construction protocol' }).click();
  await importFile();
  await page.getByRole('tab', { name: 'Objects', exact: true }).click();
  await expect.poll(() => page.locator('.object-row').count()).toBe(before + 16);
  await expect(page.locator('.macro-row')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('geometry records and inserts a custom construction tool', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const before = await page.locator('.object-row').count();
  await page.locator('.object-row').filter({ hasText: 'M' }).first().click();
  await page.getByRole('button', { name: 'Record tool' }).click();
  await expect(page.locator('.macro-row')).toHaveCount(1);
  await expect(page.locator('.macro-row')).toContainText('Tool 1');
  await expect(page.locator('.macro-row')).toContainText('3 objects');
  await page.locator('.macro-row').getByRole('button', { name: 'Insert' }).click();
  await expect(page.locator('.object-row')).toHaveCount(before + 3);
  await expect(page.locator('.macro-row')).toContainText('1 uses');
  expect(errors).toEqual([]);
});

test('geometry intersection stays linked when a parent moves', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const p1 = { x: box.x + 220, y: box.y + 180 };
  const p2 = { x: box.x + 420, y: box.y + 380 };
  const p3 = { x: box.x + 220, y: box.y + 380 };
  const p4 = { x: box.x + 420, y: box.y + 180 };

  await page.getByRole('button', { name: 'Point', exact: true }).click();
  for (const point of [p1, p2, p3, p4]) await page.mouse.click(point.x, point.y);

  const before = await page.locator('.object-row').count();
  await page.getByRole('button', { name: 'Segment', exact: true }).click();
  await page.mouse.click(p1.x, p1.y);
  await page.mouse.click(p2.x, p2.y);
  await page.mouse.click(p3.x, p3.y);
  await page.mouse.click(p4.x, p4.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 2);

  await page.getByRole('button', { name: 'Intersection', exact: true }).click();
  const crossing = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  await page.mouse.click(crossing.x, crossing.y);
  await page.mouse.click(crossing.x, crossing.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);

  const intersection = page.locator('.object-row').filter({
    has: page.locator('.object-name', { hasText: /^H$/ }),
  });
  await expect(intersection).toHaveCount(1);
  const beforeDrag = await intersection.locator('.object-detail').textContent();

  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.mouse.move(p1.x + 30, p1.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect(intersection.locator('.object-detail')).not.toHaveText(beforeDrag ?? '');
});

test('geometry sketchpad example loads linked constructions', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Sketchpad constructions');
  await expect(page.locator('.object-row')).toHaveCount(12);
  await expect(page.locator('.object-name').filter({ hasText: /^G$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^P$/ })).toHaveCount(1);
  const circle = page.locator('.object-row').filter({
    has: page.locator('.object-name', { hasText: /^k$/ }),
  });
  await expect(circle).toHaveCount(1);
  await expect(circle.locator('.object-detail')).not.toContainText('((');
});

test('geometry sketchpad constructions stay linked', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  const canvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  const first = { x: box.x + 120, y: box.y + 120 };
  const second = { x: box.x + 260, y: box.y + 220 };
  const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
  const quarter = {
    x: first.x + (second.x - first.x) * 0.25,
    y: first.y + (second.y - first.y) * 0.25,
  };
  const threeQuarters = {
    x: first.x + (second.x - first.x) * 0.75,
    y: first.y + (second.y - first.y) * 0.75,
  };

  await page.getByRole('button', { name: 'Point', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(second.x, second.y);

  const before = await page.locator('.object-row').count();
  await page.getByRole('button', { name: 'Segment', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(second.x, second.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 1);

  await page.getByRole('button', { name: 'Point on object', exact: true }).click();
  await page.mouse.click(midpoint.x, midpoint.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 2);

  const glider = page.locator('.object-row').filter({ hasText: 'F' });
  await expect(glider).toHaveCount(1);
  const beforeDrag = await glider.locator('.object-detail').textContent();

  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.mouse.move(midpoint.x, midpoint.y);
  await page.mouse.down();
  await page.mouse.move(quarter.x, quarter.y, { steps: 6 });
  await page.mouse.up();
  await expect(glider.locator('.object-detail')).not.toHaveText(beforeDrag ?? '');

  await page.getByRole('button', { name: 'Reflect', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(threeQuarters.x, threeQuarters.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);

  await page.getByRole('button', { name: 'Perp. bisector', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(second.x, second.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 4);
});
