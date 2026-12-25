/**
 * boardgame.io 回合引擎接入层（绞杀者适配器）。
 *
 * 只引入 boardgame.io 的**纯流程引擎**：`InitializeGame` + `CreateGameReducer`
 * （来自 `boardgame.io/internal`）。刻意**不**引入 `boardgame.io/client`：
 * client 会把 redux + svelte 调试面板一起打进浏览器包（实测 71.89 kB gzip），
 * 而 internal 只有 20.73 kB gzip，且不含任何服务端依赖。
 *
 * 我们自己写的这层 store 只有几十行（属 L3 胶水），换来的是：
 * - 回合推进 / 阶段 / 结束判定 全部由成熟件负责（自写回合引擎删除）；
 * - 同一套 Game 定义可直接喂给 `boardgame.io/ai` 的 RandomBot / MCTSBot / Simulate，
 *   E4 的自动试玩不再依赖我们手写的启发式 bot。
 */
import { CreateGameReducer, InitializeGame } from 'boardgame.io/internal';
import type { Game, State } from 'boardgame.io';

const MAKE_MOVE = 'MAKE_MOVE';

export interface Session<G> {
  /** 当前完整状态（G + ctx） */
  getState(): State<G>;
  /** 当前对局数据（就是内核的状态对象） */
  getG(): G;
  /** 派发一个动作（对应内核的一次操作） */
  dispatch(move: string, ...args: unknown[]): void;
  /** 订阅状态变化（React 用 useSyncExternalStore） */
  subscribe(listener: () => void): () => void;
}

export interface SessionOptions {
  /** 传给 game.setup(ctx, setupData) 的初始化数据 */
  setupData?: unknown;
  /** 玩家数：本产品都是单人，默认为 1 */
  numPlayers?: number;
}

/**
 * 建立一个单人对局会话。同一 seed + 同一动作序列 ⇒ 完全一致的结果。
 */
export function createSession<G, P extends Record<string, unknown> = Record<string, unknown>>(
  game: Game<G, P>,
  opts: SessionOptions = {}
): Session<G> {
  let state: State<G> = InitializeGame({
    game: game as Game,
    numPlayers: opts.numPlayers ?? 1,
    setupData: opts.setupData,
  }) as State<G>;
  const reducer = CreateGameReducer({ game: game as Game });
  const listeners = new Set<() => void>();

  return {
    getState: () => state,
    getG: () => state.G,
    dispatch(move: string, ...args: unknown[]) {
      const next = reducer(state, {
        type: MAKE_MOVE,
        payload: { type: move, args, playerID: '0' },
      } as never) as State<G>;
      // INVALID_MOVE / gameover 会返回带 transients.error 的状态；适配层不提交它，
      // 保持既有引擎“非法操作不改变状态”的契约。
      const error = (next as State<G> & { transients?: { error?: unknown } }).transients?.error;
      if (!error && next !== state) {
        state = next;
        for (const l of listeners) l();
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
