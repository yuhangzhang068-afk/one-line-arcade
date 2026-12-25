// A1：同一类里“机制不同”按行为判定——同一种子、同一串操作，对局状态走法不同才算不同规则。
// 用法：npx vite-node scripts/rule-signatures.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
// @ts-expect-error 纯 JS 数据文件
import { CASES } from './cases.mjs';
import { parseIdea } from '../src/core/generator/parser';
import {
  buildBuildConfig,
  buildCardConfig,
  buildDiceConfig,
  buildGridConfig,
  buildPuzzleConfig,
  buildRhythmConfig,
} from '../src/core/generator/builders';
import { CardEngine } from '../src/core/engines/card/engine';
import { BuildEngine } from '../src/core/engines/build/engine';
import { GridEngine } from '../src/core/engines/grid/engine';
import { DiceEngine } from '../src/core/engines/dice/engine';
import { RhythmEngine, rhythmNoteTimeMs } from '../src/core/engines/rhythm/engine';
import { PuzzleEngine } from '../src/core/engines/puzzle/engine';
import { VARIANTS } from '../src/core/variants';
import type { GameKind } from '../src/core/schema';

const opts = (variant: string) => ({ seed: 7, themeId: 'dungeon', difficulty: 'normal' as const, variant });

/** 固定探针：每类给一串固定操作，记录每步后的状态。 */
function probe(kind: GameKind, variant: string): string {
  const trace: unknown[] = [];
  if (kind === 'card') {
    const e = new CardEngine(buildCardConfig(opts(variant)));
    for (let turn = 0; turn < 4 && e.run.phase === 'battle'; turn++) {
      // 首回合只打一张（留能量），之后能打的都打
      for (const c of [...e.run.combat!.hand]) {
        const target = e.run.combat!.enemies.find((x) => x.hp > 0)?.uid;
        if (e.playCard(c.uid, target) && turn === 0) break;
        if (e.run.phase !== 'battle') break;
      }
      if (e.run.phase !== 'battle') break;
      e.endTurn();
      const now = e.run.combat!;
      trace.push([now.player.energy, now.player.hp, now.enemies.map((x) => x.hp)]);
    }
  } else if (kind === 'build') {
    const e = new BuildEngine(buildBuildConfig(opts(variant)));
    for (const cell of [4, 0, 4, 2, 6, 8, 1, 3, 5, 7]) {
      e.place(0, cell);
      trace.push([e.run.score, e.run.day]);
    }
  } else if (kind === 'grid') {
    const e = new GridEngine(buildGridConfig(opts(variant)));
    const guard = e.run.guards[0];
    // 站到守卫视线里等一回合，再走几步看地图记忆
    e.run.player = e.guardVisionCells(guard)[0] ?? e.run.player;
    guard.pause = 9;
    e.wait();
    trace.push([e.run.phase, guard.suspicion]);
    for (const [dx, dy] of [
      [1, 0],
      [1, 0],
      [0, 1],
      [0, 1],
      [-1, 0],
    ]) {
      e.move(dx, dy);
      trace.push(e.run.discovered.flat().filter(Boolean).length);
    }
  } else if (kind === 'dice') {
    // 多个种子，保证对子与反震会出现
    for (let seed = 1; seed <= 6; seed++) {
      const e = new DiceEngine(buildDiceConfig({ ...opts(variant), seed }));
      for (const a of ['guard', 'guard', 'strike', 'charge', 'strike'] as const) {
        e.act(a);
        trace.push([e.run.playerHp, e.run.enemyHp]);
      }
    }
  } else if (kind === 'rhythm') {
    const cfg = buildRhythmConfig(opts(variant));
    const e = new RhythmEngine(cfg);
    // 漏掉第一个，之后全部按准
    cfg.notes.forEach((n, i) => {
      const at = rhythmNoteTimeMs(cfg, n.beat);
      if (i > 0) {
        if (at > e.run.elapsedMs) e.advance(at - e.run.elapsedMs);
        e.hit(n.lane, at);
      }
      trace.push([e.run.lives, e.run.hits, e.run.misses]);
    });
  } else {
    const e = new PuzzleEngine(buildPuzzleConfig(opts(variant)));
    for (const [x, y] of [
      [0, 0],
      [1, 1],
      [2, 0],
    ]) {
      const before = e.run.grid.flat();
      e.toggle(x, y);
      trace.push(e.run.grid.flat().map((v, i) => v ^ before[i]));
    }
  }
  return createHash('sha1').update(JSON.stringify(trace)).digest('hex').slice(0, 10);
}

const signatures: Record<string, Record<string, string>> = {};
for (const [kind, list] of Object.entries(VARIANTS)) {
  signatures[kind] = Object.fromEntries(list.map((v) => [v.id, probe(kind as GameKind, v.id)]));
}

/** 点名规则的句子：玩家想要哪种规则，写进句子就行。 */
const NAMED: Record<GameKind, string[]> = {
  card: ['经典地牢抽牌打怪', '要能蓄能的卡牌爬塔', '打连招的卡牌构筑'],
  build: ['经典经营一座小镇', '经营小镇，可以拆了翻新', '围着广场经营小镇'],
  grid: ['经典潜行盗宝', '无声潜行偷走宝物', '停电后摸黑潜入盗宝'],
  dice: ['经典酒馆骰子对决', '能反弹的骰子对决', '比对子的骰子对决'],
  rhythm: ['经典节奏音游打歌', '有炸弹的节奏音游', '热血续命节奏音游'],
  puzzle: ['经典点灯解谜', '斜角点灯解谜', '整排点灯解谜'],
};

const named = Object.fromEntries(
  (Object.keys(NAMED) as GameKind[]).map((kind) => {
    const rows = NAMED[kind].map((idea) => {
      const cfg = parseIdea(idea, {}, 7).config;
      return { idea, kind: cfg.kind, rule: cfg.variant!, signature: signatures[cfg.kind][cfg.variant!] };
    });
    return [kind, rows];
  })
);
const pass = Object.entries(named).every(
  ([kind, rows]) => rows.every((r) => r.kind === kind) && new Set(rows.map((r) => r.signature)).size === 3
);

// 30 句固定输入里每类实际落到几种规则（没点名时按句子内容固定分配，只记录，不作门槛）
const perKind: Record<string, { inputs: number; rules: string[] }> = {};
for (const c of CASES as { idea: string; seed: number }[]) {
  const cfg = parseIdea(c.idea, {}, c.seed).config;
  const k = (perKind[cfg.kind] ??= { inputs: 0, rules: [] });
  k.inputs++;
  if (!k.rules.includes(cfg.variant!)) k.rules.push(cfg.variant!);
}

mkdirSync('docs/evidence/e1', { recursive: true });
writeFileSync('docs/evidence/e1/rule-signatures.json', JSON.stringify({ signatures, named, perKind, pass }, null, 2));
console.log(JSON.stringify(signatures));
console.log('30 句分布', JSON.stringify(perKind), 'pass=' + pass);
process.exit(pass ? 0 : 1);
