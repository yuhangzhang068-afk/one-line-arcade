/** 网格内核模拟 bot：BFS 寻路(优先避开守卫当前视野)，先拿宝物再去出口。 */
import { GridEngine, type Cell } from './engine';
import type { GridConfig } from '../../schema';

type Vec = Cell;

function bfsPath(engine: GridEngine, from: Vec, targets: Vec[], openDoors: boolean): Vec[] | null {
  const W = engine.cfg.width,
    H = engine.cfg.height;
  const tiles = engine.tileGrid;
  const prev = new Map<number, number>();
  const startKey = from.y * W + from.x;
  const q: number[] = [startKey];
  const seen = new Set<number>([startKey]);
  const targetKeys = new Set(targets.map((t) => t.y * W + t.x));
  while (q.length) {
    const cur = q.shift()!;
    if (targetKeys.has(cur) && cur !== startKey) {
      const path: Vec[] = [];
      let k = cur;
      while (k !== startKey) {
        path.push({ x: k % W, y: Math.floor(k / W) });
        k = prev.get(k)!;
      }
      return path.reverse();
    }
    const cx = cur % W,
      cy = Math.floor(cur / W);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = tiles[ny][nx];
      if (t === '#') continue;
      if (t === 'D' && !openDoors) continue;
      if (t === 'D' && engine.run.keys <= 0 && !targetKeys.has(ny * W + nx)) continue;
      const nk = ny * W + nx;
      if (seen.has(nk)) continue;
      seen.add(nk);
      prev.set(nk, cur);
      q.push(nk);
    }
  }
  return null;
}

function guardVisionUnion(engine: GridEngine): Set<number> {
  const s = new Set<number>();
  for (const g of engine.run.guards) {
    for (const c of engine.guardVisionCells(g)) s.add(c.y * engine.cfg.width + c.x);
  }
  return s;
}

/** 危险区 = 当前视野 ∪ 守卫下一格位置周边(预测) ∪ 守卫所占格 */
function dangerUnion(engine: GridEngine): Set<number> {
  const s = guardVisionUnion(engine);
  const W = engine.cfg.width;
  for (const g of engine.run.guards) {
    s.add(g.y * W + g.x);
    const next = g.path[(g.pathIdx + 1) % g.path.length];
    // 预测守卫移动后的视野(粗略：以移动方向为朝向的相邻格)
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0, 0],
    ] as const) {
      const ax = next.x + dx,
        ay = next.y + dy;
      if (ax < 0 || ay < 0 || ax >= W || ay >= engine.cfg.height) continue;
      if (engine.tileAt(ax, ay) === '#') continue;
      s.add(ay * W + ax);
    }
  }
  return s;
}

export function gridBotDecide(
  engine: GridEngine,
  waitStreak = 0
): { t: 'move'; dx: number; dy: number } | { t: 'wait' } | { t: 'useSmoke' } {
  const run = engine.run;
  if (run.phase !== 'playing') return { t: 'wait' };
  const W = engine.cfg.width;
  const tiles = engine.tileGrid;
  const treasures: Vec[] = [];
  const exits: Vec[] = [];
  const keys: Vec[] = [];
  for (let y = 0; y < engine.cfg.height; y++)
    for (let x = 0; x < W; x++) {
      if (tiles[y][x] === 'T') treasures.push({ x, y });
      else if (tiles[y][x] === 'E') exits.push({ x, y });
      else if (tiles[y][x] === 'K') keys.push({ x, y });
    }
  const needTreasure = engine.cfg.requireTreasures - run.treasures;
  // 没钥匙时把钥匙也加入目标池：否则宝物在门后时 bot 会原地等到超时。
  const needKey = run.keys <= 0 && keys.length > 0;
  let pool: Vec[];
  if (needTreasure > 0) pool = needKey ? [...keys, ...treasures] : treasures;
  else if (needKey) pool = keys;
  else pool = exits;
  if (!pool.length) pool = exits.length ? exits : keys; // 全拿完宝物但没出口标记(不可能)→兜底
  const vision = dangerUnion(engine);

  // 优先安全路径
  let path: Cell[] | null = safePath(engine, run.player, pool, vision, keys);
  // 连续蛰伏太久（守卫把必经之路堵死）就放弃等待：有烟雾弹先放烟雾，否则硬闯最短路。
  // 否则 bot 会一直等到 400 回合上限，把「打不过」伪装成「找不到路」。
  if (!path && waitStreak >= 6) {
    if (run.items.smoke > 0) return { t: 'useSmoke' };
    path = bfsPath(engine, run.player, pool, true);
  }
  if (!path) {
    // 未被发现时可以蛰伏等待守卫走远；已被看见则必须移动脱离
    const seen = engine.anyGuardSeesPlayer() !== null;
    const near = run.guards.some((g) => Math.abs(g.x - run.player.x) + Math.abs(g.y - run.player.y) <= 4);
    if (!seen && near) return { t: 'wait' };
    path = bfsPath(engine, run.player, pool, true);
  }
  if (!path || !path.length) return { t: 'wait' };
  const next = path[0];
  const dx = next.x - run.player.x,
    dy = next.y - run.player.y;
  // 下一步进入守卫视野且手里有烟雾弹 → 先烟雾
  if (vision.has(next.y * W + next.x) && run.items.smoke > 0 && engine.maxSuspicion() > 40) return { t: 'useSmoke' };
  const err = engine.canMove(dx, dy);
  if (err) {
    // 被挡(如守卫占位/体力) → 等待或冒险绕行
    if (run.guards.some((g) => g.x === next.x && g.y === next.y)) {
      if (run.items.smoke > 0) return { t: 'useSmoke' };
      return { t: 'wait' };
    }
    return { t: 'wait' };
  }
  return { t: 'move', dx, dy };
}

