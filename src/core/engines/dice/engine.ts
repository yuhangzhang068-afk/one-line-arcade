/**
 * 内核D：骰子对决引擎(纯状态机)。
 * 每轮双方按种子掷骰；玩家从 强攻/守备/蓄力 中选一个行动，结算后检查胜负。
 */
import type { DiceConfig } from '../../schema';
import { Rng } from '../../rng';

export type DiceAction = 'strike' | 'guard' | 'charge';
export interface DiceLogEntry {
  round: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'warn';
}
export interface DiceRun {
  round: number;
  phase: 'choose' | 'ended';
  playerHp: number;
  enemyHp: number;
  playerRoll: number[];
  enemyRoll: number[];
  chargeBonus: number;
  guard: number;
  log: DiceLogEntry[];
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
}

export class DiceEngine {
  cfg: DiceConfig;
  run: DiceRun;
  private rng: Rng;

  constructor(cfg: DiceConfig) {
    this.cfg = cfg;
    this.rng = new Rng(`dice:${cfg.seed}`);
    this.run = {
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
    };
    this.rollRound();
  }

  private log(text: string, kind: DiceLogEntry['kind'] = 'info'): void {
    this.run.log.push({ round: this.run.round, text, kind });
  }

  private roll(n: number): number[] {
    return Array.from({ length: n }, () => this.rng.int(1, this.cfg.sides));
  }

  private rollRound(): void {
    this.run.playerRoll = this.roll(this.cfg.player.dice);
    this.run.enemyRoll = this.roll(this.cfg.enemy.dice);
    this.run.guard = 0;
  }

  private end(outcome: 'win' | 'lose', reason: string | null): void {
    this.run.outcome = outcome;
    this.run.phase = 'ended';
    this.run.loseReason = reason;
    this.log(
      outcome === 'win' ? `${this.cfg.enemy.name}倒下了，你赢了！` : `${reason ?? '你倒下了'}`,
      outcome === 'win' ? 'good' : 'bad'
    );
  }

  act(action: DiceAction): boolean {
    if (this.run.phase !== 'choose') return false;
    const playerSum = this.run.playerRoll.reduce((a, b) => a + b + this.run.chargeBonus, 0);
    const enemySum = Math.round(this.run.enemyRoll.reduce((a, b) => a + b, 0) * this.cfg.enemy.aggression);
    if (action === 'strike') {
      this.run.enemyHp = Math.max(0, this.run.enemyHp - playerSum);
      this.log(
        `强攻：掷出 ${this.run.playerRoll.join('+')}${this.run.chargeBonus ? `+蓄力${this.run.chargeBonus}` : ''} = ${playerSum}，${this.cfg.enemy.name}剩 ${this.run.enemyHp}`,
        'good'
      );
      this.run.chargeBonus = 0;
    } else if (action === 'guard') {
      const blocked = playerSum;
      const taken = Math.max(0, enemySum - blocked);
      const before = this.run.playerHp;
      this.run.playerHp = Math.max(0, this.run.playerHp - taken);
      this.log(
        `守备：格挡 ${blocked}，敌方 ${enemySum} 造成 ${this.run.playerHp < before ? before - this.run.playerHp : 0} 伤害`,
        'info'
      );
    } else {
      this.run.chargeBonus = Math.min(6, this.run.chargeBonus + 2);
      this.log(`蓄力：下轮强攻 +${this.run.chargeBonus}`, 'info');
    }
    if (this.run.enemyHp <= 0) return this.finish('win', null);
    if (action !== 'guard') {
      const taken = Math.max(0, enemySum - (this.run.guard ?? 0));
      if (taken > 0) {
        this.run.playerHp = Math.max(0, this.run.playerHp - taken);
        this.log(`${this.cfg.enemy.name}反击：掷出 ${enemySum}，你受到 ${taken} 伤害并剩 ${this.run.playerHp}`, 'bad');
      }
    }
    if (this.run.playerHp <= 0) return this.finish('lose', '生命归零');
    if (this.run.round >= this.cfg.rounds) return this.finish('lose', '轮数用尽');
    this.run.round++;
    this.rollRound();
    return true;
  }

  private finish(outcome: 'win' | 'lose', reason: string | null): boolean {
    this.end(outcome, reason);
    return true;
  }
}
