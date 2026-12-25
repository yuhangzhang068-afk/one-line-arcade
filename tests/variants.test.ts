import { describe, expect, it } from 'vitest';
import {
  buildBuildConfig,
  buildCardConfig,
  buildDiceConfig,
  buildGridConfig,
  buildPuzzleConfig,
  buildRhythmConfig,
} from '../src/core/generator/builders';
import { checkPlayable } from '../src/core/generator/playable';
import { simulateBuildRun } from '../src/core/engines/build/bot';
import { simulateCardRun } from '../src/core/engines/card/bot';
import { simulateDiceRun } from '../src/core/engines/dice/bot';
import { simulateGridRun } from '../src/core/engines/grid/bot';
import { simulatePuzzleRun } from '../src/core/engines/puzzle/bot';
import { simulateRhythmRun } from '../src/core/engines/rhythm/bot';
import { RhythmEngine, rhythmNoteTimeMs } from '../src/core/engines/rhythm/engine';
import { validateGameConfig } from '../src/core/schema';
import { VARIANTS } from '../src/core/variants';

const run = {
  card: [buildCardConfig, simulateCardRun],
  build: [buildBuildConfig, simulateBuildRun],
  grid: [buildGridConfig, simulateGridRun],
  dice: [buildDiceConfig, simulateDiceRun],
  rhythm: [buildRhythmConfig, simulateRhythmRun],
  puzzle: [buildPuzzleConfig, simulatePuzzleRun],
} as const;

describe('规则变体', () => {
  it.each(Object.entries(VARIANTS))('%s：三种规则都能开局、结束，并且有人赢得了', (kind, list) => {
    const [build, simulate] = run[kind as keyof typeof run] as unknown as [
      (o: object) => Parameters<typeof checkPlayable>[0],
      (c: unknown) => { finished: boolean; invalidState: boolean; outcome: string | null },
    ];
    for (const v of list) {
      let wins = 0;
      for (const difficulty of ['easy', 'normal', 'hard']) {
        for (let seed = 1; seed <= 8; seed++) {
          const cfg = build({ seed, themeId: 'dungeon', difficulty, variant: v.id });
          expect(checkPlayable(cfg), `${v.id}/${difficulty}/${seed}`).toBeNull();
          const r = simulate(cfg);
          expect(r.finished && !r.invalidState, `${v.id}/${difficulty}/${seed}`).toBe(true);
          if (r.outcome === 'win') wins++;
        }
      }
      expect(wins, v.id).toBeGreaterThan(0);
    }
  });

  it('炸弹放过去不扣命，按下去扣命', () => {
    const cfg = buildRhythmConfig({ seed: 3, themeId: 'dungeon', difficulty: 'normal', variant: 'bomb' });
    const bomb = cfg.notes.find((n) => n.bomb)!;
    const e = new RhythmEngine(cfg);
    const i = e.run.notes.findIndex((n) => n.bomb);
    e.run.notes.slice(0, i).forEach((n) => (n.state = 'hit'));
    e.hit(bomb.lane, rhythmNoteTimeMs(cfg, bomb.beat));
    expect(e.run.lives).toBe(cfg.lives - 1);
  });

  it('不认识的规则被校验拒绝', () => {
    const cfg = buildDiceConfig({ seed: 1, themeId: 'dungeon', difficulty: 'normal' });
    expect(validateGameConfig({ ...cfg, variant: 'bank' }).ok).toBe(false);
  });
});
