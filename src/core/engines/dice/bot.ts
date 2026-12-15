/** 骰子对决模拟 bot：敌方威胁高时守备，否则强攻；领先时蓄力扩大优势。 */
import { DiceEngine } from './engine';
import type { DiceAction } from './engine';
import type { DiceConfig } from '../../schema';

export function diceBotDecide(engine: DiceEngine): DiceAction {
  const run = engine.run;
  const playerSum = run.playerRoll.reduce((a, b) => a + b + run.chargeBonus, 0);
  const enemySum = Math.round(run.enemyRoll.reduce((a, b) => a + b, 0) * engine.cfg.enemy.aggression);
  if (run.enemyHp <= playerSum) return 'strike';
  if (enemySum > run.playerHp) return playerSum >= enemySum ? 'guard' : 'strike';
  if (enemySum > playerSum + 3 && run.playerHp < engine.cfg.player.hp * 0.6) return 'guard';
  if (run.round <= 2 && run.chargeBonus === 0 && run.enemyHp > playerSum * 2) return 'charge';
  return 'strike';
}

export function simulateDiceRun(cfg: DiceConfig, maxActions = 40) {
  const engine = new DiceEngine(cfg);
  let actions = 0;
  while (engine.run.outcome === null && actions < maxActions) {
    engine.act(diceBotDecide(engine));
    actions++;
  }
  const invalid =
    !Number.isFinite(engine.run.playerHp) ||
    !Number.isFinite(engine.run.enemyHp) ||
    engine.run.playerHp < 0 ||
    engine.run.enemyHp < 0;
  return {
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    actions,
    hp: engine.run.playerHp,
    invalidState: invalid,
    engine,
  };
}
