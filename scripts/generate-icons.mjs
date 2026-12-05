import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const source = readFileSync('public/favicon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
for (const size of [192, 512, 180]) {
  await page.setViewportSize({ width: size, height: size });
  const svg = source.replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`,
  );
  await page.screenshot({
    path: `public/icon-${size}.png`,
    omitBackground: true,
    clip: { x: 0, y: 0, width: size, height: size },
  });
}
await page.close();
await browser.close();
console.log('Generated public/icon-192.png, public/icon-512.png, public/icon-180.png');
