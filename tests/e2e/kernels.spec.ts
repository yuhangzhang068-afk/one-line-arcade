import { test, expect } from '@playwright/test';

const KERNELS: [string, string][] = [
  ['地牢里抽牌打怪，每层一个首领', '.cardgame'],
  ['在中世纪经营一座面包店', '.buildgame'],
  ['潜行盗宝，躲开守卫', '.gridgame'],
  ['赛博朋克酒馆里的骰子对决', '.dicegame'],
  ['来一场节奏音游，跟着节拍打歌', '.rhythmgame'],
  ['地牢里的点灯解谜机关', '.puzzlegame'],
];

async function launch(page: import('@playwright/test').Page, idea: string, seed = '2026') {
  await page.goto('/');
  await page.locator('.idea-input').fill(idea);
  await page.locator('.seed-input').fill(seed);
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await expect(page.locator('.preview-detail')).toBeVisible();
  await page.getByRole('button', { name: /开始游戏/ }).click();
}

for (const [idea, root] of KERNELS) {
  test(`六种内核均可生成并启动：${root}`, async ({ page }) => {
    await launch(page, idea);
    await expect(page.locator(root)).toBeVisible();
  });
}

test('分享弹层给出二维码与链接，且不再弹原生对话框', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', async (d) => {
    dialogs.push(d.message());
    await d.dismiss();
  });
  await page.goto('/');
  await page.locator('.idea-input').fill('赛博朋克酒馆里的骰子对决');
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await expect(page.locator('.preview-detail')).toBeVisible();
  await page.getByRole('button', { name: /复制分享链接/ }).click();
  await expect(page.locator('.share-card')).toBeVisible();
  await expect(page.locator('.share-qr img')).toBeVisible();
  await expect(page.locator('.share-url')).toContainText('#g=');
  expect(dialogs).toEqual([]);
});

test('深浅主题切换写入 data-theme 并持久化', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: '切换深色或浅色主题' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('骰子局可打到结算，并能带着上一句回到大厅', async ({ page }) => {
  await launch(page, '赛博朋克酒馆里的骰子对决', '2027');
  for (let i = 0; i < 60; i++) {
    if (
      await page
        .locator('.overlay')
        .isVisible()
        .catch(() => false)
    )
      break;
    const btn = page.locator('.dice-actions button').first();
    if (!(await btn.isEnabled().catch(() => false))) break;
    await btn.click();
  }
  await expect(page.locator('.overlay')).toBeVisible();
  await page.getByRole('button', { name: '改一句再玩' }).click();
  await expect(page.locator('h1')).toContainText('一句话游戏机');
  await expect(page.locator('.idea-input')).toHaveValue('赛博朋克酒馆里的骰子对决');
});

test('大厅与骰子页无横向溢出', async ({ page }) => {
  await page.goto('/');
  const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(1);
  await launch(page, '赛博朋克酒馆里的骰子对决');
  expect(await overflow()).toBeLessThanOrEqual(1);
});

test('断网后仍可重新打开（PWA 离线缓存）', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForTimeout(400);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toContainText('一句话游戏机');
  await expect(page.locator('.idea-input')).toBeVisible();
  await context.setOffline(false);
});

test('今日卡带同一天两次打开是同一局', async ({ page }) => {
  const play = async () => {
    await page.goto('/');
    await page.getByRole('button', { name: '今日卡带' }).click();
    await expect(page.locator('.idea-input')).toHaveCount(0);
    return page.locator('body').innerText();
  };
  const first = await play();
  expect(await play()).toBe(first);
});

test('复制出的压缩链接能直接开局', async ({ page }) => {
  await page.goto('/');
  await page.fill('.idea-input', '地牢里抽牌打怪');
  await page.fill('.seed-input', '99');
  await page.click('button:has-text("投币压带")');
  await page.click('button:has-text("复制分享链接")');
  await expect(page.locator('.share-url')).toContainText('#g=z.');
  const url = (await page.locator('.share-url').innerText()).trim();
  await page.goto('about:blank');
  await page.goto(url);
  await expect(page.locator('.idea-input')).toHaveCount(0);
  await expect(page.locator('body')).toContainText('地牢');
});
