import { describe, expect, it } from 'vitest';
import { createSession } from '../src/core/bgio/session';
import { createDiceGame } from '../src/core/engines/dice/game';
import { buildDiceConfig } from '../src/core/generator/diceBuilder';

describe('boardgame.io dice adapter', () => {
  it('replays the same seed and action sequence exactly', () => {
    const cfg = buildDiceConfig({ seed: 90210, difficulty: 'normal', themeId: 'dungeon' });
    const a = createSession(createDiceGame(cfg));
    const b = createSession(createDiceGame(cfg));
    for (const action of ['charge', 'strike', 'guard', 'strike']) {
      a.dispatch('act', action);
      b.dispatch('act', action);
    }
    expect(a.getState()).toEqual(b.getState());
    expect(a.getG().rng.uses).toBeGreaterThan(0);
  });

  it('rejects invalid moves without changing state', () => {
    const cfg = buildDiceConfig({ seed: 77, difficulty: 'normal', themeId: 'dungeon' });
    const s = createSession(createDiceGame(cfg));
    const before = s.getState();
    s.dispatch('act', 'not-a-move');
    expect(s.getState()).toBe(before);
  });

  it('stops accepting actions after a terminal result', () => {
    const cfg = buildDiceConfig({ seed: 6403, difficulty: 'normal', themeId: 'dungeon' });
    const s = createSession(createDiceGame(cfg));
    for (let i = 0; i < 30 && !s.getG().outcome; i++) s.dispatch('act', 'strike');
    expect(s.getG().outcome).not.toBeNull();
    expect(s.getState().ctx.gameover).toEqual({ winner: s.getG().outcome === 'win' ? '0' : '1' });
    const before = s.getState();
    s.dispatch('act', 'guard');
    expect(s.getState()).toBe(before);
  });
});
