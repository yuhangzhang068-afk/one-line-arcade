/** 卡牌内核模拟 bot：简单贪心启发式，用于批量自动化测试(正确性/终局性/胜率分布)。 */
import { CardEngine, type CardRun } from './engine';
import type { CardConfig } from '../../schema';

export interface BotAction {
  t: 'playCard' | 'endTurn' | 'chooseReward' | 'sacrifice' | 'campfire';
  uid?: number;
  targetUid?: number;
  cardId?: string | null;
  choice?: 'rest' | 'train';
}

function cardScore(engine: CardEngine, id: string): number {
  const def = engine.cardDef(id)!;
  let s = 0;
  for (const e of def.effects) {
    switch (e.kind) {
      case 'damage':
        s += e.value * 1.1;
        break;
      case 'damageAll':
        s += e.value * 2.0;
        break;
      case 'block':
        s += e.value * 0.8;
        break;
      case 'heal':
        s += e.value * 0.9;
        break;
      case 'poison':
      case 'poisonAll':
        s += e.value * 1.2;
        break;
      case 'draw':
        s += e.value * 2.5;
        break;
      case 'energy':
        s += e.value * 4;
        break;
      case 'strength':
      case 'dexterity':
        s += e.value * 5;
        break;
      case 'weak':
      case 'weakAll':
      case 'vulnerable':
      case 'vulnerableAll':
        s += e.value * 2;
        break;
    }
  }
  return s / Math.max(1, def.cost);
}

/** 估算下个敌方回合的总伤害 */
function expectedDamage(engine: CardEngine): number {
  const run = engine.run;
  const cb = run.combat;
  if (!cb) return 0;
  const enc = engine.cfg.encounters[run.floor];
  let total = 0;
  for (const e of cb.enemies) {
    if (e.hp <= 0) continue;
    const pattern = enc.enemies.find((x) => x.id === e.id)!.pattern;
    const act = pattern[e.actionIdx % pattern.length];
    if (act.kind === 'attack' || act.kind === 'heavy') {
      let d = act.value + e.strength;
      if (e.weak > 0) d = Math.floor(d * 0.75);
      if (cb.player.vulnerable > 0) d = Math.floor(d * 1.5);
      total += d;
    }
  }
  return total;
}

export function cardBotDecide(engine: CardEngine): BotAction {
  const run: CardRun = engine.run;
  const cfg = engine.cfg;
  switch (run.phase) {
    case 'battle': {
      const cb = run.combat!;
      const p = cb.player;
      const incoming = expectedDamage(engine);
      // 先出免费增益
      const freeBuff = cb.hand.find((c) => {
        const d = engine.cardDef(c.id)!;
        return (
          d.cost === 0 &&
          (d.type === 'power' || d.effects.some((e) => ['strength', 'dexterity', 'draw', 'energy'].includes(e.kind)))
        );
      });
      if (freeBuff) {
        const needsTarget = engine.cardDef(freeBuff.id)!.target === 'enemy';
        return {
          t: 'playCard',
          uid: freeBuff.uid,
          targetUid: needsTarget ? cb.enemies.find((e) => e.hp > 0)!.uid : undefined,
        };
      }
      // 血线危险 → 优先格挡
      if (p.hp + p.block - incoming <= 8) {
        const blocks = cb.hand
          .filter((c) => {
            const d = engine.cardDef(c.id)!;
            return d.cost <= p.energy && d.effects.some((e) => e.kind === 'block');
          })
          .sort((a, b) => cardScore(engine, b.id) - cardScore(engine, a.id));
        if (blocks.length) return { t: 'playCard', uid: blocks[0].uid };
      }
      // 否则打最高分攻击
      const attacks = cb.hand
        .filter((c) => {
          const d = engine.cardDef(c.id)!;
          return d.cost <= p.energy && d.effects.some((e) => ['damage', 'damageAll'].includes(e.kind));
        })
        .sort((a, b) => cardScore(engine, b.id) - cardScore(engine, a.id));
      if (attacks.length) {
        const def = engine.cardDef(attacks[0].id)!;
        const isAoE = def.effects.some((e) => e.kind === 'damageAll');
        const target = isAoE ? undefined : cb.enemies.filter((e) => e.hp > 0).sort((a, b) => a.hp - b.hp)[0].uid;
        return { t: 'playCard', uid: attacks[0].uid, targetUid: target };
      }
      // 有剩余能量时打格挡或抽牌
      const useful = cb.hand
        .filter((c) => {
          const d = engine.cardDef(c.id)!;
          return d.cost <= p.energy;
        })
        .sort((a, b) => cardScore(engine, b.id) - cardScore(engine, a.id));
      if (useful.length && cardScore(engine, useful[0].id) > 1)
        return {
          t: 'playCard',
          uid: useful[0].uid,
          targetUid:
            engine.cardDef(useful[0].id)!.target === 'enemy' ? cb.enemies.find((e) => e.hp > 0)!.uid : undefined,
        };
      return { t: 'endTurn' };
    }
    case 'reward': {
      const best = [...run.rewardChoices].sort((a, b) => cardScore(engine, b) - cardScore(engine, a))[0];
      return { t: 'chooseReward', cardId: best ?? null };
    }
    case 'sacrifice': {
      // 优先舍弃多余的打击/防御
      const counts = new Map<string, number>();
      for (const c of run.deck) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
      for (const basic of ['strike', 'defend']) {
        if ((counts.get(basic) ?? 0) > 3) {
          const inst = run.deck.find((c) => c.id === basic)!;
          return { t: 'sacrifice', uid: inst.uid };
        }
      }
      const lowest = [...run.deck].sort((a, b) => cardScore(engine, a.id) - cardScore(engine, b.id))[0];
      return { t: 'sacrifice', uid: lowest.uid };
    }
    case 'campfire': {
      if (run.combat!.player.hp < cfg.player.maxHp * 0.6) return { t: 'campfire', choice: 'rest' };
      const attack = run.deck.find((c) => engine.cardDef(c.id)!.type === 'attack');
      return { t: 'campfire', choice: attack ? 'train' : 'rest', uid: attack?.uid };
    }
    default:
      return { t: 'endTurn' };
  }
}

export function applyBotAction(engine: CardEngine, a: BotAction): boolean {
  switch (a.t) {
    case 'playCard':
      return engine.playCard(a.uid!, a.targetUid);
    case 'endTurn':
      return engine.endTurn();
    case 'chooseReward':
      return engine.chooseReward(a.cardId ?? null);
    case 'sacrifice':
      return engine.sacrifice(a.uid!);
    case 'campfire':
      return engine.campfire(a.choice!, a.uid);
  }
}

/** 完整跑一局，返回统计；若在 maxActions 内未终局则视为失败(死循环检测)。 */
export function simulateCardRun(cfg: CardConfig, maxActions = 3000) {
  const engine = new CardEngine(cfg);
  let actions = 0;
  while (engine.run.outcome === null && actions < maxActions) {
    applyBotAction(engine, cardBotDecide(engine));
    actions++;
  }
  const snap = engine.snapshot();
  return {
    actions,
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    floorsCleared: engine.run.floor,
    cardsPlayed: engine.run.cardsPlayed,
    kills: engine.run.enemyKills,
    finalLog: snap.run.log.slice(-3).map((l) => l.text),
    engine,
  };
}
