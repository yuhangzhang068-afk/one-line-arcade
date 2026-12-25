/**
 * 内核D：骰子对决引擎。
 *
 * 回合推进 / 结束判定由 **boardgame.io 的流程引擎**负责（`boardgame.io/internal`
 * 的 InitializeGame + CreateGameReducer），规则本身在 `game.ts` 里。
 * 本类只是一层薄门面（facade），保持既有调用方式：`engine.run` / `engine.act()`。
 */
import type { DiceConfig } from '../../schema';
import { createSession, type Session } from '../../bgio/session';
import { createDiceGame } from './game';
import type { DiceAction, DiceLogEntry, DiceRun } from './types';

export type { DiceAction, DiceLogEntry, DiceRun };

export class DiceEngine {
  cfg: DiceConfig;
  private session: Session<DiceRun>;

  constructor(cfg: DiceConfig) {
    this.cfg = cfg;
    this.session = createSession(createDiceGame(cfg));
  }

  /** 当前对局状态（boardgame.io 的 G） */
  get run(): DiceRun {
    return this.session.getG();
  }

  /** 执行一个动作；非法或已结束返回 false */
  act(action: DiceAction): boolean {
    if (this.run.outcome !== null) return false;
    const before = this.session.getState();
    this.session.dispatch('act', action);
    return this.session.getState() !== before;
  }

  /** 订阅状态变化（React 用） */
  subscribe(listener: () => void): () => void {
    return this.session.subscribe(listener);
  }
}
