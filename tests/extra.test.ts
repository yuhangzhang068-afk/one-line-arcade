/** X3 骰子内核与 X4 分享码/种子复现测试。 */
import { describe, it, expect } from 'vitest';
import { buildDiceConfig } from '../src/core/generator/builders';
import type { DiceConfig } from '../src/core/schema';
import { validateGameConfig, sanitizeConfig, type GameConfig } from '../src/core/schema';
import { DiceEngine } from '../src/core/engines/dice/engine';
import { simulateDiceRun } from '../src/core/engines/dice/bot';
import { parseIdea } from '../src/core/generator/parser';
import { encodeConfig, decodeConfig, shareUrlFor } from '../src/core/share';

describe('X3 骰子对决内核', () => {
  it('配置通过 Schema，且难度越高敌方越强', () => {
    const easy = buildDiceConfig({ seed: 7, themeId: 'dungeon', difficulty: 'easy' });
    const hard = buildDiceConfig({ seed: 7, themeId: 'dungeon', difficulty: 'hard' });
    expect(validateGameConfig(easy).ok).toBe(true);
    expect(validateGameConfig(hard).ok).toBe(true);
    expect(hard.sides).toBeGreaterThan(easy.sides);
    expect(hard.enemy.hp).toBeGreaterThan(easy.enemy.hp);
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
});
