/**
 * 内容池：所有生成物(卡牌/敌人/建筑/事件)只引用这里的白名单 id + 数值参数。
 * 主题(Theme)为各内核提供文案皮肤与美术基调，但不改变机制。
 */
export { THEMES, THEME_MAP, type Theme } from './themes';

import type { CardEffect, EnemyAction } from './schema';

/* ================= 卡牌池 ================= */
export interface CardDef {
  id: string;
  name: string;
  type: 'attack' | 'skill' | 'power';
  cost: number;
  target: 'enemy' | 'self';
  text: string;
  effects: CardEffect[];
  art?: string;
  exhaust?: boolean;
}

const C = (
  id: string,
  name: string,
  type: CardDef['type'],
  cost: number,
  effects: CardEffect[],
  text: string,
  art?: string,
  target: CardDef['target'] = type === 'skill' ? 'self' : 'enemy'
): CardDef => ({ id, name, type, cost, target, text, effects, art });

export const CARD_POOL: CardDef[] = [
  // 基础
  C('strike', '打击', 'attack', 1, [{ kind: 'damage', value: 6 }], '造成6点伤害', '⚔'),
  C('defend', '防御', 'skill', 1, [{ kind: 'block', value: 5 }], '获得5点格挡', '🛡'),
  // 进阶攻击
  C('cleave', '横扫', 'attack', 1, [{ kind: 'damageAll', value: 5 }], '对所有敌人造成5点伤害', '🌀'),
  C('heavy_blow', '重击', 'attack', 2, [{ kind: 'damage', value: 14 }], '造成14点伤害', '🔨'),
  C(
    'twin_fang',
    '双牙',
    'attack',
    1,
    [
      { kind: 'damage', value: 4 },
      { kind: 'damage', value: 4 },
    ],
    '造成两次4点伤害',
    '🗡'
  ),
  C(
    'pierce',
    '破甲突刺',
    'attack',
    1,
    [
      { kind: 'damage', value: 4 },
      { kind: 'vulnerable', value: 1 },
    ],
    '造成4点伤害，施加易伤1',
    '📐'
  ),
  C(
    'venom_strike',
    '淬毒打击',
    'attack',
    1,
    [
      { kind: 'damage', value: 3 },
      { kind: 'poison', value: 4 },
    ],
    '造成3点伤害，施加4层中毒',
    '🧪'
  ),
  C('reckless', '孤注一掷', 'attack', 0, [{ kind: 'damage', value: 12 }], '造成12点伤害，消耗。', '💥', 'enemy'),
  C(
    'smite',
    '圣光斩',
    'attack',
    2,
    [
      { kind: 'damage', value: 8 },
      { kind: 'heal', value: 3 },
    ],
    '造成8点伤害并回复3点生命',
    '✨'
  ),
  C(
    'whirlwind',
    '旋风连斩',
    'attack',
    2,
    [
      { kind: 'damageAll', value: 8 },
      { kind: 'draw', value: 1 },
    ],
    '对所有敌人造成8点伤害，抽1张牌',
    '🌪'
  ),
  C('assassinate', '暗杀', 'attack', 3, [{ kind: 'damage', value: 22 }], '造成22点伤害，消耗。', '☠', 'enemy'),
  // 技能
  C('guard_up', '铁壁', 'skill', 2, [{ kind: 'block', value: 12 }], '获得12点格挡', '🏰'),
  C(
    'quick_step',
    '疾步',
    'skill',
    0,
    [
      { kind: 'block', value: 3 },
      { kind: 'draw', value: 1 },
    ],
    '获得3点格挡，抽1张牌',
    '💨'
  ),
  C('battle_trance', '战吼', 'skill', 1, [{ kind: 'strength', value: 2 }], '本战斗中获得2点力量', '📢'),
  C('taunt', '威慑', 'skill', 1, [{ kind: 'weakAll', value: 2 }], '对所有敌人施加虚弱2', '😟'),
  C('expose', '洞察破绽', 'skill', 1, [{ kind: 'vulnerableAll', value: 2 }], '对所有敌人施加易伤2', '🔍'),
  C('second_wind', '回气', 'skill', 1, [{ kind: 'heal', value: 7 }], '回复7点生命，消耗。', '🌿'),
  C('energy_pulse', '蓄能', 'skill', 0, [{ kind: 'energy', value: 2 }], '获得2点能量，消耗。', '⚡'),
  C('focus_mind', '凝神', 'skill', 1, [{ kind: 'draw', value: 3 }], '抽3张牌', '📜'),
  C(
    'stone_skin',
    '石肤',
    'skill',
    1,
    [
      { kind: 'block', value: 6 },
      { kind: 'dexterity', value: 1 },
    ],
    '获得6点格挡，本战斗中+1敏捷',
    '🪨'
  ),
  C('poison_bomb', '毒雾弹', 'skill', 1, [{ kind: 'poisonAll', value: 6 }], '对所有敌人施加6层中毒', '☁'),
  C('blood_ritual', '血祭', 'skill', 0, [{ kind: 'damage', value: 3 }], '失去3点生命，抽2张牌，消耗。', '🩸'),
  // 能力(打出后整场生效)
  C('iron_heart', '铁心', 'power', 2, [{ kind: 'dexterity', value: 2 }], '本战斗中+2敏捷', '❤‍🔥'),
  C('warlord', '战意', 'power', 2, [{ kind: 'strength', value: 3 }], '本战斗中+3力量', '🔥'),
];

