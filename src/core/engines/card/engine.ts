/**
 * 内核A：卡牌构筑与生存引擎(纯状态机，无 DOM 依赖，可被测试脚本与 React UI 共用)。
 * 所有随机性来自 cfg.seed 派生的 Rng；同样的配置与操作序列 ⇒ 完全一致的结果。
 */
import type { CardConfig, CardEffect, EnemyAction, PerkId } from '../../schema';
import { Rng } from '../../rng';
import { effValue } from './helpers';
export { enemyIntent, vulnerableByTurn } from './helpers';
import { enemyHit } from './helpers';

export interface CardInstance {
  uid: number;
  id: string;
  upgraded: boolean;
}
export interface CombatEnemy {
  uid: number;
  id: string;
  name: string;
  art: string;
  hp: number;
  maxHp: number;
  pattern: string[];
  actionIdx: number;
  block: number;
  strength: number;
  weak: number;
  vulnerable: number;
  poison: number;
}
export interface PlayerCombat {
  hp: number;
  maxHp: number;
  block: number;
  energyMax: number;
  energy: number;
  strength: number;
  dexterity: number;
  weak: number;
  vulnerable: number;
}
export interface Combat {
  turn: number;
  player: PlayerCombat;
  enemies: CombatEnemy[];
  hand: CardInstance[];
  draw: CardInstance[];
  discard: CardInstance[];
  exhaustPile: CardInstance[];
  perks: PerkId[];
  berserkApplied: boolean;
  /** 本回合已打出的牌数（连击规则用） */
  chain: number;
}
export type CardPhase = 'battle' | 'reward' | 'sacrifice' | 'campfire' | 'victory' | 'defeat';
export interface LogLine {
  text: string;
  kind: 'info' | 'good' | 'bad' | 'warn';
}
export interface CardRun {
  floor: number; // 0-based
  phase: CardPhase;
  combat: Combat | null;
  rewardChoices: string[];
  pendingRewardId: string | null;
  deck: CardInstance[];
  log: LogLine[];
  outcome: null | 'win' | 'lose';
  cardsPlayed: number;
  enemyKills: number;
}
export type CardAction =
  | { t: 'playCard'; uid: number; targetUid?: number }
  | { t: 'endTurn' }
  | { t: 'chooseReward'; cardId: string | null }
  | { t: 'sacrifice'; uid: number }
  | { t: 'campfire'; choice: 'rest' | 'train'; uid?: number };

export class CardEngine {
  cfg: CardConfig;
  run: CardRun;
  private rng: Rng;
  private nextUid = 1;
  private defs: Map<
    string,
    {
      name: string;
      type: string;
      cost: number;
      target: string;
      text: string;
      effects: CardEffect[];
      art?: string;
      exhaust?: boolean;
    }
  >;

  constructor(cfg: CardConfig) {
    this.cfg = cfg;
    this.rng = new Rng(`card:${cfg.seed}`);
    this.defs = new Map(cfg.cards.map((c) => [c.id, c]));
    this.run = {
      floor: 0,
      phase: 'battle',
      combat: null,
      rewardChoices: [],
      pendingRewardId: null,
      deck: [],
      log: [],
      outcome: null,
      cardsPlayed: 0,
      enemyKills: 0,
    };
    // 展开初始卡组
    for (const ref of cfg.startDeck) {
      for (let i = 0; i < ref.count; i++) this.run.deck.push({ uid: this.nextUid++, id: ref.id, upgraded: false });
    }
    this.startCombat(0);
    this.log(`进入第 1 层：${cfg.encounters[0].tier === 'boss' ? '首领战' : '战斗'}`, 'info');
  }

  get cardCount(): number {
    return this.run.deck.length;
  }

  cardDef(id: string) {
    return this.defs.get(id);
  }

  private log(text: string, kind: LogLine['kind'] = 'info') {
    this.run.log.push({ text, kind });
    if (this.run.log.length > 200) this.run.log.splice(0, this.run.log.length - 200);
  }

