/** 新增内核 E（节奏打击）与 F（点灯解谜）测试 + 六骨架覆盖测试。 */
import { describe, it, expect } from 'vitest';
import { buildPuzzleConfig, buildRhythmConfig } from '../src/core/generator/builders';
import { validateGameConfig } from '../src/core/schema';
import { parseIdea } from '../src/core/generator/parser';
import { PRESET_IDEAS } from '../src/core/generator/presets';
import { RhythmEngine, rhythmNoteTimeMs, rhythmAccuracy } from '../src/core/engines/rhythm/engine';
import { simulateRhythmRun } from '../src/core/engines/rhythm/bot';
import { PuzzleEngine, parsePuzzleRows, puzzleSolved, solvePuzzle } from '../src/core/engines/puzzle/engine';
import { simulatePuzzleRun } from '../src/core/engines/puzzle/bot';

describe('节奏打击内核（E）', () => {
  const cfg = buildRhythmConfig({ seed: 7, themeId: 'cyber', difficulty: 'normal' });

  it('配置合法且六种骨架都被解析器识别', () => {
    expect(validateGameConfig(cfg).ok).toBe(true);
    const kinds = new Set(PRESET_IDEAS.map((p) => parseIdea(p.idea, p.overrides, p.seed).config.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(6);
    expect([...kinds]).toEqual(expect.arrayContaining(['rhythm', 'puzzle']));
  });

  it('音游关键词解析为 rhythm 且不报不支持', () => {
    const r = parseIdea('来一场节奏音游，跟着鼓点打歌', { seed: 3 });
    expect(r.detectedKind).toBe('rhythm');
    expect(r.config.kind).toBe('rhythm');
    expect(r.unsupported).toHaveLength(0);
    expect(validateGameConfig(r.config).ok).toBe(true);
  });

  it('命中判定：判定窗内命中加分，空击记 stray，超时扣生命', () => {
    const e = new RhythmEngine(cfg);
    const first = e.run.notes[0];
    const t = rhythmNoteTimeMs(cfg, first.beat);
    e.advance(Math.max(0, t - e.run.elapsedMs));
    expect(e.hit(first.lane, t)).toBe(true);
    expect(e.run.hits).toBe(1);
    expect(e.run.score).toBeGreaterThan(0);
    expect(e.hit(2, t - 9000)).toBe(false);
    expect(e.run.stray).toBe(1);
    const livesBefore = e.run.lives;
    const lastTime = rhythmNoteTimeMs(cfg, cfg.notes[cfg.notes.length - 1].beat);
    e.advance(Math.max(0, lastTime + cfg.hitWindow * 1000 + 60 - e.run.elapsedMs));
    expect(e.run.lives).toBeLessThan(livesBefore);
    expect(['win', 'lose']).toContain(e.run.outcome);
  });

  it('模拟器必然终局、同种子可复现且命中率一致', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const c = buildRhythmConfig({ seed, themeId: 'cyber', difficulty: 'normal' });
      const a = simulateRhythmRun(c);
      const b = simulateRhythmRun(c);
      expect(a.finished).toBe(true);
      expect(a.invalidState).toBe(false);
      expect(a.outcome).toBe(b.outcome);
      expect(a.accuracy).toBeCloseTo(b.accuracy, 10);
      expect(a.accuracy).toBeCloseTo(rhythmAccuracy(a.engine.run), 10);
    }
  });
});

describe('点灯解谜内核（F）', () => {
  const cfg = buildPuzzleConfig({ seed: 7, themeId: 'dungeon', difficulty: 'normal' });

  it('配置合法、初始并非全亮、解析器识别解谜关键词', () => {
    expect(validateGameConfig(cfg).ok).toBe(true);
    expect(puzzleSolved(parsePuzzleRows(cfg))).toBe(false);
    const r = parseIdea('地牢里有一座点灯解谜机关灯阵', { seed: 4 });
    expect(r.detectedKind).toBe('puzzle');
    expect(r.config.kind).toBe('puzzle');
    expect(r.unsupported).toHaveLength(0);
    expect(validateGameConfig(r.config).ok).toBe(true);
  });

  it('求解器给出的最少步数不超过基准解，且每局均可通关', () => {
    for (const diff of ['easy', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const c = buildPuzzleConfig({ seed, themeId: 'dungeon', difficulty: diff });
        const sol = solvePuzzle(parsePuzzleRows(c));
        expect(sol.length).toBeLessThanOrEqual(c.par);
        expect(sol.length).toBeLessThanOrEqual(c.moves);
        const r = simulatePuzzleRun(c);
        expect(r.finished).toBe(true);
        expect(r.invalidState).toBe(false);
      }
    }
  });

  it('点击只翻转十字范围；超出步数判负；同种子可复现', () => {
    const c = buildPuzzleConfig({ seed: 2, themeId: 'dungeon', difficulty: 'easy' });
    const e = new PuzzleEngine(c);
    const before = e.run.grid.map((row) => [...row]);
    e.toggle(0, 0);
    const changed: [number, number][] = [];
    for (let y = 0; y < c.size; y++)
      for (let x = 0; x < c.size; x++) if (before[y][x] !== e.run.grid[y][x]) changed.push([x, y]);
    expect(changed).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
    expect(e.run.movesUsed).toBe(1);
    const dead = new PuzzleEngine({ ...c, size: 3, rows: ['000', '000', '000'], moves: 1, par: 1 });
    dead.toggle(1, 1);
    expect(dead.run.outcome).toBe('lose');
    expect(dead.run.loseReason).toBe('点击次数用尽');
    const a = simulatePuzzleRun(c);
    const b = simulatePuzzleRun(c);
    expect(a.outcome).toBe(b.outcome);
    expect(a.actions).toBe(b.actions);
  });
});
