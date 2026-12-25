/**
 * 内核F：点灯解谜（Lights Out）引擎。
 * 规则：点击一盏灯会翻转它自己与上下左右的灯，目标是把整片灯阵全部点亮。
 * 纯状态机，不依赖 UI；求解器用「枚举第一行 + 追灯」给出最少步数解。
 */
import type { PuzzleConfig } from '../../schema';

export interface PuzzleLogEntry {
  move: number;
  text: string;
  kind: 'info' | 'good' | 'bad';
}

export interface PuzzleRun {
  size: number;
  grid: number[][];
  movesUsed: number;
  movesLeft: number;
  log: PuzzleLogEntry[];
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
}

export function parsePuzzleRows(cfg: Pick<PuzzleConfig, 'rows'>): number[][] {
  return cfg.rows.map((row) => row.split('').map((ch) => (ch === '1' ? 1 : 0)));
}

export function puzzleSolved(grid: number[][]): boolean {
  return grid.every((row) => row.every((v) => v === 1));
}

/** 点 (x,y) 会翻转哪些格子：标准十字、斜角、整行整列。 */
export function applyToggle(grid: number[][], x: number, y: number, variant?: string): void {
  const size = grid.length;
  for (let ny = 0; ny < size; ny++) {
    for (let nx = 0; nx < size; nx++) {
      const dx = Math.abs(nx - x);
      const dy = Math.abs(ny - y);
      const hit =
        variant === 'line' ? dx === 0 || dy === 0 : variant === 'diagonal' ? dx === dy && dx <= 1 : dx + dy <= 1;
      if (hit) grid[ny][nx] ^= 1;
    }
  }
}

/** 求最少点击解：每格点或不点，枚举全部组合（最大 4×4 = 65536 种）。 */
export function solvePuzzle(grid: number[][], variant?: string): { x: number; y: number }[] {
  const size = grid.length;
  const n = size * size;
  const bits = (g: number[][]) => g.flat().reduce((m, v, i) => m | (v << i), 0);
  const masks = Array.from({ length: n }, (_, i) => {
    const blank = grid.map((r) => r.map(() => 0));
    applyToggle(blank, i % size, Math.floor(i / size), variant);
    return bits(blank);
  });
  const start = bits(grid);
  const full = (1 << n) - 1;
  let best = -1;
  let bestCount = n + 1;
  for (let pick = 0; pick <= full; pick++) {
    let state = start;
    let count = 0;
    for (let i = 0; i < n; i++) {
      if (pick & (1 << i)) {
        state ^= masks[i];
        count++;
      }
    }
    if (state === full && count < bestCount) {
      best = pick;
      bestCount = count;
    }
  }
  if (best < 0) return [];
  return Array.from({ length: n }, (_, i) => i)
    .filter((i) => best & (1 << i))
    .map((i) => ({ x: i % size, y: Math.floor(i / size) }));
}

export class PuzzleEngine {
  cfg: PuzzleConfig;
  run: PuzzleRun;

  constructor(cfg: PuzzleConfig) {
    this.cfg = cfg;
    const grid = parsePuzzleRows(cfg);
    this.run = {
      size: cfg.size,
      grid,
      movesUsed: 0,
      movesLeft: cfg.moves,
      log: [
        {
          move: 0,
          text: `「${cfg.title}」灯阵亮起：在 ${cfg.moves} 次点击内点亮全部 ${cfg.size * cfg.size} 盏灯`,
          kind: 'info',
        },
      ],
      outcome: null,
      loseReason: null,
    };
  }

  toggle(x: number, y: number): boolean {
    if (this.run.outcome) return false;
    if (x < 0 || y < 0 || x >= this.run.size || y >= this.run.size) return false;
    applyToggle(this.run.grid, x, y, this.cfg.variant);
    this.run.movesUsed += 1;
    this.run.movesLeft -= 1;
    this.run.log.push({
      move: this.run.movesUsed,
      text: `点击 (${x + 1},${y + 1})，剩余 ${this.run.movesLeft} 次机会`,
      kind: 'info',
    });
    if (puzzleSolved(this.run.grid)) {
      this.run.outcome = 'win';
      this.run.log.push({ move: this.run.movesUsed, text: '灯阵全亮，机关解除！', kind: 'good' });
      return true;
    }
    if (this.run.movesLeft <= 0) {
      this.run.outcome = 'lose';
      this.run.loseReason = '点击次数用尽';
      this.run.log.push({ move: this.run.movesUsed, text: '点击次数用尽，机关锁死', kind: 'bad' });
    }
    return true;
  }
}
