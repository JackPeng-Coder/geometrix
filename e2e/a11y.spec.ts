import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function scan(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  if (results.violations.length) {
    console.log(
      JSON.stringify(
        results.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          help: violation.help,
          nodes: violation.nodes.map((node) => node.target),
        })),
        null,
        2,
      ),
    );
  }
  return results.violations;
}

test('core workspaces and dialogs pass the WCAG A/AA scan', async ({ page }) => {
  await page.goto('/');
  expect(await scan(page)).toEqual([]);

  for (const workspace of ['Geometry', '3D', 'CAS']) {
    await page.locator(`.rail__item[aria-label="${workspace}"]`).click();
    await page.waitForTimeout(400);
    expect(await scan(page)).toEqual([]);
  }

  await page.locator('.topbar button[data-action="settings"]').click();
  await page.waitForTimeout(400);
  expect(await scan(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+K');
  await page.locator('.palette__search input').fill('embed');
  await page.getByRole('button', { name: 'Copy embed code' }).click();
  await page.waitForTimeout(400);
  expect(await scan(page)).toEqual([]);
  await page.keyboard.press('Escape');

  await page.locator('.topbar button[data-action="settings"]').click();
  await page.locator('button[data-value="dark"]').click();
  await page.keyboard.press('Escape');
  for (const workspace of ['Graph', 'Geometry', '3D', 'CAS']) {
    await page.locator(`.rail__item[aria-label="${workspace}"]`).click();
    await page.waitForTimeout(400);
    expect(await scan(page)).toEqual([]);
  }
});
