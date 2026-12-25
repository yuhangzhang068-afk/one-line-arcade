/** X3 骰子内核与 X4 分享码/种子复现测试。 */
import { bar, townArt } from '../src/core/resultArt';
import { vulnerableByTurn } from '../src/core/engines/card/helpers';
import { parsePuzzleRows, solvePuzzle } from '../src/core/engines/puzzle/engine';
import { checkPlayable } from '../src/core/generator/playable';
import { buildPuzzleConfig } from '../src/core/generator/builders';
import { enemyIntent } from '../src/core/engines/card/engine';
import { GridEngine } from '../src/core/engines/grid/engine';
import { buildGridConfig } from '../src/core/generator/builders';
import { describe, it, expect } from 'vitest';
import { buildDiceConfig } from '../src/core/generator/builders';
import type { DiceConfig } from '../src/core/schema';
import { validateGameConfig, sanitizeConfig, type GameConfig } from '../src/core/schema';
import { DiceEngine } from '../src/core/engines/dice/engine';
import { simulateDiceRun } from '../src/core/engines/dice/bot';
import { parseIdea } from '../src/core/generator/parser';
import { encodeConfig, decodeConfig, shareUrlFor, compactShareUrl, decodeShare } from '../src/core/share';

describe('X3 骰子对决内核', () => {
  it('配置通过 Schema，且难度越高敌方越强', () => {
    const easy = buildDiceConfig({ seed: 7, themeId: 'dungeon', difficulty: 'easy' });
    const hard = buildDiceConfig({ seed: 7, themeId: 'dungeon', difficulty: 'hard' });
    expect(validateGameConfig(easy).ok).toBe(true);
    expect(validateGameConfig(hard).ok).toBe(true);
    expect(hard.sides).toBeGreaterThan(easy.sides);
    expect(hard.enemy.dice).toBeGreaterThan(easy.enemy.dice);
    expect(hard.enemy.aggression).toBeGreaterThan(easy.enemy.aggression);
  });

  it('同种子同操作完全复现，强攻可击倒敌人', () => {
    const cfg = buildDiceConfig({ seed: 12, themeId: 'dungeon', difficulty: 'normal' });
    const a = new DiceEngine(cfg),
      b = new DiceEngine(cfg);
    expect(a.run.playerRoll).toEqual(b.run.playerRoll);
    for (let i = 0; i < 12 && a.run.outcome === null; i++) {
      a.act('strike');
      b.act('strike');
    }
    expect(a.run.enemyHp).toBe(b.run.enemyHp);
    expect(a.run.playerHp).toBe(b.run.playerHp);
    expect(a.run.outcome).toBe(b.run.outcome);
    expect(simulateDiceRun(cfg).finished).toBe(true);
  });

  it('守备不受伤，蓄力增加下轮伤害并清零', () => {
    const cfg = buildDiceConfig({ seed: 3, themeId: 'dungeon', difficulty: 'easy' });
    const e = new DiceEngine(cfg);
    const hp0 = e.run.playerHp;
    e.act('guard');
    expect(e.run.playerHp).toBe(hp0);
    e.act('charge');
    expect(e.run.chargeBonus).toBe(2);
    const before = e.run.enemyHp;
    e.act('strike');
    expect(e.run.chargeBonus).toBe(0);
    expect(e.run.enemyHp).toBeLessThan(before);
  });

  it('轮数用尽判负，结束后不能再行动', () => {
    const cfg = { ...buildDiceConfig({ seed: 5, themeId: 'dungeon', difficulty: 'hard' }), rounds: 5 };
    const e = new DiceEngine(cfg);
    for (let i = 0; i < 5 && e.run.outcome === null; i++) e.act('guard');
    expect(e.run.outcome).toBe('lose');
    expect(e.run.loseReason).toBe('轮数用尽');
    expect(e.act('strike')).toBe(false);
  });

  it('解析器识别骰子关键词并生成骰子内核', () => {
    const r = parseIdea('来一场骰子赌局，掷骰子对决', {}, 42);
    expect(r.detectedKind).toBe('dice');
    expect(r.config.kind).toBe('dice');
    expect(validateGameConfig(r.config).ok).toBe(true);
  });

  it('sanitizeConfig 清洗非法骰子配置', () => {
    const raw = sanitizeConfig({
      ...buildDiceConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }),
      rounds: 99,
      sides: 1,
      enemy: { aggression: 9 },
    }) as any;
    expect(raw.rounds).toBe(15);
    expect(raw.sides).toBe(4);
    expect(raw.enemy.aggression).toBe(1);
  });
});

