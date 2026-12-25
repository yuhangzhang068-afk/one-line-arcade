/**
 * 内核C：网格探索与潜行引擎(纯状态机 + Canvas 渲染辅助)。
 * 回合制：玩家行动 1 步 → 守卫沿巡逻路径走 1 步 → 视野/疑心结算。
 * 胜利：收集足够宝物后抵达出口；失败：被捕 / 体力耗尽 / 超过回合上限。
 */
import type { GridConfig } from '../../schema';
import { Rng } from '../../rng';

export interface Cell {
  x: number;
  y: number;
}
export interface GuardState {
  id: string;
  name: string;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  pathIdx: number;
  path: Cell[];
  range: number;
  suspicion: number;
  alerted: boolean;
  pause: number;
}
export type GridPhase = 'playing' | 'won' | 'lost';
export interface GridRun {
  turn: number;
  player: Cell;
  stamina: number;
  keys: number;
  treasures: number;
  items: { smoke: number; cloak: number };
  cloakTurns: number;
  smokeClouds: { x: number; y: number; turns: number }[];
  guards: GuardState[];
  phase: GridPhase;
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
  discovered: boolean[][];
  log: { turn: number; text: string; kind: 'info' | 'good' | 'bad' | 'warn' }[];
  maxTurns: number;
}

export class GridEngine {
  cfg: GridConfig;
  run: GridRun;
  private tiles: string[][];
  private rng: Rng;

  constructor(cfg: GridConfig) {
    this.cfg = cfg;
    this.rng = new Rng(`grid:${cfg.seed}`);
    this.tiles = cfg.rows.map((r) => r.split(''));
    let start: Cell = { x: 1, y: 1 };
    for (let y = 0; y < cfg.height; y++)
      for (let x = 0; x < cfg.width; x++) {
        if (this.tiles[y][x] === 'S') {
          start = { x, y };
          this.tiles[y][x] = '.';
        }
      }
    const guards: GuardState[] = cfg.guards.map((g) => ({
      id: g.id,
      name: g.name,
      x: g.path[0].x,
      y: g.path[0].y,
      dirX: 0,
      dirY: 1,
      pathIdx: 0,
      path: g.path.map((p) => ({ ...p })),
      range: g.visionRange,
      suspicion: 0,
      alerted: false,
      pause: 1,
    }));
    this.run = {
      turn: 0,
      player: start,
      stamina: cfg.stamina,
      keys: 0,
      treasures: 0,
      items: { ...cfg.startItems },
      cloakTurns: 0,
      smokeClouds: [],
      guards,
      phase: 'playing',
      outcome: null,
      loseReason: null,
      discovered: [],
      log: [],
      maxTurns: 400,
    };
    this.run.discovered = this.computePlayerVision(start);
    this.log(`潜入开始：收集 ${cfg.requireTreasures} 件宝物后从出口撤离。体力 ${cfg.stamina}。`, 'info');
  }

  get tileGrid(): string[][] {
    return this.tiles;
  }

  private log(text: string, kind: GridRun['log'][number]['kind'] = 'info') {
    this.run.log.push({ turn: this.run.turn, text, kind });
  }

