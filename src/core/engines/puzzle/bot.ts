/** 点灯解谜模拟 bot：能解时按最优解走，按难度概率出现「手滑」点错一格。 */
import { PuzzleEngine, solvePuzzle } from './engine';
import type { PuzzleConfig } from '../../schema';
import { Rng } from '../../rng';

// E4 接入 seedrandom 后重标：easy 手滑率 0.28→0.22 让胜率回到 70–85% 带内。
const BOT_MISTAKE: Record<PuzzleConfig['difficulty'], number> = { easy: 0.22, normal: 0.32, hard: 0.3 };

export function puzzleBotSolution(cfg: PuzzleConfig): { x: number; y: number }[] {
  const engine = new PuzzleEngine(cfg);
  return solvePuzzle(engine.run.grid, cfg.variant);
}

export function simulatePuzzleRun(cfg: PuzzleConfig, maxActions = 30) {
  const engine = new PuzzleEngine(cfg);
  const rng = new Rng(`puzzleBot:${cfg.seed}`);
  let actions = 0;
  while (!engine.run.outcome && actions < maxActions) {
    const solution = solvePuzzle(engine.run.grid, cfg.variant);
    if (!solution.length) break;
    let pick = solution[0];
    if (rng.chance(BOT_MISTAKE[cfg.difficulty])) {
      const others: { x: number; y: number }[] = [];
      for (let y = 0; y < cfg.size; y++) {
        for (let x = 0; x < cfg.size; x++) {
          if (x !== pick.x || y !== pick.y) others.push({ x, y });
        }
      }
      pick = others[rng.int(0, others.length - 1)];
    }
    engine.toggle(pick.x, pick.y);
    actions++;
  }
  const invalid = !Number.isFinite(actions) || actions < 0 || engine.run.movesLeft < 0 || engine.run.size !== cfg.size;
  return {
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    actions: engine.run.movesUsed,
    movesLeft: engine.run.movesLeft,
    invalidState: invalid,
    engine,
  };
}