  /* ---------------- 战斗构建 ---------------- */
  private startCombat(floor: number) {
    const enc = this.cfg.encounters[floor];
    const maxHp = this.cfg.player.maxHp;
    const enemies: CombatEnemy[] = enc.enemies.map((e) => ({
      uid: this.nextUid++,
      id: e.id,
      name: e.name,
      art: e.art ?? 'devl',
      hp: e.hp,
      maxHp: e.hp,
      pattern: e.pattern.map((a) => a.kind),
      actionIdx: 0,
      block: 0,
      strength: 0,
      weak: 0,
      vulnerable: 0,
      poison: 0,
    }));
    const combat: Combat = {
      turn: 0,
      player: {
        hp: this.currentHp,
        maxHp,
        block: 0,
        energyMax: this.cfg.player.energy,
        energy: 0,
        strength: 0,
        dexterity: 0,
        weak: 0,
        vulnerable: 0,
      },
      enemies,
      hand: [],
      draw: [],
      discard: [],
      exhaustPile: [],
      perks: [...this.cfg.perks],
      berserkApplied: false,
      chain: 0,
    };
    // 洗牌：上局的抽牌堆顺序继续使用，保持整局确定性
    combat.draw = this.rng.shuffle(this.run.deck);
    this.run.combat = combat;
    this.run.floor = floor;
    this.run.phase = 'battle';
    this.playerTurnStart();
  }

  private get currentHp(): number {
    return this.run.combat?.player.hp ?? this.cfg.player.maxHp;
  }

  private playerTurnStart() {
    const cb = this.run.combat!;
    cb.turn++;
    const p = cb.player;
    p.block = 0;
    if (cb.perks.includes('fortify')) p.block += 3;
    if (cb.perks.includes('regen')) p.hp = Math.min(p.maxHp, p.hp + 1);
    if (cb.perks.includes('berserk') && !cb.berserkApplied && p.hp <= p.maxHp / 2) {
      p.strength += 2;
      cb.berserkApplied = true;
      this.log('【狂战】血脉贲张，力量+2', 'good');
    }
    p.energy = p.energyMax + (this.cfg.variant === 'bank' ? Math.min(3, p.energy) : 0);
    cb.chain = 0;
    this.drawCards(this.cfg.player.draw + (cb.perks.includes('insight') ? 1 : 0));
  }

  private drawCards(n: number) {
    const cb = this.run.combat!;
    for (let i = 0; i < n; i++) {
      if (cb.hand.length >= 10) return;
      if (cb.draw.length === 0) {
        if (cb.discard.length === 0) return;
        cb.draw = this.rng.shuffle(cb.discard);
        cb.discard = [];
      }
      const c = cb.draw.pop()!;
      cb.hand.push(c);
    }
  }

  /* ---------------- 玩家行动 ---------------- */
  canPlay(uid: number, targetUid?: number): string | null {
    const cb = this.run.combat;
    if (!cb || this.run.phase !== 'battle') return '当前不能出牌';
    const inst = cb.hand.find((c) => c.uid === uid);
    if (!inst) return '手牌中找不到这张牌';
    const def = this.defs.get(inst.id)!;
    if (def.cost > cb.player.energy) return '能量不足';
    const needsTarget =
      def.target === 'enemy' && def.effects.some((e) => ['damage', 'poison', 'weak', 'vulnerable'].includes(e.kind));
    if (needsTarget && !(targetUid && cb.enemies.some((e) => e.uid === targetUid && e.hp > 0)))
      return '需要选择一个目标';
    return null;
  }

  playCard(uid: number, targetUid?: number): boolean {
    const err = this.canPlay(uid, targetUid);
    if (err) {
      this.log(err, 'warn');
      return false;
    }
    const cb = this.run.combat!;
    const idx = cb.hand.findIndex((c) => c.uid === uid);
    const inst = cb.hand[idx];
    const def = this.defs.get(inst.id)!;
    cb.player.energy -= def.cost;
    this.applyEffects(def.effects, inst.upgraded, targetUid);
    cb.hand.splice(idx, 1);
    cb.chain++;
    if (def.type === 'power' || def.exhaust) cb.exhaustPile.push(inst);
    else cb.discard.push(inst);
    this.run.cardsPlayed++;
    if (this.run.combat && this.run.combat.enemies.every((e) => e.hp <= 0)) this.winCombat();
    return true;
  }

