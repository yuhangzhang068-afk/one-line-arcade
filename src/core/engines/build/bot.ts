/** 小镇模拟玩家：skill 是“这一步挑收益最高走法”的概率，其余随手放。 */
import { BuildEngine, TOWN_DAYS } from './engine';
import type { BuildConfig } from '../../schema';
import { Rng } from '../../rng';

export function townMove(engine: BuildEngine, rng: Rng, skill: number): { offer: number; cell: number } {
  const moves: { offer: number; cell: number; gain: number }[] = [];
  engine.run.offers.forEach((_, offer) => {
    for (let cell = 0; cell < TOWN_DAYS; cell++) {
      const p = engine.preview(offer, cell);
      if (p) moves.push({ offer, cell, gain: p.gain });
    }
  });
  if (rng.next() >= skill) return moves[rng.int(0, moves.length - 1)];
  return moves.reduce((best, m) => (m.gain > best.gain ? m : best), moves[0]);
}

function play(cfg: BuildConfig, rng: Rng, skill: number): BuildEngine {
  const engine = new BuildEngine(cfg);
  for (let i = 0; i < TOWN_DAYS && !engine.run.outcome; i++) {
    const m = townMove(engine, rng, skill);
    engine.place(m.offer, m.cell);
  }
  return engine;
}

/** 目标分：介于“随手放”的均值与“步步取最高”之间，k 越大越难。 */
export function townTarget(cfg: BuildConfig, k: number): number {
  const rng = new Rng(`townTarget:${cfg.seed}`);
  const runs = 24;
  let random = 0;
  for (let i = 0; i < runs; i++) random += play(cfg, rng, 0).run.score;
  random /= runs;
  const greedy = play(cfg, rng, 1).run.score;
  // 能拆了重盖时分数更容易堆上去，目标相应抬高；但不超过步步取最高能拿到的分
  const lift = cfg.variant === 'rebuild' ? 1.18 : 1;
  return Math.max(9, Math.min(greedy, Math.round((random + (greedy - random) * k) * lift)));
}

export function simulateBuildRun(cfg: BuildConfig, skill = 0.6) {
  const engine = play(cfg, new Rng(`townBot:${cfg.seed}`), skill);
  return {
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    turn: engine.run.day,
    prosperity: engine.run.score,
    invalidState: !Number.isFinite(engine.run.score) || engine.run.score < 0,
    engine,
  };
}
