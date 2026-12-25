// E2 / A4：模糊测试（redteam 扩充）。
// 覆盖坏存储 / 坏分享码与变异 / 非法种子 / 恶意与超长输入 / 损坏导入 / 连点 / 快速切换等；
// 每个用例独立浏览器上下文，pageerror 与 console error 均须为 0，应用不得白屏或进入错误页。
// 用法：先 npm run build，再 node scripts/redteam.mjs（脚本会自行启动 preview）。
import { inflateRawSync, deflateRawSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const PORT = Number(process.env.PORT ?? 4331);
const BASE = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}/`;
const OUT = 'docs/evidence/e2';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return true;
    } catch {
      /* retry */
    }
    await sleep(400);
  }
  return false;
}

const b64url = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');

async function healthy(p) {
  return p.evaluate(() => {
    const text = document.body.innerText || '';
    return {
      crash: text.includes('Something went wrong') || !document.querySelector('#root')?.children.length,
      home: !!document.querySelector('.arcade-machine'),
      game: document.querySelector('.game-host')?.className ?? null,
      toast: document.querySelector('.toast')?.textContent?.trim() ?? '',
      xss: !!window.__xss,
    };
  });
}

async function gotoHash(p, code, wait = 500) {
  await p.goto('about:blank');
  await p.goto(`${BASE}#g=${code}`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(wait);
  return healthy(p);
}

async function quickGenerate(p, idea, seed = '') {
  await p.fill('.idea-input', idea);
  if (seed !== '') await p.fill('.seed-input', seed);
  await p.click('button:has-text("投币压带")');
  await p.waitForSelector('.preview-detail', { timeout: 8000 });
}

const results = [];
async function run(name, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errs.push('console: ' + m.text());
  });
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await p.addInitScript(() => {
    window.__xss = false;
  });
  let ok = false;
  let detail = '';
  try {
    const r = await fn(p);
    ok = r.ok;
    detail = r.detail ?? '';
  } catch (e) {
    detail = 'throw: ' + String(e).split('\n')[0];
  }
  results.push({ name, ok: ok && errs.length === 0, detail, errs });
  console.log(
    `${ok && errs.length === 0 ? 'PASS' : 'FAIL'} ${name} :: ${detail}${errs.length ? ' | errs=' + errs.length : ''}`
  );
  await ctx.close();
}

let srv = null;
if (!process.env.BASE_URL) {
  srv = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
}

