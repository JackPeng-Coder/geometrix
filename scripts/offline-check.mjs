import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await page.goto('http://127.0.0.1:4174/geometrix/');
await page.waitForSelector('.topbar__wordmark');
await page.waitForTimeout(2500);

const controlled = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return false;
  const registration = await navigator.serviceWorker.getRegistration();
  return Boolean(registration?.active);
});
console.log('serviceWorkerActive=', controlled);

await context.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('.topbar__wordmark', { timeout: 20000 });
const title = await page.textContent('.topbar__wordmark');
const hasCanvas = await page.locator('.canvas-area canvas').count();
console.log('offlineTitle=', title);
console.log('offlineCanvas=', hasCanvas);
console.log('offlineOk=', title === 'Geometrix' && hasCanvas > 0);
await browser.close();
