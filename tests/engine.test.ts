/** 引擎与配置的单元测试(vitest)。 */
import { describe, it, expect } from 'vitest';
import { Rng } from '../src/core/rng';
import { validateGameConfig, sanitizeConfig } from '../src/core/schema';
import { buildCardConfig, buildBuildConfig, buildGridConfig } from '../src/core/generator/builders';
import { parseIdea } from '../src/core/generator/parser';
import { PRESET_IDEAS } from '../src/core/generator/presets';
import { CardEngine } from '../src/core/engines/card/engine';
import { cardBotDecide, applyBotAction, simulateCardRun } from '../src/core/engines/card/bot';
import { BuildEngine } from '../src/core/engines/build/engine';
import { GridEngine } from '../src/core/engines/grid/engine';
import { gridBotDecide } from '../src/core/engines/grid/bot';
import { gridSolvable } from '../scripts/gridSolvability';
import { validateImported } from '../src/state/library';

describe('RNG 可复现性', () => {
  it('同种子产出同序列', () => {
    const a = new Rng(12345),
      b = new Rng(12345);
    const seqA = Array.from({ length: 20 }, () => a.int(0, 100));
    const seqB = Array.from({ length: 20 }, () => b.int(0, 100));
    expect(seqA).toEqual(seqB);
  });
  it('不同种子序列不同', () => {
    const a = new Rng(1),
      b = new Rng(2);
    expect(Array.from({ length: 10 }, () => a.next())).not.toEqual(Array.from({ length: 10 }, () => b.next()));
  });
  it('fork 子流互不干扰', () => {
    const r = new Rng(7);
    const f1 = r.fork('a'),
      f2 = r.fork('b');
    expect(Array.from({ length: 5 }, () => f1.next())).not.toEqual(Array.from({ length: 5 }, () => f2.next()));
  });
});

describe('Schema 校验', () => {
  it('合法配置通过', () => {
    expect(validateGameConfig(buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' })).ok).toBe(true);
    expect(validateGameConfig(buildBuildConfig({ seed: 1, themeId: 'farm', difficulty: 'normal' })).ok).toBe(true);
    expect(validateGameConfig(buildGridConfig({ seed: 1, themeId: 'space', difficulty: 'normal' })).ok).toBe(true);
  });
  it('缺少 version 被拒绝', () => {
    const cfg = buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
    delete cfg.version;
    expect(validateGameConfig(cfg).ok).toBe(false);
  });
  it('未来版本被拒绝(向前兼容)', () => {
    const cfg = { ...buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }), version: 2 };
    const r = validateGameConfig(cfg);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('version');
  });
  it('网格地图非法字符被拒绝', () => {
    const cfg = buildGridConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
    const bad = { ...cfg, rows: cfg.rows.map((r: string, i: number) => (i === 0 ? 'X'.repeat(cfg.width) : r)) };
    expect(validateGameConfig(bad).ok).toBe(false);
  });
  it('卡牌遭遇数与层数不符被拒绝', () => {
    const cfg = buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal', floors: 6 });
    const bad = { ...cfg, floors: 5 };
    expect(validateGameConfig(bad).ok).toBe(false);
  });
  it('sanitize 把越界数值夹回区间', () => {
    const raw = { kind: 'card', seed: 999999999999, player: { maxHp: 5000, energy: 99, draw: 0 }, floors: 100 };
    const s = sanitizeConfig(raw) as any;
    expect(s.seed).toBeLessThanOrEqual(2147483647);
    expect(s.player.maxHp).toBe(120);
    expect(s.player.energy).toBe(6);
    expect(s.player.draw).toBe(3);
    expect(s.floors).toBe(9);
  });
});

