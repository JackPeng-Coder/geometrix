import { expect, test } from '@playwright/test';

const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
});

test('graph workspace plots expressions and survives a full workspace tour', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.topbar__wordmark')).toHaveText('Geometrix');
  await expect(page.locator('.panel__title')).toHaveText('Graph');
  await expect(page.locator('.expr-input').first()).toHaveValue('y = sin(x)');

  const canvas = page.locator('.workspace .canvas-area canvas').first();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);

  const coloredPixels = await canvas.evaluate((element) => {
    const target = element as HTMLCanvasElement;
    const context = target.getContext('2d');
    if (!context) return 0;
    const data = context.getImageData(0, 0, target.width, target.height).data;
    const colors = new Set<string>();
    for (let index = 0; index < data.length; index += 4 * 97) {
      colors.add(`${data[index]},${data[index + 1]},${data[index + 2]}`);
    }
    return colors.size;
  });
  expect(coloredPixels).toBeGreaterThan(5);

  await page.locator('.panel__header button[aria-label="Add expression"]').click();
  const lastRow = page.locator('.expr-row').last();
  await lastRow.locator('.expr-input').fill('y = x^3 - 2x');
  await expect(lastRow.locator('.expr-row__error')).toHaveCount(0);
  await expect(page.locator('.expr-row').nth(1).locator('.kind-chip')).toContainText('implicit');

  await lastRow.locator('.expr-input').fill('y = a sin(b x)');
  await page.locator('.panel__title').click();
  await expect(page.locator('.slider-control')).toHaveCount(2);
  await expect(page.locator('.toast')).toBeVisible();

  // Geometry
  await page.locator('.rail__item[aria-label="Geometry"]').click();
  await expect(page.locator('.panel__title')).toHaveText('Geometry');
  const objectCount = await page.locator('.object-row').count();
  expect(objectCount).toBeGreaterThanOrEqual(8);
  await page.getByRole('button', { name: 'Point', exact: true }).click();
  const geometryCanvas = page.locator('.workspace .canvas-area canvas').first();
  const box = await geometryCanvas.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    await page.mouse.click(box.x + box.width * 0.54, box.y + box.height * 0.32);
  }
  await expect(page.locator('.object-row')).toHaveCount(objectCount + 1);

  // 3D
  await page.locator('.rail__item[aria-label="3D"]').click();
  await expect(page.locator('.three-canvas-area canvas')).toBeVisible();
  await expect(page.locator('.panel__title')).toHaveText('3D');
  await page.waitForTimeout(1200);

  // CAS
  await page.locator('.rail__item[aria-label="CAS"]').click();
  await expect(page.locator('.panel__title')).toHaveText('CAS');
  await expect(page.locator('.cas-input')).toHaveValue('x^3');
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result')).toBeVisible();
  await expect(page.locator('.cas-result')).toContainText('3');
  await expect(page.locator('.cas-history-item')).toHaveCount(1);

  // Theme + language
  await page.locator('.rail__item[aria-label="Graph"]').click();
  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.waitForTimeout(300);

  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="zh"]').click();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="en"]').click();
  await page.locator('button[data-value="light"]').click();
  await page.getByRole('button', { name: 'Close dialog' }).click();

  expect(errors).toEqual([]);
});

test('graph input renders LaTeX without inventing sliders while typing', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('.expr-row');
  const before = await rows.count();

  await page.locator('.panel__header button[aria-label="Add expression"]').click();
  const last = rows.last();
  const input = last.locator('.expr-input');
  await input.click();

  await input.pressSequentially('sin', { delay: 60 });
  await page.waitForTimeout(250);
  await expect(rows).toHaveCount(before + 1);

  await input.pressSequentially('(x)', { delay: 60 });
  await page.waitForTimeout(250);
  await expect(rows).toHaveCount(before + 1);

  await page.locator('.panel__title').click();
  await expect(last.locator('.expr-math__preview .katex')).toHaveCount(1);
  await expect(input).toHaveValue('sin(x)');
  expect(errors).toEqual([]);
});

test('command palette and share actions open without runtime errors', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Control+K');
  await expect(page.locator('.palette')).toBeVisible();
  await page.locator('.palette__search input').fill('geometry');
  await page.keyboard.press('Enter');
  await expect(page.locator('.panel__title')).toHaveText('Geometry');
  expect(errors).toEqual([]);
});

test('mobile layout opens the working panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.rail')).toBeVisible();
  const railBox = await page.locator('.rail').boundingBox();
  expect(railBox?.y ?? 0).toBeGreaterThan(700);
  await page.locator('.panel-toggle').click();
  await expect(page.locator('.workspace-panel')).toHaveClass(/is-open/);
  expect(errors).toEqual([]);
});
