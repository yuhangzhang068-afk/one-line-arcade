import { Rng } from '../rng';

/* ------- 网格地图生成辅助（从 builders 拆出，保持单文件行数门禁） ------- */
export interface Cell {
  x: number;
  y: number;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function roomCenter(r: Room): Cell {
  return { x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) };
}
export function key(c: Cell): string {
  return `${c.x},${c.y}`;
}

export function generateMap(rng: Rng, width: number, height: number): { rooms: Room[]; walk: Cell[] } | null {
  const grid: string[][] = Array.from({ length: height }, () => new Array(width).fill('#'));
  const rooms: Room[] = [];
  for (let attempt = 0; attempt < 40 && rooms.length < 6; attempt++) {
    const w = rng.int(3, 6),
      h = rng.int(2, 4);
    const x = rng.int(1, width - w - 1),
      y = rng.int(1, height - h - 1);
    const r = { x, y, w, h };
    if (rooms.some((o) => x < o.x + o.w + 1 && x + w + 1 > o.x && y < o.y + o.h + 1 && y + h + 1 > o.y)) continue;
    rooms.push(r);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) grid[yy][xx] = '.';
  }
  if (rooms.length < 3) return null;
  const carve = (c: Cell) => {
    if (c.y > 0 && c.y < height - 1 && c.x > 0 && c.x < width - 1) grid[c.y][c.x] = '.';
  };
  for (let i = 1; i < rooms.length; i++) {
    const a = roomCenter(rooms[i - 1]),
      b = roomCenter(rooms[i]);
    let cx = a.x,
      cy = a.y;
    while (cx !== b.x) {
      carve({ x: cx + Math.sign(b.x - cx), y: cy });
      cx += Math.sign(b.x - cx);
    }
    while (cy !== b.y) {
      carve({ x: cx, y: cy + Math.sign(b.y - cy) });
      cy += Math.sign(b.y - cy);
    }
  }
  // 1-2 条额外环路
  for (let i = 0; i < rng.int(1, 2) && rooms.length > 2; i++) {
    const a = roomCenter(rng.pick(rooms)),
      b = roomCenter(rng.pick(rooms));
    let cx = a.x,
      cy = a.y;
    while (cy !== b.y) {
      carve({ x: cx, y: cy + Math.sign(b.y - cy) });
      cy += Math.sign(b.y - cy);
    }
    while (cx !== b.x) {
      carve({ x: cx + Math.sign(b.x - cx), y: cy });
      cx += Math.sign(b.x - cx);
    }
  }
  const walk: Cell[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (grid[y][x] === '.') walk.push({ x, y });
  return { rooms, walk };
}

export function isCorridor(map: { rooms: Room[] }, c: Cell, width: number, height: number): boolean {
  const inRoom = map.rooms.some((r) => c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h);
  if (inRoom) return false;
  if (c.x <= 0 || c.x >= width - 1 || c.y <= 0 || c.y >= height - 1) return false;
  return true;
}

export function bfs(walk: Cell[], from: Cell, width: number, height: number, blocked?: Set<string>): number[] {
  const dist = new Array(width * height).fill(undefined) as (number | undefined)[];
  const walkSet = new Set(walk.map(key));
  const q: Cell[] = [from];
  dist[from.y * width + from.x] = 0;
  while (q.length) {
    const c = q.shift()!;
    const d = dist[c.y * width + c.x]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const n = { x: c.x + dx, y: c.y + dy };
      const k = key(n);
      if (!walkSet.has(k) || blocked?.has(k)) continue;
      if (n.x < 0 || n.y < 0 || n.x >= width || n.y >= height) continue;
      if (dist[n.y * width + n.x] !== undefined) continue;
      dist[n.y * width + n.x] = d + 1;
      q.push(n);
    }
  }
  return dist as number[];
}

export function pickFar(
  rng: Rng,
  cells: Cell[],
  dist: number[],
  width: number,
  minD: number,
  taken: Set<string>
): Cell | null {
  const candidates = cells.filter((c) => !taken.has(key(c)) && (dist[c.y * width + c.x] ?? 0) >= minD);
  if (!candidates.length) return null;
  return rng.pick(candidates);
}

/** 从 spawn 做受限随机游走，生成相邻连接的巡逻路径点(全程踩在可走瓦片上) */
export function patrolPath(rng: Rng, walk: Cell[], spawn: Cell, width: number, height: number, maxLen: number): Cell[] {
  const walkSet = new Set(walk.map(key));
  const path: Cell[] = [spawn];
  let cur = spawn;
  for (let i = 1; i < maxLen; i++) {
    const options = (
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const
    )
      .map(([dx, dy]) => ({ x: cur.x + dx, y: cur.y + dy }))
      .filter((c) => walkSet.has(key(c)) && c.x > 0 && c.y > 0 && c.x < width - 1 && c.y < height - 1);
    if (!options.length) break;
    const next = rng.pick(options);
    if (path.some((c) => c.x === next.x && c.y === next.y)) break; // 成环则停
    path.push(next);
    cur = next;
  }
  return path;
}
