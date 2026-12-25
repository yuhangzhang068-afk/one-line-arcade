/**
 * 骰子对决内核的 boardgame.io Game 定义。
 *
 * 回合语义：boardgame.io 的一个 turn = 一轮对决；玩家在 move `act` 里选择
 * 强攻 / 守备 / 蓄力，结算后由流程引擎推进到下一轮（turn.onEnd 负责掷新骰）。
 * 胜负判定交给 Game 级 endIf。
 */
import type { Game } from 'boardgame.io';
import { INVALID_MOVE } from 'boardgame.io/core';
import type { DiceConfig } from '../../schema';
import { Rng } from '../../rng';
import type { DiceAction, DiceLogEntry, DiceRun } from './types';

/** boardgame.io 内置的 events 插件 API（本项目只用 endTurn）。 */
type DicePluginAPIs = {
  events: { endTurn: (arg?: { next: string }) => void };
};

/** 本轮三种动作的后果（引擎与界面共用同一套算式）。 */
export function diceForecast(cfg: DiceConfig, G: DiceRun) {
  const pair = (roll: number[]) => (cfg.variant === 'pairs' && new Set(roll).size < roll.length ? 1.5 : 1);
  const mine = Math.round(G.playerRoll.reduce((a, b) => a + b + G.chargeBonus, 0) * pair(G.playerRoll));
  const foe = Math.round(G.enemyRoll.reduce((a, b) => a + b, 0) * cfg.enemy.aggression * pair(G.enemyRoll));
  return {
    mine,
    foe,
    strike: { deal: mine, take: mine >= G.enemyHp ? 0 : foe },
    guard: {
      deal: cfg.variant === 'reflect' ? Math.max(0, mine - foe) : 0,
      take: Math.max(0, foe - mine),
    },
    charge: { deal: 0, take: foe },
  };
}

export function createDiceGame(cfg: DiceConfig): Game<DiceRun, DicePluginAPIs> {
  const freshRng = () => new Rng(`dice:${cfg.seed}`);

  const roll = (r: Rng, n: number) => Array.from({ length: n }, () => r.int(1, cfg.sides));

  const pushLog = (G: DiceRun, text: string, kind: DiceLogEntry['kind'] = 'info') => {
    G.log.push({ round: G.round, text, kind });
  };

  const setup = (): DiceRun => {
    const r = freshRng();
    const G: DiceRun = {
      round: 1,
      phase: 'choose',
      playerHp: cfg.player.hp,
      enemyHp: cfg.enemy.hp,
      playerRoll: [],
      enemyRoll: [],
      chargeBonus: 0,
      guard: 0,
      log: [{ round: 0, text: `「${cfg.title}」开局：${cfg.rounds} 轮内击倒${cfg.enemy.name}`, kind: 'info' }],
      outcome: null,
      loseReason: null,
      rng: r.snapshot(),
    };
    G.playerRoll = roll(r, cfg.player.dice);
    G.enemyRoll = roll(r, cfg.enemy.dice);
    G.rng = r.snapshot();
    return G;
  };

  return {
    name: 'dice-duel',
    seed: cfg.seed,
    minPlayers: 1,
    maxPlayers: 1,
    setup: () => setup(),
    moves: {
      act: ({ G, events }, action: DiceAction) => {
        if (G.outcome) return INVALID_MOVE;
        if (action !== 'strike' && action !== 'guard' && action !== 'charge') return INVALID_MOVE;

        const r = Rng.restore(G.rng);
        const forecast = diceForecast(cfg, G);
        const { mine: playerSum, foe: enemySum } = forecast;

        if (action === 'strike') {
          G.enemyHp = Math.max(0, G.enemyHp - playerSum);
          pushLog(
            G,
            `强攻：掷出 ${G.playerRoll.join('+')}${G.chargeBonus ? `+蓄力${G.chargeBonus}` : ''} ${cfg.variant === 'pairs' && new Set(G.playerRoll).size < G.playerRoll.length ? '，对子×1.5' : ''} = ${playerSum}，${cfg.enemy.name}剩 ${G.enemyHp}`,
            'good'
          );
          G.chargeBonus = 0;
        } else if (action === 'guard') {
          const blocked = playerSum;
          const taken = Math.max(0, enemySum - blocked);
          const before = G.playerHp;
          const back = forecast.guard.deal;
          if (back > 0) {
            G.enemyHp = Math.max(0, G.enemyHp - back);
            pushLog(G, `反震：${back} 点弹回，${cfg.enemy.name}剩 ${G.enemyHp}`, 'good');
          }
          G.playerHp = Math.max(0, G.playerHp - taken);
          pushLog(
            G,
            `守备：格挡 ${blocked}，敌方 ${enemySum} 造成 ${G.playerHp < before ? before - G.playerHp : 0} 伤害`,
            'info'
          );
        } else {
          G.chargeBonus = Math.min(6, G.chargeBonus + 2);
          pushLog(G, `蓄力：下轮强攻 +${G.chargeBonus}`, 'info');
        }

        if (G.enemyHp <= 0) {
          G.phase = 'ended';
          G.outcome = 'win';
          G.loseReason = null;
          pushLog(G, `${cfg.enemy.name}倒下了，你赢了！`, 'good');
          G.rng = r.snapshot();
          return;
        }
        if (action !== 'guard') {
          const taken = Math.max(0, enemySum - (G.guard ?? 0));
          if (taken > 0) {
            G.playerHp = Math.max(0, G.playerHp - taken);
            pushLog(G, `${cfg.enemy.name}反击：掷出 ${enemySum}，你受到 ${taken} 伤害并剩 ${G.playerHp}`, 'bad');
          }
        }
        if (G.playerHp <= 0) {
          G.phase = 'ended';
          G.outcome = 'lose';
          G.loseReason = '生命归零';
          pushLog(G, '生命归零', 'bad');
          G.rng = r.snapshot();
          return;
        }
        if (G.round >= cfg.rounds) {
          G.phase = 'ended';
          G.outcome = 'lose';
          G.loseReason = '轮数用尽';
          pushLog(G, '轮数用尽', 'bad');
          G.rng = r.snapshot();
          return;
        }
        G.rng = r.snapshot();
        // 交给 boardgame.io 的流程引擎推进到下一轮
        events.endTurn();
      },
    },
    turn: {
      // 一轮结束 → 进入下一轮，掷新骰子
      onEnd: ({ G }) => {
        if (G.outcome) return;
        G.round += 1;
        const r = Rng.restore(G.rng);
        G.playerRoll = roll(r, cfg.player.dice);
        G.enemyRoll = roll(r, cfg.enemy.dice);
        G.guard = 0;
        G.rng = r.snapshot();
      },
    },
    // 终局要带上 winner：boardgame.io/ai 的 MCTSBot 靠 playout 返回的 ctx.gameover.winner
    // 回传胜率（只返回 true 的话 MCTS 无法区分赢/输，学不到任何东西）。
    endIf: ({ G }) => (G.outcome === 'win' ? { winner: '0' } : G.outcome === 'lose' ? { winner: '1' } : undefined),
    // 供 boardgame.io/ai 的 RandomBot / MCTSBot 自动试玩（E4.1）：三个动作的枚举
    ai: {
      enumerate: (G) =>
        G.outcome
          ? []
          : (['strike', 'guard', 'charge'] as DiceAction[]).map((a) => ({
              type: 'MAKE_MOVE' as const,
              payload: { type: 'act', args: [a], playerID: '0' },
            })),
    },
  };
}
