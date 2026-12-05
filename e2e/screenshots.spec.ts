import { expect, test } from '@playwright/test';

async function openExample(page: import('@playwright/test').Page, workspace: string, title: string) {
  await page.locator(`.rail__item[aria-label="${workspace}"]`).click();
  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: title }).click();
  await page.waitForTimeout(1200);
  await page.waitForTimeout(2600);
}

test('capture curated screenshots', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1200);

  await openExample(page, 'Graph', 'Polar rose');
  await page.screenshot({ path: 'docs/screenshots/graph-polar-light.png' });

  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: 'Implicit heart' }).click();
  await page.waitForTimeout(1200);
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'docs/screenshots/graph-heart-light.png' });

  await page.locator('.panel__header button[aria-label="Open examples"]').click();
  await page.locator('.example-card', { hasText: 'Regression Lab' }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('tab', { name: /Data/ }).click();
  await page.waitForTimeout(3200);
  await page.screenshot({ path: 'docs/screenshots/graph-regression-light.png' });

  await openExample(page, 'Geometry', 'Linked triangle');
  await page.screenshot({ path: 'docs/screenshots/geometry-light.png' });

  await openExample(page, '3D', 'Ripple surface');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'docs/screenshots/three-light.png' });

  await openExample(page, 'CAS', 'Symbolic starter');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'docs/screenshots/cas-light.png' });

  await openExample(page, 'Graph', 'Polar rose');
  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="dark"]').click();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'docs/screenshots/graph-dark.png' });

  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="light"]').click();
  await page.getByRole('button', { name: 'Close dialog' }).click();
});

test('capture mobile screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'docs/screenshots/mobile-canvas.png' });
  await page.locator('.panel-toggle').click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: 'docs/screenshots/mobile-panel.png' });
  await expect(page.locator('.workspace-panel')).toHaveClass(/is-open/);
});
