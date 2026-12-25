/**
 * 内核B：九宫格小镇（经营/建造）。
 * 每天从 3 个建筑里挑 1 个放进 3×3 的地块，相邻组合加分；第 3/6/9 天是集市日，指定类别翻倍。
 * 纯状态机：同一配置（种子）给出同样的候选与集市日。
 */
import type { BuildConfig } from '../../schema';
import { Rng } from '../../rng';

export type TownCat = 'food' | 'shop' | 'home' | 'fun';

export const CAT_LABEL: Record<TownCat, string> = { food: '食', shop: '商', home: '住', fun: '乐' };

const CAT_BY_ID: Record<string, TownCat> = {
  farm: 'food',
  granary: 'food',
  market: 'shop',
  caravan: 'shop',
  lumber: 'shop',
  mine: 'shop',
  house: 'home',
  watchtower: 'home',
  shrine: 'fun',
  academy: 'fun',
};

/** 两类相邻时的加分；未列出的组合不加分。 */
const PAIRS: Record<string, { pts: number; name: string }> = {
  'food+food': { pts: 2, name: '连片' },
  'shop+shop': { pts: 2, name: '商圈' },
  'home+home': { pts: 2, name: '街坊' },
  'fun+fun': { pts: 2, name: '热闹' },
  'home+shop': { pts: 3, name: '客流' },
  'fun+home': { pts: 3, name: '消遣' },
  'food+home': { pts: 2, name: '饭点' },
  'food+shop': { pts: 2, name: '鲜货' },
};

export const PAIR_HINT = '住挨商 +3 · 住挨乐 +3 · 同类 +2 · 食挨住/商 +2';

export const TOWN_SIZE = 3;
export const TOWN_DAYS = TOWN_SIZE * TOWN_SIZE;
const LINE_BONUS = 6;

export interface TownRun {
  /** 从 1 开始；放满后为 TOWN_DAYS + 1 */
  day: number;
  board: (string | null)[];
  score: number;
  offers: string[];
  log: { text: string; kind: 'info' | 'good' | 'bad' }[];
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
}

export interface TownGain {
  gain: number;
  parts: string[];
}

export function catOf(specId: string): TownCat {
  return CAT_BY_ID[specId] ?? 'shop';
}

export class BuildEngine {
  cfg: BuildConfig;
  run: TownRun;
  private offersByDay: string[][];
  private booms: Partial<Record<number, TownCat>>;

  constructor(cfg: BuildConfig) {
    this.cfg = cfg;
    const rng = new Rng(`town:${cfg.seed}`);
    const ids = cfg.buildings.map((b) => b.id);
    this.offersByDay = Array.from({ length: TOWN_DAYS }, () => {
      const picked: string[] = [];
      // 每天的 3 个候选尽量不同类，保证有得选
      for (const id of rng.shuffle([...ids])) {
        if (picked.every((p) => catOf(p) !== catOf(id))) picked.push(id);
        if (picked.length === 3) break;
      }
      return picked.length ? picked : ids.slice(0, 3);
    });
    const cats: TownCat[] = ['food', 'shop', 'home', 'fun'];
    this.booms = {};
    for (const day of [3, 6, 9]) this.booms[day] = cats[rng.int(0, cats.length - 1)];
    this.run = {
      day: 1,
      board: Array.from({ length: TOWN_DAYS }, () => null),
      score: 0,
      offers: this.offersByDay[0],
      log: [{ text: `「${cfg.title}」开张：${TOWN_DAYS} 天后人气达到 ${cfg.goal.target} 就算成功`, kind: 'info' }],
      outcome: null,
      loseReason: null,
    };
  }

  spec(id: string) {
    return this.cfg.buildings.find((b) => b.id === id);
  }

  /** 某天的集市类别；没有集市返回 null。 */
  boom(day: number): TownCat | null {
    return this.booms[day] ?? null;
  }

  preview(offerIndex: number, cell: number): TownGain | null {
    const id = this.run.offers[offerIndex];
    const rebuild = this.cfg.variant === 'rebuild';
    if (this.run.outcome || id === undefined || cell < 0 || cell >= TOWN_DAYS) return null;
    if (!rebuild && this.run.board[cell] !== null) return null;
    const cat = catOf(id);
    const x = cell % TOWN_SIZE;
    const y = Math.floor(cell / TOWN_SIZE);
    let gain = 1;
    const parts: string[] = [];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      ...(this.cfg.variant === 'plaza'
        ? [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ]
        : []),
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= TOWN_SIZE || ny >= TOWN_SIZE) continue;
      const other = this.run.board[ny * TOWN_SIZE + nx];
      if (!other) continue;
      const pair = PAIRS[[cat, catOf(other)].sort().join('+')];
      if (pair) {
        gain += pair.pts;
        parts.push(`${pair.name}+${pair.pts}`);
      }
    }
    const same = (i: number) => i === cell || (this.run.board[i] !== null && catOf(this.run.board[i]!) === cat);
    const row = [0, 1, 2].map((i) => y * TOWN_SIZE + i);
    const col = [0, 1, 2].map((i) => i * TOWN_SIZE + x);
    for (const line of [row, col]) {
      if (line.every(same)) {
        gain += LINE_BONUS;
        parts.push(`整条街+${LINE_BONUS}`);
      }
    }
    if (this.boom(this.run.day) === cat) {
      gain *= 2;
      parts.push('集市翻倍');
    }
    return { gain, parts };
  }

  place(offerIndex: number, cell: number): boolean {
    const p = this.preview(offerIndex, cell);
    if (!p) return false;
    const id = this.run.offers[offerIndex];
    this.run.board[cell] = id;
    this.run.score += p.gain;
    this.run.log.push({
      text: `第 ${this.run.day} 天：${this.spec(id)?.name ?? id} +${p.gain}${p.parts.length ? `（${p.parts.join('、')}）` : ''}`,
      kind: p.parts.length ? 'good' : 'info',
    });
    this.run.day += 1;
    if (this.run.day > TOWN_DAYS) {
      const win = this.run.score >= this.cfg.goal.target;
      this.run.outcome = win ? 'win' : 'lose';
      this.run.loseReason = win ? null : `人气 ${this.run.score}，差 ${this.cfg.goal.target - this.run.score}`;
      this.run.offers = [];
    } else {
      this.run.offers = this.offersByDay[this.run.day - 1];
    }
    return true;
  }
}
