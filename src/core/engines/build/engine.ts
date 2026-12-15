/**
 * 内核B：回合制经营策略引擎(纯状态机)。
 * 回合流程：规划(建造/交易) → 结束回合 → 事件 → 生产结算 → 胜负检查。
 */
import type { BuildConfig, EventSpec, ResKey } from '../../schema';
import { Rng, clamp } from '../../rng';

export interface PlacedBuilding {
  uid: number;
  specId: string;
  workersFilled: number;
}
export interface PendingEvent {
  spec: EventSpec;
}
export interface ResState {
  gold: number;
  food: number;
  materials: number;
  pop: number;
  prosperity: number;
}

export type BuildPhase = 'plan' | 'event' | 'ended';
export interface BuildRun {
  turn: number;
  phase: BuildPhase;
  res: ResState;
  buildings: PlacedBuilding[];
  market: { foodPrice: number; materialPrice: number };
  debtTurns: number;
  pendingEvent: PendingEvent | null;
  log: { turn: number; text: string; kind: 'info' | 'good' | 'bad' | 'warn' }[];
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
  lastEventResult: string | null;
}
export type BuildAction =
  | { t: 'build'; specId: string }
  | { t: 'trade'; resource: 'food' | 'materials'; amount: number; dir: 'buy' | 'sell' }
  | { t: 'endTurn' }
  | { t: 'eventChoice'; optionIndex: number };

const RES_KEYS: ResKey[] = ['gold', 'food', 'materials', 'prosperity', 'pop'];

export class BuildEngine {
  cfg: BuildConfig;
  run: BuildRun;
  private rng: Rng;
  private nextUid = 1;
  private eventHistory: string[] = [];

  constructor(cfg: BuildConfig) {
    this.cfg = cfg;
    this.rng = new Rng(`build:${cfg.seed}`);
    this.run = {
      turn: 1,
      phase: 'plan',
      res: { ...cfg.start },
      buildings: [],
      market: { ...cfg.market },
      debtTurns: 0,
      pendingEvent: null,
      log: [],
      outcome: null,
      loseReason: null,
      lastEventResult: null,
    };
    this.log(`「${cfg.title}」开工！目标：${this.goalText()}`, 'info');
  }

  goalText(): string {
    const g = this.cfg.goal;
    if (g.metric === 'prosperity') return `${this.cfg.turns} 回合内繁荣度达到 ${g.target}`;
    if (g.metric === 'gold') return `${this.cfg.turns} 回合内金币达到 ${g.target}`;
    return `安稳度过 ${this.cfg.turns} 回合`;
  }

  private log(text: string, kind: BuildRun['log'][number]['kind'] = 'info') {
    this.run.log.push({ turn: this.run.turn, text, kind });
  }

  spec(id: string) {
    return this.cfg.buildings.find((b) => b.id === id);
  }

  placedCount(id: string): number {
    return this.run.buildings.filter((b) => b.specId === id).length;
  }

  /** 当前有多少空闲人口(未被建筑占用) */
  freePop(): number {
    const used = this.run.buildings.reduce((s, b) => s + b.workersFilled, 0);
    return Math.max(0, Math.round(this.run.res.pop) - used);
  }

  /* ---------------- 规划阶段行动 ---------------- */
  canBuild(specId: string): string | null {
    if (this.run.phase !== 'plan') return '当前不能建造';
    const spec = this.spec(specId);
    if (!spec) return '未知建筑';
    if (this.placedCount(specId) >= spec.maxCount) return '达到建造上限';
    for (const [k, v] of Object.entries(spec.cost)) {
      if ((this.run.res as any)[k] < (v as number)) return `${resName(k)}不足`;
    }
    return null;
  }

  build(specId: string): boolean {
    const err = this.canBuild(specId);
    if (err) {
      this.log(err, 'warn');
      return false;
    }
    const spec = this.spec(specId)!;
    for (const [k, v] of Object.entries(spec.cost)) (this.run.res as any)[k] -= v as number;
    const filled = Math.min(spec.workers, this.freePop());
    this.run.buildings.push({ uid: this.nextUid++, specId, workersFilled: filled });
    this.log(`建造了「${spec.name}」`, 'good');
    return true;
  }