/* ================= 敌人原型池 ================= */
export interface EnemyArchetype {
  id: string;
  name: string;
  art: string;
  hp: [number, number];
  tier: 'normal' | 'elite' | 'boss';
  pattern: EnemyAction[];
}

export const ENEMY_POOL: EnemyArchetype[] = [
  {
    id: 'slime',
    name: '软泥怪',
    art: '🟢',
    hp: [14, 22],
    tier: 'normal',
    pattern: [
      { kind: 'attack', value: 6 },
      { kind: 'defend', value: 4 },
    ],
  },
  {
    id: 'rat',
    name: '啃咬鼠',
    art: '🐀',
    hp: [10, 16],
    tier: 'normal',
    pattern: [
      { kind: 'attack', value: 4 },
      { kind: 'debuff', stat: 'weak', value: 1 },
    ],
  },
  {
    id: 'archer',
    name: '暗影射手',
    art: '🏹',
    hp: [12, 18],
    tier: 'normal',
    pattern: [
      { kind: 'attack', value: 8 },
      { kind: 'defend', value: 3 },
      { kind: 'attack', value: 8 },
    ],
  },
  {
    id: 'guard',
    name: '石像卫兵',
    art: '🗿',
    hp: [22, 32],
    tier: 'normal',
    pattern: [
      { kind: 'defend', value: 6 },
      { kind: 'attack', value: 9 },
    ],
  },
  {
    id: 'cultist',
    name: '狂信者',
    art: '🕯',
    hp: [16, 24],
    tier: 'normal',
    pattern: [
      { kind: 'buff', value: 2 },
      { kind: 'attack', value: 6 },
      { kind: 'heal', value: 6 },
    ],
  },
  {
    id: 'wisp',
    name: '怨火之灵',
    art: '👻',
    hp: [12, 18],
    tier: 'normal',
    pattern: [
      { kind: 'heavy', value: 12 },
      { kind: 'defend', value: 2 },
    ],
  },
  {
    id: 'brute',
    name: '腐化蛮兵',
    art: '🪓',
    hp: [26, 38],
    tier: 'elite',
    pattern: [
      { kind: 'attack', value: 11 },
      { kind: 'heavy', value: 16 },
      { kind: 'defend', value: 5 },
    ],
  },
  {
    id: 'shaman',
    name: '蚀骨巫师',
    art: '🧿',
    hp: [24, 34],
    tier: 'elite',
    pattern: [
      { kind: 'debuff', stat: 'vulnerable', value: 2 },
      { kind: 'attack', value: 9 },
      { kind: 'buff', value: 2 },
    ],
  },
  {
    id: 'golem',
    name: '符文傀儡',
    art: '🤖',
    hp: [40, 55],
    tier: 'elite',
    pattern: [
      { kind: 'defend', value: 10 },
      { kind: 'heavy', value: 18 },
    ],
  },
  {
    id: 'warden',
    name: '深渊守门人',
    art: '👹',
    hp: [55, 70],
    tier: 'boss',
    pattern: [
      { kind: 'attack', value: 12 },
      { kind: 'buff', value: 3 },
      { kind: 'heavy', value: 20 },
      { kind: 'defend', value: 8 },
    ],
  },
  {
    id: 'tyrant',
    name: '湮灭暴君',
    art: '😈',
    hp: [65, 85],
    tier: 'boss',
    pattern: [
      { kind: 'heavy', value: 16 },
      { kind: 'attack', value: 10 },
      { kind: 'debuff', stat: 'weak', value: 2 },
      { kind: 'heavy', value: 22 },
    ],
  },
];

