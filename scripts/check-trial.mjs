// 断网用 file:// 打开试玩包，六类各开一局，确认能进入游戏且无报错。
import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';

const URL_ = pathToFileURL('dist-trial/一句话游戏机.html').href;
const IDEAS = {
  card: '地牢里抽牌打怪',
  build: '经营一座面包店',
  grid: '潜行盗宝，躲开守卫',
  dice: '酒馆里的骰子对决',
  rhythm: '节奏音游跟着鼓点打歌',
  puzzle: '点灯解谜机关',
};
const browser = await chromium.launch();
let bad = 0;
for (const [kind, idea] of Object.entries(IDEAS)) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, offline: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  await page.fill('.idea-input', idea);
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await page.getByRole('button', { name: /开始游戏/ }).click();
  const ok = await page
    .locator(`.${kind}game`)
    .waitFor({ timeout: 8000 })
    .then(
      () => true,
      () => false
    );
  // 本地文件里复制分享：给句子和种子，不能出现带本机路径的链接
  let leak = false;
  if (kind === 'dice') {
    await page.goto('about:blank');
    await page.goto(URL_);
    await page.fill('.idea-input', idea);
    await page.getByRole('button', { name: /生成游戏/ }).click();
    await page.getByRole('button', { name: /复制分享链接/ }).click();
    const body = await page.locator('body').innerText();
    leak = !body.includes('种子') || /#g=|null\//.test(body);
    console.log(leak ? 'FAIL' : 'PASS', 'share-from-file');
  }
  if (!ok || errors.length || leak) bad++;
  console.log(ok && !errors.length ? 'PASS' : 'FAIL', kind, errors.slice(0, 2).join(' | '));
  await ctx.close();
}
await browser.close();
process.exitCode = bad ? 1 : 0;
