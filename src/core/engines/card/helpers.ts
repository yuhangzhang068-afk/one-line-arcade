import type { CardEffect, EnemyAction } from '../../schema';

export const UPGRADE_BONUS: Record<string, number> = {
  damage: 3,
  damageAll: 3,
  block: 3,
  heal: 3,
  poison: 2,
  poisonAll: 2,
  draw: 1,
  energy: 1,
  weak: 1,
  weakAll: 1,
  vulnerable: 1,
  vulnerableAll: 1,
  strength: 1,
  dexterity: 1,
};

export function effValue(e: CardEffect, up: boolean): number {
  const v = e.value ?? 0;
  return up ? v + (UPGRADE_BONUS[e.kind] ?? 1) : v;
}

/* ---------------- 意图显示辅助 ---------------- */
export interface EnemyIntentView {
  icon: string;
  text: string;
  label: string;
}

/** 敌人这一击实际会打多少（引擎结算与意图显示共用）。 */
export function enemyHit(base: number, strength = 0, weak = 0, playerVulnerable = 0): number {
  let dmg = base + strength;
  if (weak > 0) dmg = Math.floor(dmg * 0.75);
  if (playerVulnerable > 0) dmg = Math.floor(dmg * 1.5);
  return dmg;
}

export function enemyIntent(
  e: { actionIdx: number; strength?: number; weak?: number },
  fullPattern: EnemyAction[],
  playerVulnerable = 0
): EnemyIntentView {
  const hit = (v: number) => enemyHit(v, e.strength, e.weak, playerVulnerable);
  const act = fullPattern[e.actionIdx % fullPattern.length];
  switch (act.kind) {
    case 'attack':
      return { icon: 'swrd', text: `攻击 ${hit(act.value)}`, label: '攻击' };
    case 'heavy':
      return { icon: 'brst', text: `重击 ${hit(act.value)}`, label: '重击' };
    case 'defend':
      return { icon: 'shld', text: `格挡 ${act.value}`, label: '格挡' };
    case 'buff':
      return { icon: 'upar', text: '强化', label: '强化' };
    case 'debuff':
      return { icon: 'swrl', text: act.stat === 'weak' ? '虚弱' : '易伤', label: '削弱' };
    case 'heal':
      return { icon: 'heal', text: `回复 ${act.value}`, label: '回复' };
  }
}

/** 敌人按顺序出手：每个敌人出手时玩家身上的易伤（前面的敌人可能刚施加）。 */
export function vulnerableByTurn(
  enemies: { actionIdx: number; hp: number }[],
  patterns: EnemyAction[][],
  playerVulnerable: number
): number[] {
  // 易伤在敌方出手前先减 1
  let now = Math.max(0, playerVulnerable - 1);
  return enemies.map((e, i) => {
    const seen = now;
    const act = patterns[i][e.actionIdx % patterns[i].length];
    if (e.hp > 0 && act.kind === 'debuff' && act.stat === 'vulnerable') now += act.value;
    return seen;
  });
}