  buyPrice(): number {
    const spread = this.spreadFactor();
    return Math.min(99, Math.ceil(this.run.market.foodPrice * (1 + 0.2 * spread)));
  }
  sellPrice(): number {
    const spread = this.spreadFactor();
    return Math.max(1, Math.floor(this.run.market.foodPrice * (1 - 0.2 * spread)));
  }
  matBuyPrice(): number {
    const spread = this.spreadFactor();
    return Math.min(99, Math.ceil(this.run.market.materialPrice * (1 + 0.2 * spread)));
  }
  matSellPrice(): number {
    const spread = this.spreadFactor();
    return Math.max(1, Math.floor(this.run.market.materialPrice * (1 - 0.2 * spread)));
  }
  private spreadFactor(): number {
    return this.run.buildings.some((b) => b.specId === 'caravan') && bOperational(this, 'caravan') ? 0 : 1;
  }

  trade(resource: 'food' | 'materials', amount: number, dir: 'buy' | 'sell'): boolean {
    if (this.run.phase !== 'plan') {
      this.log('当前不能交易', 'warn');
      return false;
    }
    const n = Math.floor(Math.abs(amount));
    if (n <= 0 || n > 50) return false;
    if (resource === 'food') {
      const price = dir === 'buy' ? this.buyPrice() : this.sellPrice();
      const gold = n * price;
      if (dir === 'buy') {
        if (this.run.res.gold < gold) {
          this.log('金币不足', 'warn');
          return false;
        }
        this.run.res.gold -= gold;
        this.run.res.food = clamp(this.run.res.food + n, 0, this.cfg.storage.food + 30);
        this.log(`以 ${price}/单位 买入 ${n} 食物(共 ${gold} 金)`, 'info');
      } else {
        if (this.run.res.food < n) {
          this.log('食物不足', 'warn');
          return false;
        }
        this.run.res.food -= n;
        this.run.res.gold += gold;
        this.log(`以 ${price}/单位 卖出 ${n} 食物(得 ${gold} 金)`, 'info');
      }
    } else {
      const price = dir === 'buy' ? this.matBuyPrice() : this.matSellPrice();
      const gold = n * price;
      if (dir === 'buy') {
        if (this.run.res.gold < gold) {
          this.log('金币不足', 'warn');
          return false;
        }
        this.run.res.gold -= gold;
        this.run.res.materials = clamp(this.run.res.materials + n, 0, this.cfg.storage.materials + 30);
        this.log(`以 ${price}/单位 买入 ${n} 材料(共 ${gold} 金)`, 'info');
      } else {
        if (this.run.res.materials < n) {
          this.log('材料不足', 'warn');
          return false;
        }
        this.run.res.materials -= n;
        this.run.res.gold += gold;
        this.log(`以 ${price}/单位 卖出 ${n} 材料(得 ${gold} 金)`, 'info');
      }
    }
    return true;
  }

  /* ---------------- 回合推进 ---------------- */
  endTurn(): boolean {
    if (this.run.phase !== 'plan') return false;
    this.run.lastEventResult = null;
    this.runEventPhase();
    if (this.run.outcome) return true;
    if ((this.run.phase as BuildPhase) === 'event') return true; // 抉择事件：暂停回合，等待玩家选择(由 eventChoice 继续)
    this.runProductionPhase();
    if (this.run.outcome) return true;
    // 回合数与市场
    this.run.turn++;
    this.updateMarket();
    if (this.checkWin()) return true;
    if (this.run.turn > this.cfg.turns) {
      if (this.cfg.goal.metric === 'survive') this.endGame(true, `安稳度过了 ${this.cfg.turns} 个回合`);
      else this.endGame(false, `${this.cfg.turns} 回合期满，未能达成目标`);
      return true;
    }
    this.run.phase = 'plan';
    return true;
  }

  private runEventPhase() {
    const cfg = this.cfg;
    // 高压危机：固定周期强制负面事件
    const isCrisis = cfg.crisisEvery > 0 && this.run.turn % cfg.crisisEvery === 0 && this.run.turn > 1;
    const pool = cfg.events.filter((e) => !(e.once && this.eventHistory.includes(e.id)));
    const harmful = pool.filter((e) => {
      const sum = eventExpectedDelta(e);
      return sum < 0;
    });
    const pickPool = isCrisis && harmful.length ? harmful : pool;
    if (!pickPool.length) return;
    const total = pickPool.reduce((s, e) => s + e.weight, 0);
    let roll = this.rng.next() * total;
    let picked = pickPool[0];
    for (const e of pickPool) {
      roll -= e.weight;
      if (roll <= 0) {
        picked = e;
        break;
      }
    }
    this.log(`事件【${picked.name}】：${picked.text}`, isCrisis ? 'bad' : 'warn');
    if (picked.mode === 'choice' && picked.options?.length) {
      this.run.pendingEvent = { spec: picked };
      this.run.phase = 'event';
    } else {
      this.applyDelta(picked.delta, `事件「${picked.name}」`);
      if (picked.once) this.eventHistory.push(picked.id);
      this.run.lastEventResult = picked.text;
    }
  }