let browser = null;
try {
  if (!(await waitForServer())) throw new Error('preview server not ready: ' + BASE);
  browser = await chromium.launch();

  // 先取一份合法配置与分享码，用于后续变异与导入
  let baseCfg;
  let baseCode;
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await quickGenerate(p, '赛博朋克酒馆里的骰子对决', '4242');
    await p.click('button:has-text("复制分享链接")');
    await p.waitForSelector('.share-card .share-url');
    const url = (await p.locator('.share-card .share-url').innerText()).trim();
    const code = url.split('#g=')[1] ?? '';
    // 压缩链接先解开；后面的变异用例统一基于未压缩格式
    const json = code.startsWith('z.')
      ? inflateRawSync(Buffer.from(code.slice(2), 'base64url')).toString('utf8')
      : Buffer.from(code, 'base64url').toString('utf8');
    baseCfg = JSON.parse(json);
    baseCode = Buffer.from(json).toString('base64url');
    await ctx.close();
  }

  // ---------- 存储损坏 ----------
  await run('坏 JSON 作品库', async (p) => {
    await p.addInitScript(() => localStorage.setItem('ola.library.v2', '{bad json['));
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const shelf = await p
      .locator('.shelf-empty')
      .isVisible()
      .catch(() => false);
    const h = await healthy(p);
    return { ok: shelf && !h.crash, detail: `shelf-empty=${shelf}` };
  });
  await run('非法条目作品库', async (p) => {
    await p.addInitScript(() =>
      localStorage.setItem(
        'ola.library.v2',
        JSON.stringify([
          { id: 'x', savedAt: 1, config: { kind: 'card' } },
          { id: 5, savedAt: 'no', config: null },
          null,
          { id: 'y', savedAt: 2, config: { kind: 'card', seed: -1 } },
        ])
      )
    );
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const hasShelf = await p
      .locator('.shelf-items')
      .isVisible()
      .catch(() => false);
    if (hasShelf) {
      await p
        .locator('.shelf-item button:has-text("玩")')
        .first()
        .click()
        .catch(() => {});
      await p.waitForTimeout(400);
    }
    const h = await healthy(p);
    return { ok: !h.crash, detail: `hasShelf=${hasShelf} crash=${h.crash}` };
  });
  await run('作品库非数组与超量脏数据', async (p) => {
    const dirty = Array.from({ length: 400 }, (_, i) => ({ id: `x${i}`, savedAt: i, config: { kind: 'nope' } }));
    await p.addInitScript((d) => {
      localStorage.setItem('ola.library.v2', JSON.stringify(d));
    }, dirty);
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const h = await healthy(p);
    const shelfEmpty = await p
      .locator('.shelf-empty')
      .isVisible()
      .catch(() => false);
    await p.addInitScript(() => localStorage.setItem('ola.library.v2', JSON.stringify({ not: 'array' })));
    await p.reload({ waitUntil: 'networkidle' });
    const h2 = await healthy(p);
    return { ok: !h.crash && !h2.crash && shelfEmpty, detail: `empty=${shelfEmpty} crash=${h.crash || h2.crash}` };
  });
  await run('坏主题标记', async (p) => {
    const vals = ['purple', '', 'null', '<script>'];
    const got = [];
    for (const v of vals) {
      await p.addInitScript((x) => {
        try {
          if (location.protocol.startsWith('http')) localStorage.setItem('ola-theme', x);
        } catch {
          /* about:blank 等不可用页面忽略 */
        }
      }, v);
      await p.goto('about:blank');
      await p.goto(BASE, { waitUntil: 'networkidle' });
      const theme = await p.evaluate(() => document.documentElement.dataset.theme);
      got.push(theme);
    }
    return { ok: got.every((t) => t === 'dark' || t === 'light'), detail: 'themes=' + got.join(',') };
  });
  await run('坏 AI 设置与静音标记', async (p) => {
    await p.addInitScript(() => {
      localStorage.setItem('ola.ai.settings.v1', '{broken json');
      localStorage.setItem('ola-mute', 'maybe');
    });
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await quickGenerate(p, '骰子赌局');
    const h = await healthy(p);
    return { ok: !h.crash, detail: `preview-ok=${!!(await p.locator('.preview-detail').count())}` };
  });
  await run('AI 设置为畸形对象值', async (p) => {
    await p.addInitScript(() => {
      localStorage.setItem(
        'ola.ai.settings.v1',
        JSON.stringify({ enabled: false, baseUrl: 123, apiKey: null, model: ['x'] })
      );
      localStorage.setItem('ola-mute', '1');
    });
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await quickGenerate(p, '地牢里的点灯解谜机关');
    const h = await healthy(p);
    return { ok: !h.crash, detail: 'generated=' + (await p.locator('.preview-detail').isVisible()) };
  });

  // ---------- 分享码 ----------
  await run('损坏分享码 #g=!!!', async (p) => {
    const h = await gotoHash(p, '!!!not-base64!!!');
    return { ok: h.home && !!h.toast && !h.crash, detail: `home=${h.home} toast=${JSON.stringify(h.toast)}` };
  });
  await run('截断分享码 #g=eyJ', async (p) => {
    const h = await gotoHash(p, 'eyJ');
    return { ok: h.home && !h.crash, detail: `home=${h.home} toast=${JSON.stringify(h.toast)}` };
  });
  await run('空/超长/怪异分享码', async (p) => {
    const variants = ['', 'A'.repeat(50000), '%%%%', '😀😀😀', 'eyJfX3Byb3RvX18i'];
    const bad = [];
    for (const v of variants) {
      const h = await gotoHash(p, v, 350);
      if (h.crash || h.xss || !h.home) bad.push({ v: v.slice(0, 12), h });
    }
    return { ok: bad.length === 0, detail: `variants=${variants.length} bad=${JSON.stringify(bad)}` };
  });
  await run('损坏压缩码与解压炸弹', async (p) => {
    const bomb = 'z.' + deflateRawSync(Buffer.from(JSON.stringify('x'.repeat(5_000_000)))).toString('base64url');
    const bad = [];
    for (const v of ['z.', 'z.!!!', 'z.AAAA', bomb]) {
      const h = await gotoHash(p, v, 600);
      if (h.crash || !h.home || !h.toast) bad.push({ v: v.slice(0, 12), h });
    }
    return { ok: bad.length === 0, detail: `bad=${JSON.stringify(bad)}` };
  });
  await run('非对象/缺字段/未知内核分享码', async (p) => {
    const codes = [
      b64url(null),
      b64url([]),
      b64url('str'),
      b64url(123),
      b64url({}),
      b64url({ kind: 'card' }),
      b64url({ ...baseCfg, kind: 'hacked' }),
      b64url({ ...baseCfg, seed: -999999 }),
      b64url({ ...baseCfg, rounds: 1e12 }),
      b64url({ ...baseCfg, enemy: { ...baseCfg.enemy, hp: -5 } }),
      b64url({ __proto__: { polluted: true }, ...baseCfg }),
    ];
    const bad = [];
    for (const c of codes) {
      const h = await gotoHash(p, c, 400);
      if (h.crash || h.xss || !(h.home || h.game)) bad.push({ code: c.slice(0, 18), h });
    }
    return { ok: bad.length === 0, detail: `codes=${codes.length} bad=${JSON.stringify(bad)}` };
  });
  await run('XSS 标题分享码', async (p) => {
    const c = b64url({ ...baseCfg, title: '<img src=x onerror="window.__xss=true">' });
    const h = await gotoHash(p, c, 450);
    return { ok: !h.crash && !h.xss && (h.home || h.game), detail: `home=${h.home} game=${h.game} xss=${h.xss}` };
  });
  await run('合法分享码 25 种随机变异', async (p) => {
    const variants = [];
    variants.push(baseCode.slice(0, Math.max(1, Math.floor(baseCode.length / 2))));
    variants.push(baseCode.slice(0, baseCode.length - 1));
    variants.push(baseCode.slice(1));
    variants.push('A'.repeat(2000) + baseCode);
    variants.push(baseCode.slice(0, 20) + '!!!' + baseCode.slice(20));
    const idxs = [0, 1, 5, Math.floor(baseCode.length / 4), Math.floor(baseCode.length / 2), baseCode.length - 2];
    for (const i of idxs) {
      variants.push(baseCode.slice(0, i) + (baseCode[i] === 'A' ? 'B' : 'A') + baseCode.slice(i + 1));
      variants.push(baseCode.slice(0, i) + baseCode.slice(i + 3));
      variants.push(baseCode.slice(0, i) + '=' + baseCode.slice(i));
    }
    const bad = [];
    let homeCount = 0;
    let gameCount = 0;
    for (const v of variants) {
      const h = await gotoHash(p, v, 320);
      if (h.crash || h.xss || !(h.home || h.game)) bad.push({ v: v.slice(0, 16), h });
      else if (h.home) homeCount++;
      else if (h.game) gameCount++;
    }
    return {
      ok: bad.length === 0 && homeCount + gameCount === variants.length,
      detail: `variants=${variants.length} home=${homeCount} game=${gameCount} bad=${JSON.stringify(bad)}`,
    };
  });

  // ---------- 输入与种子 ----------
  await run('非法种子 6 种', async (p) => {
    const vals = ['abc', '-1', '1.5', '0', '999999999999999999999', 'a'.repeat(300)];
    const got = [];
    for (const v of vals) {
      await p.goto(BASE, { waitUntil: 'domcontentloaded' });
      await quickGenerate(p, '赛博朋克酒馆里的骰子对决', v);
      const badges = await p.locator('.preview-badges').innerText();
      const m = badges.match(/种子\s*(\d+)/);
      got.push(m ? m[1] : 'none');
    }
    const h = await healthy(p);
    return { ok: got.every((g) => /^\d+$/.test(g)) && !h.crash, detail: got.join(',') };
  });
  await run('恶意与特殊字符输入', async (p) => {
    const inputs = [
      '<img src=x onerror="window.__xss=true">',
      '<script>window.__xss=true</script>',
      "'; DROP TABLE games; --",
      '\u0000\u200b\u202e',
      '🔥🎮👾'.repeat(10),
      '   ',
      '1234567890',
    ];
    const bad = [];
    for (const v of inputs) {
      await p.goto(BASE, { waitUntil: 'domcontentloaded' });
      const empty = v.trim() === '';
      if (empty) {
        const disabled = await p.locator('button:has-text("投币压带")').isDisabled();
        const h = await healthy(p);
        if (!disabled || h.crash || h.xss) bad.push({ v: 'blank', disabled });
        continue;
      }
      await quickGenerate(p, v);
      const h = await healthy(p);
      if (h.crash || h.xss) bad.push({ v: v.slice(0, 12), h });
    }
    return { ok: bad.length === 0, detail: `inputs=${inputs.length} bad=${JSON.stringify(bad)}` };
  });
  await run('超长输入 5000 字', async (p) => {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    const long = '骰子赌局'.repeat(1250);
    await p.fill('.idea-input', long);
    const len = await p.locator('.idea-input').inputValue();
    await p.click('button:has-text("投币压带")');
    await p.waitForSelector('.preview-detail', { timeout: 8000 });
    const h = await healthy(p);
    return { ok: !h.crash && len.length <= 500, detail: `len=${len.length} crash=${h.crash}` };
  });

  // ---------- 连点与切换 ----------
  await run('连点生成 10 次', async (p) => {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await p.fill('.idea-input', '骰子赌局');
    await p.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('投币压带'));
      for (let i = 0; i < 10; i++) btn?.click();
    });
    await p.waitForSelector('.preview-detail', { timeout: 8000 });
    await p.waitForTimeout(300);
    const pressing = await p.locator('.arcade-machine.is-pressing').count();
    const h = await healthy(p);
    return { ok: pressing === 0 && !h.crash, detail: `pressingLeft=${pressing}` };
  });
  await run('连点开始按钮 6 次', async (p) => {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    await quickGenerate(p, '骰子赌局');
    await p.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('开始游戏'));
      for (let i = 0; i < 6; i++) btn?.click();
    });
    await p.waitForSelector('.dicegame', { timeout: 8000 });
    const h = await healthy(p);
    return { ok: !h.crash && !!h.game, detail: `game=${h.game}` };
  });
  await run('快速进出游戏 5 次', async (p) => {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 5; i++) {
      if (i === 0) await quickGenerate(p, '骰子赌局');
      else {
        await p.locator('.idea-input').waitFor({ timeout: 5000 });
        await quickGenerate(p, '骰子赌局');
      }
      await p.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('开始游戏'));
        btn?.click();
      });
      await p.waitForSelector('.dicegame', { timeout: 5000 });
      await p.evaluate(() => {
        const btn = [...document.querySelectorAll('.game-topbar button')].find((b) => b.textContent.includes('大厅'));
        btn?.click();
      });
      await p.waitForSelector('.arcade-machine', { timeout: 5000 });
    }
    const h = await healthy(p);
    return { ok: !h.crash && h.home, detail: `home=${h.home}` };
  });
  await run('快速切换主题 20 次', async (p) => {
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await p.evaluate(() => {
      const btn = document.querySelector('[aria-label="切换深色或浅色主题"]');
      for (let i = 0; i < 20; i++) btn?.click();
    });
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    const h = await healthy(p);
    return { ok: (theme === 'dark' || theme === 'light') && !h.crash, detail: 'theme=' + theme };
  });

  // ---------- 导入 ----------
  await run('导入损坏 JSON 文件', async (p) => {
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const input = p.locator('input[type=file]');
    await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
    await p.waitForTimeout(400);
    const h = await healthy(p);
    return { ok: !!h.toast && !h.crash, detail: `toast=${JSON.stringify(h.toast)}` };
  });
  await run('导入结构不符与超大 JSON 文件', async (p) => {
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const input = p.locator('input[type=file]');
    const files = [
      ['array.json', '[]'],
      ['obj.json', '{}'],
      ['xss.json', JSON.stringify({ ...baseCfg, title: '<img src=x onerror="window.__xss=true">', kind: 'hacked' })],
      ['huge.json', '{"x":"' + 'A'.repeat(200000) + '"}'],
    ];
    const toasts = [];
    for (const [name, text] of files) {
      await input.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
      await p.waitForTimeout(350);
      const h = await healthy(p);
      toasts.push(h.toast);
      if (h.crash || h.xss) return { ok: false, detail: `crash/xss on ${name}` };
    }
    return { ok: toasts.every((t) => !!t), detail: toasts.map((t) => t.slice(0, 12)).join('|') };
  });
  await run('导入合法配置可开局', async (p) => {
    await p.goto(BASE, { waitUntil: 'networkidle' });
    const input = p.locator('input[type=file]');
    await input.setInputFiles({
      name: 'valid.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(baseCfg)),
    });
    await p.waitForSelector('.dicegame', { timeout: 8000 });
    const h = await healthy(p);
    return { ok: !h.crash && !!h.game, detail: `game=${h.game}` };
  });
} finally {
  if (browser) await browser.close();
  if (srv) srv.kill('SIGTERM');
}

const allOk = results.every((r) => r.ok && r.errs.length === 0);
const report = {
  when: new Date().toISOString(),
  base: BASE,
  total: results.length,
  passed: results.filter((r) => r.ok && r.errs.length === 0).length,
  errors: results.reduce((n, r) => n + r.errs.length, 0),
  allOk,
  results,
};
writeFileSync(`${OUT}/fuzz.json`, JSON.stringify(report, null, 2));
console.log(`\nSUMMARY total=${report.total} passed=${report.passed} errors=${report.errors} allOk=${allOk}`);
if (!allOk) process.exitCode = 1;
