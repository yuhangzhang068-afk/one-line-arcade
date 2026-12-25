import { test, expect } from '@playwright/test';

test.describe('一句话游戏机 冒烟', () => {
  test('首页加载并可生成、启动骰子对决', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('一句话游戏机');
    await page.locator('.idea-input').fill('来一场骰子赌局，掷骰子对决');
    await page.getByRole('button', { name: /生成游戏/ }).click();
    await expect(page.getByText(/骰子对决/).first()).toBeVisible();
    await page.getByRole('button', { name: /开始游戏/ }).click();
    await expect(page.locator('.dicegame')).toBeVisible();
    await expect(page.locator('.dice-actions button')).toHaveCount(3);
    await page.locator('.dice-actions button').first().click();
    await expect(page.locator('.dicegame')).toBeVisible();
  });

  test('非法分享码不崩溃并回到大厅', async ({ page }) => {
    await page.goto('/#g=%%%bad');
    await expect(page.locator('h1')).toContainText('一句话游戏机');
    await expect(page.locator('.idea-input')).toBeVisible();
  });

  test('同一种子两次解析生成一致配置', async ({ page }) => {
    await page.goto('/');
    const box = page.locator('.seed-input');
    const gen = async () => {
      await page.locator('.idea-input').fill('七层地下城卡牌');
      await box.fill('2024');
      await page.getByRole('button', { name: /生成游戏/ }).click();
      await expect(page.locator('.preview-detail')).toBeVisible();
      return page.locator('.preview-detail').innerText();
    };
    const a = await gen();
    const b = await gen();
    expect(a).toBe(b);
  });
});

test('打开分享链接后能回到大厅，不被拉回游戏', async ({ page }) => {
  await page.goto('/');
  await page.fill('.idea-input', '酒馆里的骰子对决');
  await page.getByRole('button', { name: /生成游戏/ }).click();
  await page.getByRole('button', { name: /复制分享链接/ }).click();
  const url = (await page.locator('.share-card .share-url').innerText()).trim();
  await page.goto('about:blank');
  await page.goto(url);
  await page.locator('.dicegame').waitFor();
  await page.getByRole('button', { name: /大厅/ }).click();
  await page.waitForTimeout(500);
  await expect(page.locator('.idea-input')).toBeVisible();
});
