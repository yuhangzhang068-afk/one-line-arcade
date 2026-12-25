/** 每类玩法的三种规则。第一条是标准规则；其余各改一条胜负相关的机制。 */
// 不引用 schema（schema 要引用本文件），类型在此单列
type GameKind = 'card' | 'build' | 'grid' | 'dice' | 'rhythm' | 'puzzle';

export interface Variant {
  id: string;
  label: string;
  rule: string;
  keywords: string[];
}

const std = (rule: string): Variant => ({ id: 'classic', label: '标准', rule, keywords: ['经典', '标准规则'] });

export const VARIANTS: Record<GameKind, Variant[]> = {
  card: [
    std('能量每回合清零'),
    { id: 'bank', label: '蓄能', rule: '没用完的能量留到下回合，最多多攒 3', keywords: ['蓄能', '积攒', '忍耐'] },
    { id: 'combo', label: '连击', rule: '同一回合每多打一张牌，之后的攻击 +1', keywords: ['连击', '连招', '速攻'] },
  ],
  build: [
    std('盖下去就不能动'),
    { id: 'rebuild', label: '翻新', rule: '可以盖在已有建筑上，旧的拆掉', keywords: ['翻新', '拆', '改造'] },
    { id: 'plaza', label: '广场', rule: '斜着挨也算相邻', keywords: ['广场', '四通八达', '斜'] },
  ],
  grid: [
    std('被盯久了才会暴露'),
    { id: 'ghost', label: '无痕', rule: '被守卫看见一次就失败', keywords: ['无声', '完美', '不留痕'] },
    { id: 'dark', label: '摸黑', rule: '走过的地方不记地图，只看得见身边', keywords: ['摸黑', '黑暗', '停电'] },
  ],
  dice: [
    std('守备只能挡伤害'),
    { id: 'reflect', label: '反震', rule: '守备多挡下的点数弹回对手', keywords: ['反震', '反弹', '反击'] },
    { id: 'pairs', label: '对子', rule: '掷出相同点数，那一手乘 1.5', keywords: ['对子', '豹子', '同点'] },
  ],
  rhythm: [
    std('漏拍扣命'),
    { id: 'bomb', label: '炸弹', rule: '红色炸弹音符不能按', keywords: ['炸弹', '地雷', '陷阱'] },
    { id: 'heal', label: '续命', rule: '只有 5 条命，每连中 5 个回 1 条', keywords: ['续命', '回血', '热血'] },
  ],
  puzzle: [
    std('点一下翻转十字'),
    { id: 'diagonal', label: '斜角', rule: '点一下翻转自己和四个斜角', keywords: ['斜角', '交叉', '对角'] },
    { id: 'line', label: '整排', rule: '点一下翻转整行和整列', keywords: ['整排', '整行', '光束'] },
  ],
};

export function variantOf(cfg: { kind: GameKind; variant?: string }): Variant {
  const list = VARIANTS[cfg.kind];
  return list.find((v) => v.id === cfg.variant) ?? list[0];
}

/** 句子里点名了某种规则就用它；否则按句子内容固定地挑一种（同一句话总是同一种）。 */
export function pickVariant(kind: GameKind, idea: string): string {
  const list = VARIANTS[kind];
  const named = list.find((v) => v.keywords.some((k) => idea.includes(k)));
  if (named) return named.id;
  let h = 2166136261;
  for (let i = 0; i < idea.length; i++) h = Math.imul(h ^ idea.charCodeAt(i), 16777619) >>> 0;
  return list[h % list.length].id;
}