/* ================= 经营建筑原型池 ================= */
export interface BuildingArchetype {
  id: string;
  name: string;
  art: string;
  text: string;
  cost: { gold?: number; materials?: number };
  output: { gold?: number; food?: number; materials?: number; prosperity?: number; pop?: number };
  upkeep?: { gold?: number; food?: number };
  workers: number;
  maxCount: number;
}

export const BUILDING_POOL: BuildingArchetype[] = [
  {
    id: 'farm',
    name: '农田',
    art: '🌾',
    text: '每回合产出2食物',
    cost: { gold: 8 },
    output: { food: 2 },
    workers: 1,
    maxCount: 6,
  },
  {
    id: 'lumber',
    name: '伐木场',
    art: '🪵',
    text: '每回合产出2材料',
    cost: { gold: 10 },
    output: { materials: 2 },
    workers: 1,
    maxCount: 4,
  },
  {
    id: 'house',
    name: '居所',
    art: '🏠',
    text: '人口+2，每回合维护1食物',
    cost: { gold: 6, materials: 4 },
    output: { pop: 2 },
    upkeep: { food: 1 },
    workers: 0,
    maxCount: 6,
  },
  {
    id: 'market',
    name: '集市',
    art: '🏪',
    text: '每回合获得4金币(需要人口)',
    cost: { gold: 12, materials: 2 },
    output: { gold: 4 },
    workers: 1,
    maxCount: 4,
  },
  {
    id: 'granary',
    name: '粮仓',
    art: '🏚',
    text: '提升食物储存上限30，保护收成',
    cost: { gold: 8, materials: 6 },
    output: {},
    workers: 0,
    maxCount: 2,
  },
  {
    id: 'shrine',
    name: '圣地',
    art: '⛩',
    text: '每回合繁荣度+2(需要人口)',
    cost: { gold: 20, materials: 8 },
    output: { prosperity: 2 },
    workers: 1,
    maxCount: 2,
  },
  {
    id: 'academy',
    name: '学院',
    art: '📚',
    text: '每回合繁荣度+1，产出1金币',
    cost: { gold: 16, materials: 6 },
    output: { prosperity: 1, gold: 1 },
    workers: 1,
    maxCount: 3,
  },
  {
    id: 'watchtower',
    name: '哨塔',
    art: '🗼',
    text: '减少灾害损失，产出1材料',
    cost: { gold: 10, materials: 8 },
    output: { materials: 1 },
    workers: 0,
    maxCount: 2,
  },
  {
    id: 'caravan',
    name: '商队驿站',
    art: '🐫',
    text: '每回合额外2金币，交易税减半',
    cost: { gold: 14 },
    output: { gold: 2 },
    workers: 1,
    maxCount: 2,
  },
  {
    id: 'mine',
    name: '矿坑',
    art: '⛏',
    text: '每回合产出3材料，维护1金币',
    cost: { gold: 14 },
    output: { materials: 3 },
    upkeep: { gold: 1 },
    workers: 2,
    maxCount: 3,
  },
];

/* ================= 经营事件原型池 ================= */
export interface EventArchetype {
  id: string;
  name: string;
  art: string;
  weight: number;
  mode: 'auto' | 'choice';
  text: string;
  delta?: { gold?: number; food?: number; materials?: number; prosperity?: number; pop?: number };
  options?: {
    label: string;
    text: string;
    cost?: Record<string, number>;
    delta?: Record<string, number>;
    riskChance?: number;
    riskDelta?: Record<string, number>;
    riskText?: string;
  }[];
  once?: boolean;
}

