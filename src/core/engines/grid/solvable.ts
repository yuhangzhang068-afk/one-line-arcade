/**
 * 网格配置可解性验证器：
 * 用状态搜索证明「收集 requireTreasures 件宝物并抵达出口」可行。
 * 状态 = (玩家所在格, 已开门集合, 已取钥匙/宝物数)。因为钥匙与门一一对应且钥匙不会消失，
 * 用 BFS over (cell, keysMask, treasuresCollected) 即可(门数≤几个，状态空间很小)。
 */
import type { GridConfig } from '../../schema';

export function gridSolvable(cfg: GridConfig): { solvable: boolean; reason: string; steps?: number } {
  const W = cfg.width;
  const doors: number[] = []; // cell keys (idx)
  const doorId = new Map<number, number>();
  const keys: number[] = [];
  const keyId = new Map<number, number>();
  const treasures: number[] = [];
  let start = -1,
    exit = -1;
  for (let y = 0; y < cfg.height; y++) {
    for (let x = 0; x < cfg.width; x++) {
      const ch = cfg.rows[y][x];
      const k = y * W + x;
      if (ch === 'S') start = k;
      else if (ch === 'E') exit = k;
      else if (ch === 'D') {
        doorId.set(k, doors.length);
        doors.push(k);
      } else if (ch === 'K') {
        keyId.set(k, keys.length);
        keys.push(k);
      } else if (ch === 'T') treasures.push(k);
    }
  }
  if (start < 0 || exit < 0) return { solvable: false, reason: '缺少起点或出口' };

  // 宝物按位记录，来回踩同一格不会重复计数
  const states = new Set<string>([`${start}:0:0`]);
  const queue = [{ cell: start, keys: 0, tre: 0, steps: 0 }];
  const count = (mask: number) => mask.toString(2).split('1').length - 1;
  for (let head = 0; head < queue.length; head++) {
    const st = queue[head];
    if (st.cell === exit && count(st.tre) >= cfg.requireTreasures)
      return { solvable: true, reason: 'ok', steps: st.steps };
    const cx = st.cell % W,
      cy = Math.floor(st.cell / W);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= cfg.height) continue;
      const ch = cfg.rows[ny][nx];
      if (ch === '#') continue;
      const nk = ny * W + nx;
      let nKeys = st.keys,
        nTre = st.tre;
      if (ch === 'D') {
        const di = doorId.get(nk)!;
        const needBit = 1 << di;
        if (di < keys.length && (st.keys & needBit) === 0) continue; // 没钥匙，过不去
      }
      if (ch === 'K') {
        const ki = keyId.get(nk)!;
        nKeys |= 1 << ki;
      }
      if (ch === 'T') nTre = st.tre | (1 << treasures.indexOf(nk));
      const ns = `${nk}:${nKeys}:${nTre}`;
      if (states.has(ns)) continue;
      states.add(ns);
      queue.push({ cell: nk, keys: nKeys, tre: nTre, steps: st.steps + 1 });
    }
  }
  return { solvable: false, reason: `无法收集 ${cfg.requireTreasures} 件宝物并抵达出口` };
}
