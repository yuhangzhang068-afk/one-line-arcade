// E1 / A1：30 句输入机器人试玩。
// 25 句正常输入（六类内核覆盖）+ 5 句歧义输入；逐句走 输入→解析→开局→打到结算，
// 捕获 pageerror/console error，校验歧义句有可见提示或安全降级。
// 用法：先 npm run build，再 node scripts/playbot.mjs（脚本会自行启动 preview）。
// 说明：交互全部走 DOM click / KeyboardEvent，避免动画导致 Playwright 点击稳定性等待拖慢取证。
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CASES } from './cases.mjs';

const PORT = Number(process.env.PORT ?? 4328);
const BASE = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}/`;
const OUT = 'docs/evidence/e1';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BADGE_KIND = {
  'badge-card': 'card',
  'badge-build': 'build',
  'badge-grid': 'grid',
  'badge-dice': 'dice',
  'badge-rhythm': 'rhythm',
  'badge-puzzle': 'puzzle',
};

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

async function outcomeOf(page) {
  return page.evaluate(() => {
    const title = document.querySelector('.overlay .end-title');
    if (!title) return null;
    const card = title.closest('.end-card');
    return {
      text: title.textContent.trim(),
      result: card?.classList.contains('end-win') ? 'win' : card?.classList.contains('end-lose') ? 'lose' : null,
    };
  });
}

async function playCard(page, ctx) {
  for (let i = 0; i < 600; i++) {
    const r = await page.evaluate(() => {
      if (document.querySelector('.overlay .end-title')) return { done: true };
      const overlays = [...document.querySelectorAll('.overlay')];
      const reward = overlays.find((o) => o.textContent.includes('战利品'));
      if (reward) {
        const card = reward.querySelector('.gcard');
        if (card) {
          card.click();
          return { act: 'reward' };
        }
        const skip = [...reward.querySelectorAll('button')].find((b) => b.textContent.includes('放弃奖励'));
        if (skip) {
          skip.click();
          return { act: 'skipReward' };
        }
        return { wait: true };
      }
      const sacrifice = overlays.find((o) => o.textContent.includes('献祭模式'));
      if (sacrifice) {
        const card = sacrifice.querySelector('.gcard');
        if (card) {
          card.click();
          return { act: 'sacrifice' };
        }
        return { deadlock: '献祭无牌可选' };
      }
      const campfire = overlays.find((o) => o.textContent.includes('篝火'));
      if (campfire) {
        const rest = [...campfire.querySelectorAll('button')].find((b) => b.textContent.includes('休息'));
        if (rest) {
          rest.click();
          return { act: 'campfire-rest' };
        }
        const card = campfire.querySelector('.gcard');
        if (card) {
          card.click();
          return { act: 'campfire-train' };
        }
        return { wait: true };
      }
      if (document.querySelector('.target-hint')) {
        const enemy = document.querySelector('.enemy-card:not(.dead)');
        if (enemy) {
          enemy.click();
          return { act: 'target' };
        }
        return { wait: true };
      }
      const playable = document.querySelector('.hand-area .gcard:not(.gcard-unplayable)');
      if (playable) {
        playable.click();
        return { act: 'play' };
      }
      const endTurn = [...document.querySelectorAll('button')].find(
        (b) => /结束回合/.test(b.textContent) && !b.disabled
      );
      if (endTurn) {
        endTurn.click();
        return { act: 'endTurn' };
      }
      return { wait: true };
    });
    if (r.done) return;
    if (r.deadlock) {
      ctx.deadlock = r.deadlock;
      return;
    }
    if (r.act) ctx.actions++;
    else ctx.waits = (ctx.waits ?? 0) + 1;
    await sleep(16);
  }
}

async function playBuild(page, ctx) {
  for (let i = 0; i < 40; i++) {
    const r = await page.evaluate(() => {
      if (document.querySelector('.overlay .end-title')) return { done: true };
      const cells = [...document.querySelectorAll('.town-cell:not([disabled])')];
      if (!cells.length) return { wait: true };
      cells[0].click();
      return { act: 'place' };
    });
    if (r.done) return;
    if (r.act) ctx.actions++;
    else ctx.waits = (ctx.waits ?? 0) + 1;
    await sleep(18);
  }
}

async function playGrid(page, ctx) {
  const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  for (let chunk = 0; chunk < 140; chunk++) {
    const seq = [];
    for (let k = 0; k < 8; k++) {
      const idx = ctx.actions + k;
      if (idx % 23 === 7) seq.push(' ');
      else if (idx % 31 === 11) seq.push('q');
      else if (idx % 37 === 13) seq.push('e');
      else seq.push(keys[(idx * 7 + ctx.seed) % 4]);
    }
    const r = await page.evaluate((seq) => {
      if (document.querySelector('.overlay .end-title')) return { done: true };
      for (const key of seq) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
        if (document.querySelector('.overlay .end-title')) break;
      }
      return { moved: seq.length };
    }, seq);
    if (r.done) return;
    ctx.actions += r.moved ?? 0;
    await sleep(12);
  }
}

async function playDice(page, ctx) {
  const policy = ['强攻', '守备', '蓄力', '强攻', '守备', '强攻'];
  for (let i = 0; i < 300; i++) {
    const label = policy[(i + ctx.seed) % policy.length];
    const r = await page.evaluate((label) => {
      if (document.querySelector('.overlay .end-title')) return { done: true };
      const btn = [...document.querySelectorAll('.dice-actions button')].find(
        (b) => b.textContent.includes(label) && !b.disabled
      );
      if (btn) {
        btn.click();
        return { act: 'dice' };
      }
      return { wait: true };
    }, label);
    if (r.done) return;
    if (r.act) ctx.actions++;
    await sleep(18);
  }
}

async function playRhythm(page, ctx) {
  const keys = ['d', 'f', 'j', 'k'];
  const laneCount = await page.evaluate(() => document.querySelectorAll('.rhythm-lanes .rhythm-lane').length);
  const laneKeys = keys.slice(0, Math.max(1, laneCount));
  for (let i = 0; i < 1600; i++) {
    const r = await page.evaluate((laneKeys) => {
      if (document.querySelector('.overlay .end-title')) return { done: true };
      const stage = document.querySelector('.rhythm-stage');
      if (!stage) return { wait: true };
      let lane = null;
      for (const n of stage.querySelectorAll('.rhythm-note')) {
        const top = parseFloat(n.style.top);
        const left = parseFloat(n.style.left);
        const width = parseFloat(n.style.width);
        if (Number.isFinite(top) && top >= 72 && top <= 84 && Number.isFinite(width) && width > 0) {
          const idx = Math.round((left + width / 2) / width) - 1;
          if (idx >= 0 && idx < laneKeys.length) {
            lane = idx;
            break;
          }
        }
      }
      if (lane === null) return { wait: true };
      window.dispatchEvent(new KeyboardEvent('keydown', { key: laneKeys[lane], bubbles: true, cancelable: true }));
      return { act: 'hit' };
    }, laneKeys);
    if (r.done) return;
    if (r.act) ctx.actions++;
    await sleep(14);
  }
}

async function playPuzzle(page, ctx) {
  const r = await page.evaluate(() => {
    if (document.querySelector('.overlay .end-title')) return { done: true };
    const cells = [...document.querySelectorAll('.puzzle-cell')];
    const n = cells.length;
    const size = Math.round(Math.sqrt(n));
    if (!size || size * size !== n) return { deadlock: `无法识别灯阵尺寸 n=${n}` };
    const grid = cells.map((c) => (c.className.includes('lit') ? 1 : 0));
    const vars = size * size;
    const rows = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = new Array(vars + 1).fill(0);
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < size && ny < size) row[ny * size + nx] = 1;
        }
        row[vars] = 1 ^ grid[y * size + x];
        rows.push(row);
      }
    }
    let rank = 0;
    const where = new Array(vars).fill(-1);
    for (let col = 0; col < vars && rank < vars; col++) {
      let sel = -1;
      for (let r2 = rank; r2 < rows.length; r2++) {
        if (rows[r2][col]) {
          sel = r2;
          break;
        }
      }
      if (sel === -1) continue;
      [rows[rank], rows[sel]] = [rows[sel], rows[rank]];
      where[col] = rank;
      for (let r2 = 0; r2 < rows.length; r2++) {
        if (r2 !== rank && rows[r2][col]) {
          for (let c = col; c <= vars; c++) rows[r2][c] ^= rows[rank][c];
        }
      }
      rank++;
    }
    let clicks = 0;
    for (let i = 0; i < vars; i++) {
      const sol = where[i] !== -1 ? rows[where[i]][vars] : 0;
      if (!sol) continue;
      cells[i].click();
      clicks++;
    }
    return { act: 'solve', clicks };
  });
  if (r.done) return;
  if (r.deadlock) {
    ctx.deadlock = r.deadlock;
    return;
  }
  if (r.act) ctx.actions += r.clicks ?? 1;
  // 若未在一步内终局（例如解法未命中），补点直到结算
  for (let i = 0; i < 40; i++) {
    await sleep(20);
    const out = await outcomeOf(page);
    if (out) return;
    const clicked = await page.evaluate(
      ({ seed }) => {
        const enabled = [...document.querySelectorAll('.puzzle-cell:not([disabled])')];
        if (!enabled.length) return false;
        enabled[(seed * 3 + enabled.length) % enabled.length].click();
        return true;
      },
      { seed: ctx.seed }
    );
    if (!clicked) return;
    ctx.actions++;
  }
}

const PLAYERS = {
  card: playCard,
  build: playBuild,
  grid: playGrid,
  dice: playDice,
  rhythm: playRhythm,
  puzzle: playPuzzle,
};

let srv = null;
if (!process.env.BASE_URL) {
  srv = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
}

const report = {
  when: new Date().toISOString(),
  base: BASE,
  total: CASES.length,
  summary: {},
  runs: [],
};

let browser = null;
try {
  if (!(await waitForServer())) throw new Error('preview server not ready: ' + BASE);
  browser = await chromium.launch();
  const selected = process.env.ONLY ? CASES.filter((c) => process.env.ONLY.split(',').includes(c.id)) : CASES;
  for (const c of selected) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push('console: ' + m.text());
    });
    const run = {
      id: c.id,
      idea: c.idea,
      seed: c.seed,
      expectedKind: c.kind,
      ambiguous: !!c.ambiguous,
      started: false,
      ended: false,
      kind: null,
      title: null,
      badges: null,
      notes: null,
      unsupported: null,
      outcome: null,
      result: null,
      actions: 0,
      deadlock: null,
      durationMs: 0,
      errors,
      pass: false,
      reason: '',
    };
    const t0 = Date.now();
    try {
      await page.goto(BASE, { waitUntil: 'domcontentloaded' });
      await page.locator('.idea-input').waitFor({ timeout: 10000 });
      await page.locator('.idea-input').fill(c.idea);
      await page.locator('.seed-input').fill(String(c.seed));
      await page.getByRole('button', { name: /生成游戏/ }).click();
      await page.locator('.preview-detail').waitFor({ timeout: 12000 });
      const meta = await page.evaluate(() => ({
        title: document.querySelector('.preview-title')?.textContent?.trim() ?? '',
        badges: document.querySelector('.preview-badges')?.textContent?.trim() ?? '',
        badgeClasses: [...document.querySelectorAll('.preview-badges .badge')].map((el) => el.className),
        notes: document.querySelector('.parse-notes')?.textContent?.trim() ?? '',
        unsupported: document.querySelector('.parse-unsupported')?.textContent?.trim() ?? '',
      }));
      run.title = meta.title;
      run.badges = meta.badges;
      for (const cls of meta.badgeClasses) {
        for (const token of cls.split(/\s+/)) {
          if (BADGE_KIND[token]) run.kind = BADGE_KIND[token];
        }
      }
      run.notes = meta.notes || null;
      run.unsupported = meta.unsupported || null;

      await page.getByRole('button', { name: /开始游戏/ }).click();
      const kindForPlay = run.kind ?? (c.kind === 'any' ? 'card' : c.kind);
      await page.locator(`.${kindForPlay}game`).waitFor({ timeout: 8000 });
      run.started = true;

      const pctx = { actions: 0, deadlock: null, seed: c.seed, done: false };
      const player = PLAYERS[kindForPlay];
      if (player) await player(page, pctx);
      let out = await outcomeOf(page);
      if (!out) {
        await sleep(400);
        out = await outcomeOf(page);
      }
      if (out) {
        run.ended = true;
        run.outcome = out.text;
        run.result = out.result;
      }
      run.actions = pctx.actions;
      run.waits = pctx.waits ?? 0;
      run.deadlock = pctx.deadlock;
    } catch (e) {
      run.reason = 'throw: ' + String(e).split('\n')[0];
    } finally {
      run.durationMs = Date.now() - t0;
      await ctx.close();
    }

    const hintVisible = !!(run.notes || run.unsupported);
    const playable = run.started && run.ended && !run.deadlock && errors.length === 0;
    if (!run.reason) {
      if (run.ambiguous) {
        if (playable && hintVisible) {
          run.pass = true;
          run.reason = '歧义输入有可见提示且安全降级可玩到结算';
        } else if (playable && !hintVisible) {
          run.pass = false;
          run.reason = '歧义输入无可见提示（需提示或安全降级）';
        } else {
          run.reason = `不可玩：started=${run.started} ended=${run.ended} deadlock=${run.deadlock} errors=${errors.length}`;
        }
      } else {
        if (playable) {
          run.pass = true;
          run.reason = '可启动、可结束、无死局、无崩溃';
        } else {
          run.reason = `不可玩：started=${run.started} ended=${run.ended} deadlock=${run.deadlock} errors=${errors.length}`;
        }
      }
    }
    report.runs.push(run);
    console.log(
      `${run.pass ? 'PASS' : 'FAIL'} ${run.id} [${run.kind ?? '-'}] ${run.started ? 'start' : 'NO-START'}/${run.ended ? 'end' : 'NO-END'} actions=${run.actions} waits=${run.waits ?? '?'} ${run.durationMs}ms :: ${run.reason}`
    );
  }
} finally {
  if (browser) await browser.close();
  if (srv) srv.kill('SIGTERM');
}

report.summary = {
  total: report.runs.length,
  passed: report.runs.filter((r) => r.pass).length,
  started: report.runs.filter((r) => r.started).length,
  ended: report.runs.filter((r) => r.ended).length,
  deadlocks: report.runs.filter((r) => r.deadlock).length,
  crashes: report.runs.filter((r) => r.errors.length > 0).length,
  ambiguous: report.runs.filter((r) => r.ambiguous).length,
  ambiguousWithHint: report.runs.filter((r) => r.ambiguous && (r.notes || r.unsupported)).length,
  kinds: report.runs.reduce((acc, r) => {
    if (r.kind) acc[r.kind] = (acc[r.kind] ?? 0) + 1;
    return acc;
  }, {}),
  allPass: report.runs.length === CASES.length && report.runs.every((r) => r.pass),
};
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log('\nSUMMARY ' + JSON.stringify(report.summary));
if (!report.summary.allPass) process.exitCode = 1;
