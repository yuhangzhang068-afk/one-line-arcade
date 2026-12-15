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
export function enemyIntent(e: { actionIdx: number }, fullPattern: EnemyAction[]): string {
  const act = fullPattern[e.actionIdx % fullPattern.length];
  switch (act.kind) {
    case 'attack':
      return `⚔ ${act.value}`;
    case 'heavy':
      return `💥 ${act.value}`;
    case 'defend':
      return `🛡 ${act.value}`;
    case 'buff':
      return `⬆ 力量`;
    case 'debuff':
      return `🌀 ${act.stat === 'weak' ? '虚弱' : '易伤'}`;
    case 'heal':
      return `✚ ${act.value}`;
  }
}