  /** 事件抉择阶段的选择。买不起时自动尝试另一选项；都买不起则作罢(保证不会卡死)。 */
  eventChoice(optionIndex: number): boolean {
    const pe = this.run.pendingEvent;
    if (!pe || this.run.phase !== 'event') return false;
    const options = pe.spec.options ?? [];
    let opt = options[optionIndex];
    if (!opt) return false;
    const canAfford = (o: typeof opt) =>
      !o.cost || Object.entries(o.cost).every(([k, v]) => (this.run.res as any)[k] >= (v as number));
    if (!canAfford(opt)) {
      const other = options.find((_, i) => i !== optionIndex);
      if (other && canAfford(other)) {
        this.log(`「${opt.label}」负担不起，改为「${other.label}」`, 'warn');
        opt = other;
      } else {
        this.log(`事件【${pe.spec.name}】：资源不足，只能作罢`, 'warn');
        this.run.lastEventResult = '作罢';
        if (pe.spec.once) this.eventHistory.push(pe.spec.id);
        this.run.pendingEvent = null;
        this.continueTurnAfterEvent();
        return true;
      }
    }
    if (opt.cost) {
      for (const [k, v] of Object.entries(opt.cost)) (this.run.res as any)[k] -= v as number;
    }
    if (opt.delta) this.applyDelta(opt.delta, `「${opt.label}」`);
    let outcomeText = opt.text;
    if (opt.riskChance !== undefined && this.rng.chance(opt.riskChance)) {
      if (opt.riskDelta) this.applyDelta(opt.riskDelta, `「${opt.label}」风险`);
      outcomeText += ` ${opt.riskText ?? '风险成真'}`;
    }
    this.run.lastEventResult = outcomeText;
    this.log(outcomeText, 'info');
    if (pe.spec.once) this.eventHistory.push(pe.spec.id);
    this.run.pendingEvent = null;
    this.continueTurnAfterEvent();
    return true;
  }

  private continueTurnAfterEvent() {
    this.runProductionPhase();
    if (this.run.outcome) return;
    this.run.turn++;
    this.updateMarket();
    if (this.checkWin()) return;
    if (this.run.turn > this.cfg.turns) {
      if (this.cfg.goal.metric === 'survive') this.endGame(true, `安稳度过了 ${this.cfg.turns} 个回合`);
      else this.endGame(false, `${this.cfg.turns} 回合期满，未能达成目标`);
      return;
    }
    this.run.phase = 'plan';
  }

  private runProductionPhase() {
    const res = this.run.res;
    // 人口维护：所有建筑按建造顺序填充工人
    let available = Math.round(res.pop);
    for (const b of this.run.buildings) {
      b.workersFilled = Math.min(this.spec(b.specId)!.workers, available);
      available -= b.workersFilled;
    }
    // 产出
    for (const b of this.run.buildings) {
      const spec = this.spec(b.specId)!;
      if (b.workersFilled < spec.workers) continue;
      for (const [k, v] of Object.entries(spec.output)) {
        if (k === 'food') res.food = clamp(res.food + (v as number), 0, this.foodCap());
        else if (k === 'materials') res.materials = clamp(res.materials + (v as number), 0, this.matCap());
        else (res as any)[k] = clamp((res as any)[k] + (v as number), 0, 999);
      }
    }
    // 维护与消耗
    let foodUse = Math.round(res.pop);
    let goldUse = 0;
    for (const b of this.run.buildings) {
      const spec = this.spec(b.specId)!;
      foodUse += spec.upkeep?.food ?? 0;
      goldUse += spec.upkeep?.gold ?? 0;
    }
    res.food -= foodUse;
    res.gold -= goldUse;
    // 粮食短缺
    if (res.food < 0) {
      const starve = Math.min(Math.round(res.pop), 1);
      res.pop -= starve;
      res.food = 0;
      this.log(`饥荒！人口 -${starve}`, 'bad');
    }
    if (res.gold < 0) {
      this.run.debtTurns++;
      this.log(`财政赤字！(连续第 ${this.run.debtTurns} 回合)`, 'bad');
      res.gold = 0;
    } else {
      this.run.debtTurns = 0;
    }
    res.pop = Math.max(0, res.pop);
    res.prosperity = Math.max(0, res.prosperity);
    if (res.pop <= 0) {
      this.endGame(false, '人口流失殆尽，定居点废弃了');
      return;
    }
    if (this.run.debtTurns >= 3) {
      this.endGame(false, '连续三回合资不抵债，被债主接管');
      return;
    }
    this.checkWin();
  }