/** 距所有守卫曼哈顿距离≥3 的格子：即使在其视野内也敢闯(很快就能脱离) */
function farFromGuards(engine: GridEngine, x: number, y: number): boolean {
  return engine.run.guards.every((g) => Math.abs(g.x - x) + Math.abs(g.y - y) >= 3);
}

function safePath(engine: GridEngine, from: Vec, targets: Vec[], vision: Set<number>, keys: Vec[]): Vec[] | null {
  // 与 bfsPath 相同，但避免进入守卫视野；若无解回退到普通 BFS
  const W = engine.cfg.width;
  const tiles = engine.tileGrid;
  const prev = new Map<number, number>();
  const startKey = from.y * W + from.x;
  const q: number[] = [startKey];
  const seen = new Set<number>([startKey]);
  const targetKeys = new Set(targets.map((t) => t.y * W + t.x));
  while (q.length) {
    const cur = q.shift()!;
    if (targetKeys.has(cur) && cur !== startKey) {
      const path: Vec[] = [];
      let k = cur;
      while (k !== startKey) {
        path.push({ x: k % W, y: Math.floor(k / W) });
        k = prev.get(k)!;
      }
      return path.reverse();
    }
    const cx = cur % W,
      cy = Math.floor(cur / W);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= engine.cfg.height) continue;
      const t = tiles[ny][nx];
      if (t === '#') continue;
      if (t === 'D' && engine.run.keys <= 0) continue;
      const nk = ny * W + nx;
      if (seen.has(nk)) continue;
      if (vision.has(nk) && !farFromGuards(engine, nx, ny)) continue;
      seen.add(nk);
      prev.set(nk, cur);
      q.push(nk);
    }
  }
  void keys;
  return null;
}

export function simulateGridRun(cfg: GridConfig, maxActions = 600) {
  const engine = new GridEngine(cfg);
  let actions = 0;
  let stall = 0;
  let lastTurn = -1;
  let waitStreak = 0;
  while (engine.run.phase === 'playing' && actions < maxActions) {
    const a = gridBotDecide(engine, waitStreak);
    waitStreak = a.t === 'wait' ? waitStreak + 1 : 0;
    let ok = false;
    if (a.t === 'move') ok = engine.move(a.dx, a.dy);
    else if (a.t === 'useSmoke') ok = engine.useSmoke();
    else ok = engine.wait();
    if (!ok) {
      stall++;
      if (stall > 50) break;
    } else stall = 0;
    if (engine.run.turn === lastTurn && a.t !== 'wait') {
      /* no-op guard */
    }
    lastTurn = engine.run.turn;
    actions++;
  }
  return {
    finished: engine.run.phase !== 'playing',
    outcome: engine.run.outcome,
    turn: engine.run.turn,
    treasures: engine.run.treasures,
    stalled: stall > 50,
    engine,
  };
}