describe('X4 分享与种子复现', () => {
  it('配置编码为 URL 安全分享码并可解码还原', () => {
    const cfg = parseIdea('七层地下城卡牌爬塔', { seed: 2024, kind: 'card' }).config as GameConfig;
    const code = encodeConfig(cfg);
    expect(code).not.toMatch(/[+/=]/);
    expect(decodeConfig(code)).toEqual(cfg);
    const url = shareUrlFor(cfg, 'https://example.invalid', '/one-line-arcade/');
    expect(url.startsWith('https://example.invalid/one-line-arcade/#g=')).toBe(true);
    expect(decodeConfig(url.split('#g=')[1])).toEqual(cfg);
  });

  it('同一句话 + 同一种子解析出相同配置与相同对局结果', () => {
    const idea = '一座只有七层的卡牌地牢';
    const a = parseIdea(idea, {}, 777);
    const b = parseIdea(idea, {}, 777);
    expect(encodeConfig(a.config)).toBe(encodeConfig(b.config));
    const ra = simulateDiceRun(parseIdea('骰子对决', { seed: 9, kind: 'dice' }).config as DiceConfig);
    const rb = simulateDiceRun(parseIdea('骰子对决', { seed: 9, kind: 'dice' }).config as DiceConfig);
    expect(ra.outcome).toBe(rb.outcome);
    expect(ra.actions).toBe(rb.actions);
  });

  it('损坏或被篡改的分享码返回 null 而不是抛错', () => {
    expect(decodeConfig('')).toBeNull();
    expect(decodeConfig('!!!notbase64!!!')).toBeNull();
    const cfg = buildDiceConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' });
    const tampered = encodeConfig({ ...cfg, rounds: 999 });
    expect(decodeConfig(tampered)).toBeNull();
  });

  it('超长输入截断到 schema 上限并仍能生成合法配置（修复栈溢出）', () => {
    const r = parseIdea('骰子赌局'.repeat(500), {}, 2026);
    expect(r.config.parsedFrom?.length ?? 0).toBeLessThanOrEqual(500);
    expect(validateGameConfig(r.config).ok).toBe(true);
  });
});

describe('复核修复回归', () => {
  it('敌人意图显示强化与易伤后的实际伤害', () => {
    const view = enemyIntent({ actionIdx: 0, strength: 3 }, [{ kind: 'attack', value: 7 }], 1);
    expect(view.text).toBe('攻击 15');
  });
  it('烟雾盖住的格子守卫看不见', () => {
    const e = new GridEngine(buildGridConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }));
    const guard = e.run.guards[0];
    const cell = e.guardVisionCells(guard)[0];
    e.run.smokeClouds.push({ x: cell.x, y: cell.y, turns: 2 });
    expect(e.guardVisionCells(guard)).not.toContainEqual(cell);
  });
});

describe('第二轮复核回归', () => {
  const base = { themeId: 'dungeon', difficulty: 'normal' as const };
  it('脚下放烟后守卫看不见玩家', () => {
    const e = new GridEngine(buildGridConfig({ ...base, seed: 1, variant: 'ghost' }));
    const g = e.run.guards[0];
    e.run.player = e.guardVisionCells(g)[0];
    expect(e.isPlayerSeenBy(g)).toBe(true);
    e.run.smokeClouds.push({ ...e.run.player, turns: 2 });
    expect(e.isPlayerSeenBy(g)).toBe(false);
  });
  it('整排点灯不会一下就解开，潜行地图体力够走完', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const p = buildPuzzleConfig({ ...base, seed, variant: 'line' });
      expect(solvePuzzle(parsePuzzleRows(p), 'line').length).toBeGreaterThanOrEqual(2);
    }
    for (const difficulty of ['normal', 'hard'] as const)
      for (let seed = 1; seed <= 200; seed++)
        expect(checkPlayable(buildGridConfig({ ...base, difficulty, seed })), `${difficulty}/${seed}`).toBeNull();
  });
  it('前面的敌人施加易伤后，后面的敌人意图按易伤计算', () => {
    const debuff = [{ kind: 'debuff' as const, stat: 'vulnerable' as const, value: 2 }];
    const hit = [{ kind: 'attack' as const, value: 10 }];
    const enemies = [
      { actionIdx: 0, hp: 5 },
      { actionIdx: 0, hp: 5 },
    ];
    expect(vulnerableByTurn(enemies, [debuff, hit], 0)).toEqual([0, 2]);
  });
});

describe('战绩图样', () => {
  it('进度条总是十格，小镇画成三行', () => {
    expect([...bar(3, 6)].length).toBe(10);
    expect(bar(99, 6)).toBe('🟩'.repeat(10));
    expect(townArt(['food', null, 'shop', 'home', 'fun', null, null, null, null]).split('\n')).toHaveLength(3);
  });
});

describe('短分享链接', () => {
  it('卡牌长配置压缩后能原样打开，长度降到三分之一以内', async () => {
    const cfg = parseIdea('地牢里抽牌打怪', {}, 5).config;
    const full = shareUrlFor(cfg);
    const short = await compactShareUrl(cfg);
    expect(short.length).toBeLessThan(full.length / 3);
    expect(await decodeShare(short.split('#g=')[1])).toEqual(cfg);
    expect(await decodeShare(full.split('#g=')[1])).toEqual(cfg);
    expect(await decodeShare('z.!!!')).toBeNull();
    expect(cfg.kind).toBe('card');
  });
});