  private applyEffects(effects: CardEffect[], up: boolean, targetUid?: number) {
    const cb = this.run.combat!;
    const p = cb.player;
    for (const eff of effects) {
      const v = effValue(eff, up);
      switch (eff.kind) {
        case 'damage':
        case 'damageAll': {
          const targets =
            eff.kind === 'damageAll'
              ? cb.enemies.filter((e) => e.hp > 0)
              : cb.enemies.filter((e) => e.uid === targetUid);
          for (const t of targets) this.damageEnemy(t, v);
          break;
        }
        case 'block':
          p.block += v + p.dexterity;
          break;
        case 'heal':
          p.hp = Math.min(p.maxHp, p.hp + v);
          break;
        case 'draw':
          this.drawCards(v);
          break;
        case 'energy':
          p.energy = Math.max(0, p.energy + v);
          break;
        case 'strength':
          p.strength += v;
          break;
        case 'dexterity':
          p.dexterity += v;
          break;
        case 'poison':
        case 'poisonAll': {
          const ts =
            eff.kind === 'poisonAll'
              ? cb.enemies.filter((e) => e.hp > 0)
              : cb.enemies.filter((e) => e.uid === targetUid);
          for (const t of ts) t.poison += v;
          break;
        }
        case 'weak':
        case 'weakAll': {
          const ts =
            eff.kind === 'weakAll' ? cb.enemies.filter((e) => e.hp > 0) : cb.enemies.filter((e) => e.uid === targetUid);
          for (const t of ts) t.weak += v;
          break;
        }
        case 'vulnerable':
        case 'vulnerableAll': {
          const ts =
            eff.kind === 'vulnerableAll'
              ? cb.enemies.filter((e) => e.hp > 0)
              : cb.enemies.filter((e) => e.uid === targetUid);
          for (const t of ts) t.vulnerable += v;
          break;
        }
      }
    }
  }

  private damageEnemy(e: CombatEnemy, base: number) {
    const p = this.run.combat!.player;
    let dmg = base + p.strength;
    if (this.cfg.variant === 'combo') dmg += this.run.combat!.chain;
    if (p.weak > 0) dmg = Math.floor(dmg * 0.75);
    if (e.vulnerable > 0) dmg = Math.floor(dmg * 1.5);
    const absorbed = Math.min(e.block, dmg);
    e.block -= absorbed;
    const hpLoss = dmg - absorbed;
    e.hp -= hpLoss;
    if (e.hp <= 0) {
      this.run.enemyKills++;
      this.log(`${e.name} 被击倒了！`, 'good');
      if (this.run.combat?.perks.includes('lifesteal')) {
        p.hp = Math.min(p.maxHp, p.hp + 3);
        this.log('【饮血】回复 3 点生命', 'good');
      }
    }
  }

  endTurn(): boolean {
    if (this.run.phase !== 'battle' || !this.run.combat) return false;
    const cb = this.run.combat;
    cb.discard.push(...cb.hand.splice(0));
    const p = cb.player;
    if (p.weak > 0) p.weak--;
    if (p.vulnerable > 0) p.vulnerable--;
    // 敌方回合
    const enc = this.cfg.encounters[this.run.floor];
    for (const e of cb.enemies) {
      if (e.hp <= 0) continue;
      e.block = 0;
      const pattern = enc.enemies.find((x) => x.id === e.id)!.pattern;
      this.enemyAct(e, pattern[e.actionIdx % pattern.length]);
      e.actionIdx++;
      if (p.hp <= 0) break;
    }
    if (p.hp <= 0) {
      this.lose('你被击倒了……');
      return true;
    }
    // 敌方状态结算
    for (const e of cb.enemies) {
      if (e.hp <= 0) continue;
      if (e.poison > 0) {
        e.hp -= e.poison;
        e.poison--;
        if (e.hp <= 0) {
          this.run.enemyKills++;
          this.log(`${e.name} 中毒身亡！`, 'good');
        }
      }
      if (e.weak > 0) e.weak--;
      if (e.vulnerable > 0) e.vulnerable--;
    }
    if (cb.enemies.every((e) => e.hp <= 0)) {
      this.winCombat();
      return true;
    }
    this.playerTurnStart();
    return true;
  }

  private enemyAct(e: CombatEnemy, act: EnemyAction) {
    const cb = this.run.combat!;
    const p = cb.player;
    switch (act.kind) {
      case 'attack':
      case 'heavy': {
        const dmg = enemyHit(act.value, e.strength, e.weak, p.vulnerable);
        const absorbed = Math.min(p.block, dmg);
        p.block -= absorbed;
        p.hp -= dmg - absorbed;
        this.log(
          `${e.name} ${act.kind === 'heavy' ? '猛击' : '攻击'}你，造成 ${dmg} 点伤害${absorbed > 0 ? `（格挡 ${absorbed}）` : ''}`,
          'bad'
        );
        if (cb.perks.includes('thorns') && e.hp > 0) {
          e.hp -= 3;
          this.log('【荆棘】反噬 3 点伤害', 'good');
          if (e.hp <= 0) {
            this.run.enemyKills++;
            this.log(`${e.name} 被荆棘刺穿！`, 'good');
          }
        }
        break;
      }
      case 'defend':
        e.block += act.value;
        this.log(`${e.name} 进入防御姿态(+${act.value}格挡)`, 'info');
        break;
      case 'buff':
        e.strength += act.value;
        this.log(`${e.name} 力量涌动(+${act.value}力量)`, 'warn');
        break;
      case 'debuff':
        p[act.stat] += act.value;
        this.log(`${e.name} 施加了${act.stat === 'weak' ? '虚弱' : '易伤'}`, 'warn');
        break;
      case 'heal':
        e.hp = Math.min(e.maxHp, e.hp + act.value);
        this.log(`${e.name} 恢复了 ${act.value} 点生命`, 'warn');
        break;
    }
  }

