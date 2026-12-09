import { expect, test } from '@playwright/test';

async function openExample(page: import('@playwright/test').Page, title: string) {
  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: title }).click();
  await page.waitForTimeout(500);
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

test('CAS formats approximate transcendental roots as decimals', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail__item[aria-label="CAS"]').click();
  await page.locator('.cas-input').fill('sin(x)+x=4');
  await page.getByRole('button', { name: 'Solve', exact: true }).click();
  await page.getByRole('button', { name: 'Compute', exact: true }).click();
  await expect(page.locator('.cas-result')).toContainText('4.9676');
  await expect(page.locator('.cas-result')).not.toContainText('49676080205894818029');
  await expect(page.locator('.cas-output-line')).toContainText('4.9676');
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

test('geometry sketchpad example loads linked constructions', async ({ page }) => {
  await page.goto('/');
  await openExample(page, 'Sketchpad constructions');
  await expect(page.locator('.object-row')).toHaveCount(12);
  await expect(page.locator('.object-name').filter({ hasText: /^G$/ })).toHaveCount(1);
  await expect(page.locator('.object-name').filter({ hasText: /^P$/ })).toHaveCount(1);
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

  await page.getByRole('button', { name: 'Reflect point', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(threeQuarters.x, threeQuarters.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 3);

  await page.getByRole('button', { name: 'Perp. bisector', exact: true }).click();
  await page.mouse.click(first.x, first.y);
  await page.mouse.click(second.x, second.y);
  await expect(page.locator('.object-row')).toHaveCount(before + 4);
});