  private checkWin(): boolean {
    const g = this.cfg.goal;
    if (g.metric === 'prosperity' && this.run.res.prosperity >= g.target) {
      this.endGame(true, `繁荣度达到 ${this.run.res.prosperity}，超越目标 ${g.target}！`);
      return true;
    }
    if (g.metric === 'gold' && this.run.res.gold >= g.target) {
      this.endGame(true, `金库达到 ${this.run.res.gold} 金币，目标达成！`);
      return true;
    }
    return false;
  }

  private endGame(win: boolean, reason: string) {
    this.run.outcome = win ? 'win' : 'lose';
    this.run.loseReason = win ? null : reason;
    this.run.phase = 'ended';
    if (win) this.log(`🏆 胜利：${reason}`, 'good');
    else this.log(`💀 失败：${reason}`, 'bad');
  }

  private updateMarket() {
    const vol = this.cfg.market.volatility;
    this.run.market.foodPrice = clamp(
      Math.round(
        this.run.market.foodPrice * (1 + (this.rng.next() * 2 - 1) * vol) +
          (this.rng.chance(0.5) ? 1 : -1) * (this.rng.next() < vol ? 1 : 0)
      ),
      1,
      12
    );
    this.run.market.materialPrice = clamp(
      Math.round(
        this.run.market.materialPrice * (1 + (this.rng.next() * 2 - 1) * vol) +
          (this.rng.chance(0.5) ? 1 : -1) * (this.rng.next() < vol ? 1 : 0)
      ),
      1,
      12
    );
  }

  foodCap(): number {
    return this.cfg.storage.food + this.placedCount('granary') * 30;
  }
  matCap(): number {
    return this.cfg.storage.materials + this.placedCount('granary') * 20;
  }

  private applyDelta(delta: Partial<Record<ResKey, number>> | undefined, source: string) {
    if (!delta) return;
    const res = this.run.res;
    for (const k of RES_KEYS) {
      const v = delta[k];
      if (v === undefined) continue;
      if (k === 'food') res.food = clamp(res.food + v, 0, this.foodCap() + 30);
      else if (k === 'materials') res.materials = clamp(res.materials + v, 0, this.matCap() + 30);
      else res[k] = clamp(res[k] + v, 0, k === 'pop' ? 20 : 999);
    }
    const parts = RES_KEYS.filter((k) => delta[k] !== undefined).map(
      (k) => `${resName(k)}${delta[k]! > 0 ? '+' : ''}${delta[k]!}`
    );
    this.log(`${source}:${parts.join(' ')}`, Object.values(delta).some((v) => (v ?? 0) < 0) ? 'bad' : 'good');
  }
}

function bOperational(engine: BuildEngine, id: string): boolean {
  const b = engine.run.buildings.find((x) => x.specId === id);
  if (!b) return false;
  const spec = engine.spec(id)!;
  return b.workersFilled >= spec.workers;
}

function eventExpectedDelta(e: EventSpec): number {
  let sum = 0;
  const add = (d?: Partial<Record<ResKey, number>>) => {
    if (!d) return;
    for (const k of RES_KEYS) sum += (d[k] ?? 0) * (k === 'prosperity' ? 2 : k === 'pop' ? 2 : 1);
  };
  add(e.delta);
  for (const o of e.options ?? []) {
    add(o.delta);
    if (o.riskDelta && o.riskChance !== undefined) {
      for (const k of RES_KEYS)
        sum += (o.riskDelta[k] ?? 0) * o.riskChance * (k === 'prosperity' ? 2 : k === 'pop' ? 2 : 1);
    }
  }
  return sum;
}

export function resName(k: string): string {
  return (
    ({ gold: '金币', food: '食物', materials: '材料', prosperity: '繁荣度', pop: '人口' } as Record<string, string>)[
      k
    ] ?? k
  );
}