  tileAt(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.cfg.width || y >= this.cfg.height) return '#';
    return this.tiles[y][x];
  }

  walkable(x: number, y: number): boolean {
    const t = this.tileAt(x, y);
    return t !== '#';
  }

  /* ---------------- 视野计算 ---------------- */
  /** 守卫视野锥(考虑墙/门/烟雾遮挡)。供引擎与渲染共用。 */
  guardVisionCells(g: GuardState): Cell[] {
    const smoked = (x: number, y: number) => this.run.smokeClouds.some((s) => s.x === x && s.y === y);
    const out: Cell[] = [];
    for (let y = 0; y < this.cfg.height; y++) {
      for (let x = 0; x < this.cfg.width; x++) {
        const dx = x - g.x,
          dy = y - g.y;
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist === 0 || dist > g.range) continue;
        // 90°锥：与朝向的点积
        const len = Math.hypot(dx, dy);
        const dot = (dx * g.dirX + dy * g.dirY) / (len || 1);
        if (dot < 0.7) continue;
        if (!smoked(x, y) && this.hasLineOfSight(g.x, g.y, x, y)) out.push({ x, y });
      }
    }
    return out;
  }

  hasLineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    let cx = x0,
      cy = y0;
    const dx = Math.abs(x1 - x0),
      dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    while (!(cx === x1 && cy === y1)) {
      if (!(cx === x0 && cy === y0)) {
        const t = this.tileAt(cx, cy);
        if (t === '#' || t === 'D') return false;
        if (this.run.smokeClouds.some((s) => s.x === cx && s.y === cy)) return false;
      }
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
    return true;
  }

  /** 玩家视野(半径3，穿墙遮挡) */
  computePlayerVision(p: Cell): boolean[][] {
    const vis: boolean[][] = Array.from({ length: this.cfg.height }, () => new Array(this.cfg.width).fill(false));
    for (let y = Math.max(0, p.y - 3); y <= Math.min(this.cfg.height - 1, p.y + 3); y++) {
      for (let x = Math.max(0, p.x - 3); x <= Math.min(this.cfg.width - 1, p.x + 3); x++) {
        if (Math.abs(x - p.x) + Math.abs(y - p.y) <= 3 && this.hasLineOfSight(p.x, p.y, x, y)) vis[y][x] = true;
      }
    }
    return vis;
  }

  isPlayerSeenBy(g: GuardState): boolean {
    if (this.run.cloakTurns > 0) return false;
    const { x, y } = this.run.player;
    if (this.run.smokeClouds.some((s) => s.x === x && s.y === y)) return false;
    const dx = x - g.x,
      dy = y - g.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist > g.range) return false;
    const len = Math.hypot(dx, dy);
    const dot = (dx * g.dirX + dy * g.dirY) / (len || 1);
    if (dist > 0 && dot < 0.7) return false;
    return this.hasLineOfSight(g.x, g.y, x, y);
  }

  anyGuardSeesPlayer(): GuardState | null {
    for (const g of this.run.guards) if (this.isPlayerSeenBy(g)) return g;
    return null;
  }

  /* ---------------- 玩家行动 ---------------- */
  canMove(dx: number, dy: number): string | null {
    if (this.run.phase !== 'playing') return '游戏已结束';
    if (Math.abs(dx) + Math.abs(dy) !== 1) return '只能正交移动';
    const { x, y } = this.run.player;
    const nx = x + dx,
      ny = y + dy;
    const t = this.tileAt(nx, ny);
    if (t === '#') return '那是墙';
    if (t === 'D' && this.run.keys <= 0) return '门锁着，需要钥匙';
    if (this.run.stamina < this.cfg.moveCost) return '体力耗尽';
    return null;
  }

  move(dx: number, dy: number): boolean {
    const err = this.canMove(dx, dy);
    if (err) {
      this.log(err, 'warn');
      return false;
    }
    const nx = this.run.player.x + dx,
      ny = this.run.player.y + dy;
    const t = this.tileAt(nx, ny);
    // 撞上守卫
    if (this.run.guards.some((g) => g.x === nx && g.y === ny)) {
      this.run.player = { x: nx, y: ny };
      this.lose('你撞进了守卫的怀里，被当场抓获');
      return true;
    }
    if (t === 'D') {
      this.run.keys--;
      this.tiles[ny][nx] = '.';
      this.log('用钥匙打开了门', 'good');
    }
    this.run.player = { x: nx, y: ny };
    this.run.stamina -= this.cfg.moveCost;
    this.pickupAt(nx, ny);
    if (this.run.phase !== 'playing') return true;
    this.afterPlayerAction();
    return true;
  }

  wait(): boolean {
    if (this.run.phase !== 'playing') return false;
    this.log('你屏住呼吸，原地等待……', 'info');
    this.afterPlayerAction();
    return true;
  }

  useSmoke(): boolean {
    if (this.run.phase !== 'playing') return false;
    if (this.run.items.smoke <= 0) {
      this.log('没有烟雾弹了', 'warn');
      return false;
    }
    this.run.items.smoke--;
    this.run.smokeClouds.push({ x: this.run.player.x, y: this.run.player.y, turns: 3 });
    this.log('投掷烟雾弹！这一步和下一步，守卫看不进脚下这格', 'good');
    this.afterPlayerAction();
    return true;
  }

  useCloak(): boolean {
    if (this.run.phase !== 'playing') return false;
    if (this.run.items.cloak <= 0) {
      this.log('没有隐身斗篷了', 'warn');
      return false;
    }
    this.run.items.cloak--;
    this.run.cloakTurns = 3;
    this.log('披上斗篷，这一步和下一步守卫看不见你', 'good');
    this.afterPlayerAction();
    return true;
  }

  private pickupAt(x: number, y: number) {
    const t = this.tileAt(x, y);
    if (t === 'T') {
      this.tiles[y][x] = '.';
      this.run.treasures++;
      this.log(`取得${this.cfgTitle('treasure')}(${this.run.treasures}/${this.cfg.requireTreasures})`, 'good');
    } else if (t === 'K') {
      this.tiles[y][x] = '.';
      this.run.keys++;
      this.log('拾取了一把钥匙', 'good');
    } else if (t === 'I') {
      this.tiles[y][x] = '.';
      if (this.rng.chance(0.6)) {
        this.run.items.smoke++;
        this.log('拾取了烟雾弹', 'good');
      } else {
        this.run.items.cloak++;
        this.log('拾取了隐身斗篷', 'good');
      }
    } else if (t === 'E') {
      if (this.run.treasures >= this.cfg.requireTreasures) {
        this.win();
      } else {
        this.log(`出口就在眼前，但还差 ${this.cfg.requireTreasures - this.run.treasures} 件宝物`, 'warn');
      }
    }
  }
  private cfgTitle(what: 'treasure' | 'exit' | 'guard'): string {
    if (what === 'treasure') return '宝物';
    if (what === 'exit') return '出口';
    return '守卫';
  }

  /* ---------------- 回合推进 ---------------- */
  private afterPlayerAction() {
    this.run.turn++;
    // 烟雾/斗篷衰减
    this.run.smokeClouds = this.run.smokeClouds.filter((s) => (s.turns--, s.turns > 0));
    if (this.run.cloakTurns > 0) this.run.cloakTurns--;
    // 守卫移动
    for (const g of this.run.guards) {
      if (g.pause > 0) {
        g.pause--;
        continue;
      } // 巡逻点驻足一回合，形成潜行窗口
      const next = g.path[(g.pathIdx + 1) % g.path.length];
      if (next.x === g.x && next.y === g.y) {
        g.pathIdx = (g.pathIdx + 1) % g.path.length;
        g.pause = 1;
        continue;
      }
      const ddx = Math.sign(next.x - g.x),
        ddy = Math.sign(next.y - g.y);
      g.dirX = ddx;
      g.dirY = ddy;
      g.x += ddx;
      g.y += ddy;
      if (g.x === next.x && g.y === next.y) {
        g.pathIdx = (g.pathIdx + 1) % g.path.length;
        g.pause = 1;
      }
      // 守卫踩到玩家
      if (g.x === this.run.player.x && g.y === this.run.player.y && this.run.cloakTurns <= 0) {
        this.lose(`${g.name} 径直走到了你面前——被抓获`);
        return;
      }
    }
    // 疑心结算
    for (const g of this.run.guards) {
      if (this.run.phase !== 'playing') break;
      const seen = this.isPlayerSeenBy(g);
      if (seen) {
        if (this.cfg.variant === 'ghost') {
          this.lose(`${g.name} 看见你了——无痕行动失败`);
          return;
        }
        const dist = Math.abs(this.run.player.x - g.x) + Math.abs(this.run.player.y - g.y);
        g.suspicion += dist <= 2 ? 48 : 32;
        g.alerted = true;
        if (g.suspicion >= 100) {
          this.lose(`${g.name} 锁定了你的位置，被抓了`);
          return;
        }
      } else {
        g.suspicion = Math.max(0, g.suspicion - 25);
        if (g.suspicion === 0) g.alerted = false;
      }
    }
    // 玩家视野合并
    const vis = this.computePlayerVision(this.run.player);
    for (let y = 0; y < this.cfg.height; y++)
      for (let x = 0; x < this.cfg.width; x++)
        this.run.discovered[y][x] = vis[y][x] || (this.cfg.variant !== 'dark' && this.run.discovered[y][x]);
    // 回合上限(防呆滞死局)
    if (this.run.turn >= this.run.maxTurns) {
      this.lose('行动过于迟缓，行动组撤销了任务');
      return;
    }
    if (this.run.stamina <= 0) {
      this.lose('体力耗尽，倒在了黑暗里');
    }
  }

  private win() {
    this.run.phase = 'won';
    this.run.outcome = 'win';
    this.log(`得手！带着 ${this.run.treasures} 件宝物撤离成功`, 'good');
  }
  private lose(reason: string) {
    this.run.phase = 'lost';
    this.run.outcome = 'lose';
    this.run.loseReason = reason;
    this.log(`任务失败：${reason}`, 'bad');
  }

  /** 疑心度最高的守卫(UI 提示) */
  maxSuspicion(): number {
    return this.run.guards.reduce((m, g) => Math.max(m, g.suspicion), 0);
  }

  snapshot(): GridRun {
    return JSON.parse(JSON.stringify(this.run));
  }
}