  /* ---------------- 战斗外流程 ---------------- */
  private winCombat() {
    this.log('战斗胜利！', 'good');
    if (this.cfg.healPerFloor > 0 && this.run.floor < this.cfg.floors - 1) {
      const heal = this.cfg.healPerFloor;
      this.run.combat!.player.hp = Math.min(this.cfg.player.maxHp, this.currentHp + heal);
      this.log(`稍作喘息，回复 ${heal} 点生命`, 'good');
    }
    if (this.run.floor >= this.cfg.floors - 1) {
      this.run.phase = 'victory';
      this.run.outcome = 'win';
      return;
    }
    const clearedFloorNo = this.run.floor + 1;
    if (this.cfg.campfireFloors.includes(clearedFloorNo)) {
      this.run.phase = 'campfire';
      return;
    }
    this.openReward();
  }

  private lose(reason: string) {
    this.run.phase = 'defeat';
    this.run.outcome = 'lose';
    if (this.run.combat) this.run.combat.player.hp = Math.max(0, this.run.combat.player.hp);
    this.log(reason, 'bad');
  }

  private openReward() {
    const pool: string[] = [];
    for (const ref of this.cfg.cardPool) for (let i = 0; i < ref.count; i++) pool.push(ref.id);
    const choices: string[] = [];
    const shuffled = this.rng.shuffle(pool);
    for (const id of shuffled) {
      if (!choices.includes(id)) choices.push(id);
      if (choices.length >= this.cfg.rewardChoices) break;
    }
    this.run.rewardChoices = choices;
    this.run.phase = 'reward';
  }

  /** campfireFloors 保证不重复；返回是否真的发生在本层 */
  campfireAfterFloor(): boolean {
    return this.cfg.campfireFloors.includes(this.run.floor + 1);
  }

  chooseReward(cardId: string | null): boolean {
    if (this.run.phase !== 'reward') return false;
    if (cardId === null) {
      this.finishFloorStep();
      return true;
    }
    if (!this.run.rewardChoices.includes(cardId)) return false;
    this.run.pendingRewardId = cardId;
    if (this.cfg.sacrificePerFloor && this.run.deck.length > 3) {
      this.run.phase = 'sacrifice';
      this.log('获得新武器前，必须永久舍弃一张牌……', 'warn');
    } else {
      this.grantReward();
    }
    return true;
  }

  sacrifice(uid: number): boolean {
    if (this.run.phase !== 'sacrifice') return false;
    const idx = this.run.deck.findIndex((c) => c.uid === uid);
    if (idx < 0) return false;
    const removed = this.run.deck.splice(idx, 1)[0];
    this.log(`永久舍弃了「${this.defs.get(removed.id)!.name}」`, 'warn');
    this.grantReward();
    return true;
  }

  private grantReward() {
    if (this.run.pendingRewardId) {
      const id = this.run.pendingRewardId;
      this.run.deck.push({ uid: this.nextUid++, id, upgraded: false });
      this.log(`获得了「${this.defs.get(id)!.name}」`, 'good');
      this.run.pendingRewardId = null;
    }
    this.finishFloorStep();
  }

  private finishFloorStep() {
    this.run.rewardChoices = [];
    this.startCombat(this.run.floor + 1);
    this.log(`进入第 ${this.run.floor + 1} 层`, 'info');
  }

  campfire(choice: 'rest' | 'train', uid?: number): boolean {
    if (this.run.phase !== 'campfire') return false;
    if (choice === 'rest') {
      const heal = this.cfg.restHeal;
      this.run.combat!.player.hp = Math.min(this.cfg.player.maxHp, this.currentHp + heal);
      this.log(`休整：回复 ${heal} 点生命`, 'good');
    } else {
      if (!uid || !this.run.deck.some((c) => c.uid === uid)) return false;
      const inst = this.run.deck.find((c) => c.uid === uid)!;
      inst.upgraded = true;
      this.log(`磨砺了「${this.defs.get(inst.id)!.name}+」`, 'good');
    }
    this.openReward();
    return true;
  }

  /* ---------------- 快照(UI 用) ---------------- */
  snapshot(): { run: CardRun; hp: number } {
    return JSON.parse(JSON.stringify({ run: this.run, hp: this.currentHp }));
  }
}
