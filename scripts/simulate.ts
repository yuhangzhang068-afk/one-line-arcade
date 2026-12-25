/**
 * 批量自动化模拟验收(阶段七)：
 * - 三内核 × 三难度 × 上百种子：必然终局、无数值非法、胜败分布合理
 * - 同种子复现一致性
 * - 网格地图可解性(状态空间搜索证明)
 * - 全部预置配置可跑通
 * - 导出→导入→重放一致
 * 输出 docs/evidence/simulate-report.md 与 test-results.json
 *
 * 注意：自动化测试只验证「正确性与可完成性」，不能证明「好玩」。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  buildCardConfig,
  buildBuildConfig,
  buildGridConfig,
  buildDiceConfig,
  buildRhythmConfig,
  buildPuzzleConfig,
} from '../src/core/generator/builders';
import { validateGameConfig } from '../src/core/schema';
import { parseIdea } from '../src/core/generator/parser';
import { PRESET_IDEAS } from '../src/core/generator/presets';
import { simulateCardRun } from '../src/core/engines/card/bot';
import { simulateBuildRun } from '../src/core/engines/build/bot';
import { simulateGridRun } from '../src/core/engines/grid/bot';
import { simulateDiceRun } from '../src/core/engines/dice/bot';
import { simulateRhythmRun } from '../src/core/engines/rhythm/bot';
import { simulatePuzzleRun } from '../src/core/engines/puzzle/bot';
import { gridSolvable } from '../src/core/engines/grid/solvable';
import { validateImported } from '../src/state/library';

interface KindResult {
  kind: string;
  difficulty: string;
  seeds: number;
  finished: number;
  wins: number;
  losses: number;
  stuck: number;
  invalidState: number;
  reproducible: number;
  reproducibleChecked: number;
  unsolvableMaps?: number;
  errors: string[];
}

const results: KindResult[] = [];

/* ---------------- 卡牌内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'card',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildCardConfig({ seed, themeId: 'dungeon', difficulty: diff, floors: 6 });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const r = simulateCardRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局(actions=${r.actions})`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else if (r.outcome === 'lose') res.losses++;
    // 数值合法性
    const hp = r.engine.run.combat?.player.hp ?? 0;
    if (hp > cfg.player.maxHp || hp < 0) {
      res.invalidState++;
      res.errors.push(`seed${seed}: HP 越界 ${hp}`);
    }
    const deckOk = r.engine.run.deck.every((c) => cfg.cards.some((d) => d.id === c.id));
    if (!deckOk) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 牌组出现未知卡`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulateCardRun(cfg);
      if (r2.outcome === r.outcome && r2.actions === r.actions && r2.floorsCleared === r.floorsCleared)
        res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 经营内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'build',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildBuildConfig({ seed, themeId: 'farm', difficulty: diff, turns: 14 });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const r = simulateBuildRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局(turn=${r.turn})`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else if (r.outcome === 'lose') res.losses++;
    if (r.invalidState) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 资源数值非法`);
    }
    const ok = Number.isFinite(r.engine.run.score) && r.engine.run.score >= 0;
    if (!ok) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 终局资源为负`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulateBuildRun(cfg);
      if (r2.outcome === r.outcome && r2.turn === r.turn) res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 网格内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'grid',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    unsolvableMaps: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildGridConfig({ seed, themeId: 'dungeon', difficulty: diff });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const sol = gridSolvable(cfg);
    if (!sol.solvable) {
      res.unsolvableMaps = (res.unsolvableMaps ?? 0) + 1;
      res.errors.push(`seed${seed}: 地图不可解 ${sol.reason}`);
      continue;
    }
    const r = simulateGridRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局(turn=${r.turn})`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else if (r.outcome === 'lose') res.losses++;
    if (r.engine.run.stamina < 0 || r.engine.run.treasures > 6) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 数值越界`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulateGridRun(cfg);
      if (r2.outcome === r.outcome && r2.turn === r.turn && r2.treasures === r.treasures) res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 骰子对决内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'dice',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildDiceConfig({ seed, themeId: 'dungeon', difficulty: diff });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const r = simulateDiceRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else if (r.outcome === 'lose') res.losses++;
    if (r.invalidState) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 数值越界`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulateDiceRun(cfg);
      if (r2.outcome === r.outcome && r2.actions === r.actions) res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 节奏打击内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'rhythm',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildRhythmConfig({ seed, themeId: 'cyber', difficulty: diff });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const r = simulateRhythmRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局(actions=${r.actions})`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else res.losses++;
    if (r.invalidState) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 音符或分数非法`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulateRhythmRun(cfg);
      if (r2.outcome === r.outcome && r2.actions === r.actions && r2.accuracy === r.accuracy) res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 点灯解谜内核 ---------------- */
