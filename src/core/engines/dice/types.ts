import type { RngSnapshot } from '../../rng';

export type DiceAction = 'strike' | 'guard' | 'charge';

export interface DiceLogEntry {
  round: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'warn';
}

/** 骰子内核的对局状态（boardgame.io 的 G）。 */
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
  /** 随机数状态：保证同种子同操作序列完全复现 */
  rng: RngSnapshot;
}