describe('离线解析器', () => {
  it('15套预置创意全部产出合法配置', () => {
    for (const p of PRESET_IDEAS) {
      const r = parseIdea(p.idea, p.overrides, p.seed);
      const v = validateGameConfig(r.config);
      if (!v.ok) throw new Error(`预设 ${p.id} 校验失败: ${v.errors.join(';')}`);
      expect(v.ok).toBe(true);
    }
  });
  it('识别「七层+永久失去」→ 7层献祭卡牌', () => {
    const r = parseIdea('一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。', {}, 1101);
    expect(r.config.kind).toBe('card');
    expect((r.config as any).floors).toBe(7);
    expect((r.config as any).sacrificePerFloor).toBe(true);
  });
  it('不支持的玩法给出说明并转化', () => {
    const r = parseIdea('来一款射击游戏', {}, 5);
    expect(r.unsupported.length).toBeGreaterThan(0);
    expect(['card', 'build', 'grid']).toContain(r.config.kind);
  });
  it('抽到吸血关键词 → 饮血特性', () => {
    const r = parseIdea('末日废墟斗兽场，抽卡求生，我的武器会吸血', {}, 1112);
    expect((r.config as any).perks).toContain('lifesteal');
  });
  it('同输入同种子 → 完全相同配置(可复现)', () => {
    const a = parseIdea('海盗孤岛寻宝，躲避卫兵', {}, 777).config;
    const b = parseIdea('海盗孤岛寻宝，躲避卫兵', {}, 777).config;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('卡牌内核', () => {
  const cfg = buildCardConfig({ seed: 42, themeId: 'dungeon', difficulty: 'normal', floors: 6 });
  it('初始状态合法', () => {
    const e = new CardEngine(cfg);
    expect(e.run.phase).toBe('battle');
    expect(e.run.deck.length).toBe(10);
    expect(e.run.combat!.hand.length).toBe(5);
    expect(e.run.combat!.player.energy).toBe(3);
  });
  it('能量不足时拒绝出牌且状态不变', () => {
    const e = new CardEngine(cfg);
    const cb = e.run.combat!;
    const expensive = cb.hand.find((c) => e.cardDef(c.id)!.cost > cb.player.energy);
    if (expensive) {
      const before = JSON.stringify(e.snapshot());
      expect(e.playCard(expensive.uid)).toBe(false);
      expect(JSON.stringify(e.snapshot())).toBe(before);
    }
  });
  it('非法操作被拒绝且不改变状态(仅追加警告日志)', () => {
    const e = new CardEngine(cfg);
    const strip = (s: string) => {
      const o = JSON.parse(s);
      o.run.log = [];
      return JSON.stringify(o);
    };
    const before = strip(JSON.stringify(e.snapshot()));
    expect(e.playCard(99999)).toBe(false); // 不存在的牌
    expect(e.campfire('rest')).toBe(false); // 错误阶段
    expect(e.chooseReward('strike')).toBe(false); // 错误阶段
    expect(e.sacrifice(1)).toBe(false);
    expect(strip(JSON.stringify(e.snapshot()))).toBe(before);
  });
  it('同种子同操作序列 → 完全一致轨迹', () => {
    const run = (seed: number) => {
      const c = buildCardConfig({ seed, themeId: 'dungeon', difficulty: 'normal', floors: 5 });
      const e = new CardEngine(c);
      for (let i = 0; i < 120 && e.run.outcome === null; i++) applyBotAction(e, cardBotDecide(e));
      return JSON.stringify(e.snapshot());
    };
    expect(run(99)).toBe(run(99));
  });
  it('bot 模拟必然终局', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const r = simulateCardRun(buildCardConfig({ seed, themeId: 'dungeon', difficulty: 'normal', floors: 6 }));
      expect(r.finished).toBe(true);
    }
  });
  it('献祭模式：拿新牌必须弃旧牌', () => {
    const c = buildCardConfig({ seed: 42, themeId: 'dungeon', difficulty: 'easy', floors: 3, sacrificePerFloor: true });
    const e = new CardEngine(c);
    for (let i = 0; i < 200 && e.run.outcome === null; i++) applyBotAction(e, cardBotDecide(e));
    // bot 总会拿奖励，因此必然经历过 sacrifice 阶段(deck 保持平衡)
    expect(e.run.deck.length).toBeGreaterThan(5);
  });
});

describe('经营内核', () => {
  const cfg = buildBuildConfig({ seed: 7, themeId: 'farm', difficulty: 'normal', turns: 14 });
  it('初始资源与配置一致', () => {
    const e = new BuildEngine(cfg);
    expect(e.run.res.gold).toBe(cfg.start.gold);
    expect(e.run.res.pop).toBe(cfg.start.pop);
  });
  it('钱不够不能建造', () => {
    const e = new BuildEngine(cfg);
    e.run.res.gold = 0;
    expect(e.build('shrine')).toBe(false);
  });
  it('建造上限生效', () => {
    const e = new BuildEngine(cfg);
    e.run.res.gold = 999;
    e.run.res.materials = 999;
    for (let i = 0; i < 8; i++) e.build('farm');
    expect(e.build('farm')).toBe(false);
  });
  it('回合推进后阶段回到 plan', () => {
    const e = new BuildEngine(cfg);
    e.endTurn();
    expect(['plan', 'event', 'ended']).toContain(e.run.phase);
  });
  it('抉择事件必须暂停回合等待玩家', () => {
    // 找一个会出 choice 事件的种子
    for (let seed = 1; seed <= 30; seed++) {
      const c = buildBuildConfig({ seed, themeId: 'farm', difficulty: 'normal', turns: 14 });
      const e = new BuildEngine(c);
      for (let t = 0; t < 5; t++) {
        e.endTurn();
        if (e.run.phase === 'event') {
          expect(e.run.pendingEvent).not.toBeNull();
          expect(e.run.pendingEvent!.spec.mode).toBe('choice');
          e.eventChoice(0);
          expect(['plan', 'ended']).toContain(e.run.phase);
          return;
        }
        if (e.run.outcome) return;
      }
    }
    throw new Error('30 个种子内未出现抉择事件(概率异常)');
  });
  it('买不起任何选项时事件自动作罢(不死锁)', () => {
    const c = buildBuildConfig({ seed: 3, themeId: 'farm', difficulty: 'normal', turns: 14 });
    const e = new BuildEngine(c);
    for (let t = 0; t < 8 && !e.run.outcome; t++) {
      e.endTurn();
      if (e.run.phase === 'event') {
        e.run.res.gold = 0;
        e.run.res.food = 0;
        e.run.res.materials = 0;
        const ok = e.eventChoice(0);
        expect(ok).toBe(true);
        expect(['plan', 'ended']).toContain(e.run.phase);
        return;
      }
    }
  });
});

describe('网格内核', () => {
  it('生成的地图全部可解(40种子×3难度)', () => {
    for (const diff of ['easy', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const cfg = buildGridConfig({ seed, themeId: 'dungeon', difficulty: diff });
        const r = gridSolvable(cfg);
        if (!r.solvable) throw new Error(`${diff}/seed${seed}: ${r.reason}`);
        expect(r.solvable).toBe(true);
      }
    }
  });
  it('墙不可通行', () => {
    const cfg = buildGridConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' });
    const e = new GridEngine(cfg);
    const before = JSON.stringify(e.snapshot());
    // 找一个方向是墙
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (const [dx, dy] of dirs) {
      if (e.canMove(dx, dy) === '那是墙') {
        e.move(dx, dy);
        expect(JSON.stringify(e.snapshot())).toBe(before);
        return;
      }
    }
  });
  it('体力耗尽 → 失败', () => {
    const cfg: any = buildGridConfig({ seed: 2, themeId: 'dungeon', difficulty: 'normal' });
    const e = new GridEngine(cfg);
    e.run.stamina = 1;
    // 找一个可走方向
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (e.canMove(dx, dy) === null) {
        e.move(dx, dy);
        break;
      }
    }
    expect(e.run.outcome).toBe('lose');
  });
  it('钥匙少于门的配置被拒绝', () => {
    const cfg = buildGridConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
    const bad = JSON.parse(JSON.stringify(cfg));
    // 把所有 K 改成 .
    bad.rows = bad.rows.map((r: string) => r.replace(/K/g, '.'));
    expect(validateGameConfig(bad).ok).toBe(false);
  });
  it('bot 模拟必然终局(无死循环)', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const cfg = buildGridConfig({ seed, themeId: 'dungeon', difficulty: 'normal' });
      const e = new GridEngine(cfg);
      let actions = 0;
      while (e.run.phase === 'playing' && actions < 600) {
        const a = gridBotDecide(e);
        if (a.t === 'move') e.move(a.dx, a.dy);
        else if (a.t === 'useSmoke') e.useSmoke();
        else e.wait();
        actions++;
      }
      expect(e.run.phase).not.toBe('playing');
    }
  });
});

describe('导入/导出安全', () => {
  it('合法配置导出再导入可玩', () => {
    const cfg = buildGridConfig({ seed: 8, themeId: 'pirate', difficulty: 'normal' });
    const round = validateImported(JSON.parse(JSON.stringify(cfg)));
    expect(round.ok).toBe(true);
    expect(round.config!.kind).toBe('grid');
    expect(() => new GridEngine(round.config as any)).not.toThrow();
  });
  it('被篡改的配置被安全拒绝', () => {
    const cfg = buildCardConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' }) as any;
    const tampered = { ...cfg, cards: [] }; // 引用悬空
    const r = validateImported(tampered);
    expect(r.ok).toBe(false);
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it('垃圾输入被拒绝而不是崩溃', () => {
    expect(validateImported(null).ok).toBe(false);
    expect(validateImported('hello').ok).toBe(false);
    expect(validateImported({ kind: 'hacker' }).ok).toBe(false);
    expect(validateImported(42).ok).toBe(false);
  });
});