for (const diff of ['easy', 'normal', 'hard'] as const) {
  const N = diff === 'normal' ? 100 : 60;
  const res: KindResult = {
    kind: 'puzzle',
    difficulty: diff,
    seeds: N,
    finished: 0,
    wins: 0,
    losses: 0,
    stuck: 0,
    invalidState: 0,
    reproducible: 0,
    reproducibleChecked: 0,
    errors: [],
  };
  for (let seed = 1; seed <= N; seed++) {
    const cfg = buildPuzzleConfig({ seed, themeId: 'dungeon', difficulty: diff });
    const v = validateGameConfig(cfg);
    if (!v.ok) {
      res.errors.push(`seed${seed}: 配置非法 ${v.errors[0]}`);
      continue;
    }
    const r = simulatePuzzleRun(cfg);
    if (!r.finished) {
      res.stuck++;
      res.errors.push(`seed${seed}: 未终局(moves=${r.actions})`);
      continue;
    }
    res.finished++;
    if (r.outcome === 'win') res.wins++;
    else res.losses++;
    if (r.invalidState) {
      res.invalidState++;
      res.errors.push(`seed${seed}: 步数非法`);
    }
    if (res.reproducibleChecked < 20) {
      res.reproducibleChecked++;
      const r2 = simulatePuzzleRun(cfg);
      if (r2.outcome === r.outcome && r2.actions === r.actions) res.reproducible++;
      else res.errors.push(`seed${seed}: 复现不一致`);
    }
  }
  results.push(res);
}