export const EVENT_POOL: EventArchetype[] = [
  { id: 'harvest', name: '丰收', art: '🌾', weight: 8, mode: 'auto', text: '风调雨顺，粮仓满溢。', delta: { food: 5 } },
  {
    id: 'merchant',
    name: '行商来访',
    art: '🛒',
    weight: 8,
    mode: 'choice',
    text: '一位行商愿意用低价收购你的物资。',
    options: [
      { label: '出售食物', text: '失去5食物，获得12金币', cost: { food: 5 }, delta: { gold: 12 } },
      { label: '出售材料', text: '失去5材料，获得14金币', cost: { materials: 5 }, delta: { gold: 14 } },
    ],
  },
  {
    id: 'storm',
    name: '风暴来袭',
    art: '⛈',
    weight: 7,
    mode: 'choice',
    text: '乌云压城，修整还是硬抗？',
    options: [
      { label: '花钱加固', text: '支付8金币，平安无事', cost: { gold: 8 } },
      {
        label: '硬抗',
        text: '70%概率损失建筑产出',
        riskChance: 0.7,
        riskDelta: { materials: -6, food: -4 },
        riskText: '损失了部分物资',
      },
    ],
  },
  {
    id: 'migrants',
    name: '流民投奔',
    art: '🧳',
    weight: 7,
    mode: 'auto',
    text: '一群流民希望在定居点落脚。',
    delta: { pop: 2, food: -3 },
  },
  {
    id: 'festival',
    name: '庆典',
    art: '🎪',
    weight: 6,
    mode: 'choice',
    text: '举办庆典可以凝聚人心。',
    options: [
      { label: '大办庆典', text: '花费10金币，繁荣度+3', cost: { gold: 10 }, delta: { prosperity: 3 } },
      { label: '小办一下', text: '花费4金币，繁荣度+1', cost: { gold: 4 }, delta: { prosperity: 1 } },
    ],
  },
  { id: 'blight', name: '病害', art: '🦠', weight: 6, mode: 'auto', text: '病害在田垄间蔓延。', delta: { food: -6 } },
  {
    id: 'discovery',
    name: '意外发现',
    art: '💎',
    weight: 5,
    mode: 'auto',
    text: '工人在施工时挖到了一窖藏金。',
    delta: { gold: 15 },
  },
  {
    id: 'tithe',
    name: '上级征税',
    art: '📜',
    weight: 5,
    mode: 'auto',
    text: '上级来使收走了赋税。',
    delta: { gold: -10 },
  },
  {
    id: 'quest',
    name: '委托任务',
    art: '📮',
    weight: 5,
    mode: 'choice',
    text: '一纸委托悬赏勇敢者。',
    options: [
      {
        label: '接下委托',
        text: '50%概率获得繁荣度+3',
        riskChance: 0.5,
        riskDelta: { prosperity: 3 },
        riskText: '任务成功，声名远扬！',
      },
      { label: '婉拒', text: '安然无恙' },
    ],
  },
  {
    id: 'plague',
    name: '疫病',
    art: '🧟',
    weight: 4,
    mode: 'choice',
    text: '疫病在人群中传播。',
    options: [
      { label: '隔离治疗', text: '花费12金币，保住人口', cost: { gold: 12 } },
      {
        label: '放任不管',
        text: '60%概率人口-2',
        riskChance: 0.6,
        riskDelta: { pop: -2 },
        riskText: '瘟疫夺走了两条性命',
      },
    ],
  },
  {
    id: 'caravan_rob',
    name: '商队被劫',
    art: '🏴',
    weight: 4,
    mode: 'auto',
    text: '山贼劫走了货款。',
    delta: { gold: -8 },
  },
  {
    id: 'visitor',
    name: '远方的贵客',
    art: '🕌',
    weight: 4,
    mode: 'auto',
    text: '贵客赞赏了你的建设，留下厚礼。',
    delta: { prosperity: 2, gold: 5 },
  },
];

export { DIFFICULTY_PRESETS, enemyName } from './themes';
