/** 确定性可玩性校验：schema 之上再查可达性与胜负可判定。合格返回 null，否则返回原因。 */
import { validateGameConfig, type GameConfig } from '../schema';
import { gridSolvable } from '../engines/grid/solvable';
import { parsePuzzleRows, solvePuzzle } from '../engines/puzzle/engine';
import { simulateBuildRun } from '../engines/build/bot';
import { simulateCardRun } from '../engines/card/bot';
import { simulateDiceRun } from '../engines/dice/bot';
import { simulateRhythmRun } from '../engines/rhythm/bot';

export function checkPlayable(config: GameConfig): string | null {
  const v = validateGameConfig(config);
  if (!v.ok) return v.errors[0] ?? 'schema 不通过';
  if (config.kind === 'grid') {
    const r = gridSolvable(config);
    if (!r.solvable) return r.reason;
    return r.steps! * config.moveCost <= config.stamina ? null : '体力走不完最短路线';
  }
  if (config.kind === 'puzzle') {
    const steps = solvePuzzle(parsePuzzleRows(config), config.variant).length;
    return steps > 0 && steps <= config.moves ? null : '灯阵在步数内无解';
  }
  if (config.kind === 'build') return simulateBuildRun(config, 1).outcome === 'win' ? null : '目标人气不可达';
  const run =
    config.kind === 'card'
      ? simulateCardRun(config)
      : config.kind === 'dice'
        ? simulateDiceRun(config)
        : simulateRhythmRun(config);
  return run.finished ? null : '对局无法判定胜负';
}
