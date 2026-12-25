// 由 public/icons/icon.svg 用 Playwright 渲染出 192/512 两张 PNG 应用图标（PWA manifest 需要）。
// 用法：PLAYWRIGHT_BROWSERS_PATH=.cache/ms-playwright node scripts/pwa-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0;background:#ff6a1a">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`
  );
  await page.screenshot({ path: `public/icons/icon-${size}.png` });
  await page.close();
}
await browser.close();
console.log('wrote public/icons/icon-192.png, icon-512.png');