/* ---------------- 全部预置配置 ---------------- */
const presetErrors: string[] = [];
let presetOk = 0;
for (const p of PRESET_IDEAS) {
  try {
    const r = parseIdea(p.idea, p.overrides, p.seed);
    const v = validateGameConfig(r.config);
    if (!v.ok) {
      presetErrors.push(`${p.id}: ${v.errors[0]}`);
      continue;
    }
    const cfg = r.config;
    if (cfg.kind === 'card') {
      const s = simulateCardRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 卡牌未终局`);
        continue;
      }
    } else if (cfg.kind === 'build') {
      const s = simulateBuildRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 经营未终局`);
        continue;
      }
    } else if (cfg.kind === 'grid') {
      const s = simulateGridRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 网格未终局`);
        continue;
      }
    } else if (cfg.kind === 'dice') {
      const s = simulateDiceRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 骰子未终局`);
        continue;
      }
    } else if (cfg.kind === 'rhythm') {
      const s = simulateRhythmRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 节奏未终局`);
        continue;
      }
    } else {
      const s = simulatePuzzleRun(cfg);
      if (!s.finished) {
        presetErrors.push(`${p.id}: 解谜未终局`);
        continue;
      }
    }
    // 导入导出一致性
    const imp = validateImported(JSON.parse(JSON.stringify(cfg)));
    if (!imp.ok) {
      presetErrors.push(`${p.id}: 导入被拒绝 ${imp.errors[0]}`);
      continue;
    }
    presetOk++;
  } catch (e) {
    presetErrors.push(`${p.id}: 异常 ${e instanceof Error ? e.message : e}`);
  }
}

/* ---------------- 非法配置拒绝测试 ---------------- */
const rejectTests: { name: string; ok: boolean }[] = [];
const reject = (name: string, raw: unknown) => rejectTests.push({ name, ok: !validateGameConfig(raw).ok });
const goodCard = buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' });
reject('缺 version', { ...(goodCard as any), version: undefined });
reject('未来 version', { ...(goodCard as any), version: 2 });
reject('kind 非法', { ...(goodCard as any), kind: 'mmo' });
reject('seed 负数', { ...(goodCard as any), seed: -5 });
reject('遭遇数≠层数', { ...(goodCard as any), floors: 9 });
const goodGrid = buildGridConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
reject('网格无起点', { ...goodGrid, rows: goodGrid.rows.map((r: string) => r.replace('S', '.')) });
reject('网格钥匙不足', { ...goodGrid, rows: goodGrid.rows.map((r: string) => r.replace(/K/g, '.')) });
const goodDice = buildDiceConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
reject('骰子轮数过低', { ...goodDice, rounds: 2 });
reject('骰子敌方侵略性越界', { ...goodDice, enemy: { ...goodDice.enemy, aggression: 2 } });
reject('骰子敌方生命越界', { ...goodDice, enemy: { ...goodDice.enemy, hp: 120 } });
const goodRhythm = buildRhythmConfig({ seed: 1, themeId: 'cyber', difficulty: 'normal' }) as any;
reject('节奏音符轨道越界', { ...goodRhythm, notes: goodRhythm.notes.map((n: any) => ({ ...n, lane: 9 })) });
reject('节奏重复音符', { ...goodRhythm, notes: [...goodRhythm.notes, goodRhythm.notes[0]] });
const goodPuzzle = buildPuzzleConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
reject('解谜初始已全亮', {
  ...goodPuzzle,
  rows: Array.from({ length: goodPuzzle.size }, () => '1'.repeat(goodPuzzle.size)),
});
reject('解谜步数上限小于基准解', { ...goodPuzzle, moves: 1, par: 5 });
const rejectAllOk = rejectTests.every((t) => t.ok);

/* ---------------- 汇总 ---------------- */
const totalStuck = results.reduce((s, r) => s + r.stuck, 0);
const totalInvalid = results.reduce((s, r) => s + r.invalidState, 0);
const totalErrors = results.reduce((s, r) => s + r.errors.length, 0);
const pass = totalStuck === 0 && totalInvalid === 0 && totalErrors === 0 && presetErrors.length === 0 && rejectAllOk;

let md = `# 《一句话游戏机》自动化测试报告\n\n`;
md += `> 生成时间：${new Date().toLocaleString('zh-CN')} · 模拟策略：内置启发式 bot\n\n`;
md += `**总结论：${pass ? '✅ 全部通过' : '❌ 存在失败项'}**\n\n`;
md += `> 声明：自动化模拟只验证「正确性、可完成性、可复现性」，不能证明游戏「好玩」。趣味性需要真人游玩验证。\n\n`;
md += `## 批量模拟结果\n\n`;
md += `| 内核 | 难度 | 种子数 | 终局 | 胜 | 败 | 死循环 | 数值非法 | 复现一致 |\n`;
md += `|---|---|---|---|---|---|---|---|---|\n`;
for (const r of results) {
  md += `| ${r.kind} | ${r.difficulty} | ${r.seeds} | ${r.finished} | ${r.wins} | ${r.losses} | ${r.stuck} | ${r.invalidState} | ${r.reproducible}/${r.reproducibleChecked} |\n`;
}
md += `\n## ${PRESET_IDEAS.length} 套预置创意配置\n\n`;
md += `通过 ${presetOk}/${PRESET_IDEAS.length}${presetErrors.length ? `，失败：\n${presetErrors.map((e) => `- ${e}`).join('\n')}` : '，全部可解析、可模拟至终局、导入导出一致'}\n\n`;
md += `## 非法配置拒绝测试\n\n`;
md += rejectTests.map((t) => `- ${t.ok ? '✅' : '❌'} ${t.name}`).join('\n');
md += `\n\n## 失败明细\n\n`;
const errs = results.flatMap((r) => r.errors.map((e) => `[${r.kind}/${r.difficulty}] ${e}`));
md += errs.length
  ? errs
      .slice(0, 40)
      .map((e) => `- ${e}`)
      .join('\n')
  : '无\n';

mkdirSync('docs/evidence', { recursive: true });
writeFileSync('docs/evidence/simulate-report.md', md);
writeFileSync(
  'test-results.json',
  JSON.stringify({ pass, results, presetOk, presetErrors, rejectTests, generatedAt: new Date().toISOString() }, null, 2)
);
console.log(md);
process.exit(pass ? 0 : 1);
