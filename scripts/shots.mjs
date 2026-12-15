// 实机截图与短录屏脚本（Playwright Chromium + vite preview）。用法：node scripts/shots.mjs
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4320;
const srv = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
mkdirSync('docs/screenshots', { recursive: true });
try {
  await new Promise((r) => setTimeout(r, 2000));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1024, height: 660 },
    recordVideo: { dir: 'docs/screenshots', size: { width: 1024, height: 660 } },
  });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.locator('h1').waitFor();
  await page.screenshot({ path: 'docs/screenshots/01-lobby.png' });
  await page.locator('.idea-input').fill('来一场骰子赌局，掷骰子对决');
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'docs/screenshots/02-parse-dice.png' });
  await page.getByRole('button', { name: /开始游戏/ }).click();
  await page.locator('.dicegame').waitFor();
  await page.waitForTimeout(300);
  await page.locator('.dice-actions button').first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'docs/screenshots/03-dice-game.png' });
  await page.getByRole('button', { name: '← 大厅' }).click();
  await page.locator('.idea-input').fill('一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。');
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /开始游戏/ }).click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'docs/screenshots/04-card-game.png' });
  const video = page.video();
  await ctx.close();
  if (video) await video.saveAs('docs/screenshots/demo.webm');
  await browser.close();
  console.log('shots done');
} finally {
  srv.kill('SIGTERM');
}
