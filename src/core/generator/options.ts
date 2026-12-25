import type { Difficulty, PerkId } from '../schema';
import { THEME_MAP, type Theme } from '../content';

export interface GenOptions {
  seed: number;
  themeId: string;
  difficulty: Difficulty;
  parsedFrom?: string;
  /** 卡牌内核层数 */
  floors?: number;
  sacrificePerFloor?: boolean;
  perk?: PerkId;
  /** 经营内核回合数 */
  turns?: number;
  /** 网格内核要求宝物数 */
  treasures?: number;
  title?: string;
  variant?: string;
}

export function themeOf(themeId: string): Theme {
  return THEME_MAP.get(themeId) ?? THEME_MAP.get('dungeon')!;
}
