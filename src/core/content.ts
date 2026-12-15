/**
 * 内容池：所有生成物(卡牌/敌人/建筑/事件)只引用这里的白名单 id + 数值参数。
 * 主题(Theme)为各内核提供文案皮肤与美术基调，但不改变机制。
 */
import type { CardEffect, EnemyAction, Difficulty } from './schema'

/* ================= 卡牌池 ================= */
export interface CardDef {
  id: string
  name: string
  type: 'attack' | 'skill' | 'power'
  cost: number
  target: 'enemy' | 'self'
  text: string
  effects: CardEffect[]
  art?: string
  exhaust?: boolean
}

const C = (
  id: string, name: string, type: CardDef['type'], cost: number,
  effects: CardEffect[], text: string, art?: string, target: CardDef['target'] = type === 'skill' ? 'self' : 'enemy',
): CardDef => ({ id, name, type, cost, target, text, effects, art })

export const CARD_POOL: CardDef[] = [
  // 基础
  C('strike', '打击', 'attack', 1, [{ kind: 'damage', value: 6 }], '造成6点伤害', '⚔'),
  C('defend', '防御', 'skill', 1, [{ kind: 'block', value: 5 }], '获得5点格挡', '🛡'),
  // 进阶攻击
  C('cleave', '横扫', 'attack', 1, [{ kind: 'damageAll', value: 5 }], '对所有敌人造成5点伤害', '🌀'),
  C('heavy_blow', '重击', 'attack', 2, [{ kind: 'damage', value: 14 }], '造成14点伤害', '🔨'),
  C('twin_fang', '双牙', 'attack', 1, [{ kind: 'damage', value: 4 }, { kind: 'damage', value: 4 }], '造成两次4点伤害', '🗡'),
  C('pierce', '破甲突刺', 'attack', 1, [{ kind: 'damage', value: 4 }, { kind: 'vulnerable', value: 1 }], '造成4点伤害，施加易伤1', '📐'),
  C('venom_strike', '淬毒打击', 'attack', 1, [{ kind: 'damage', value: 3 }, { kind: 'poison', value: 4 }], '造成3点伤害，施加4层中毒', '🧪'),
  C('reckless', '孤注一掷', 'attack', 0, [{ kind: 'damage', value: 12 }], '造成12点伤害，消耗。', '💥', 'enemy'),
  C('smite', '圣光斩', 'attack', 2, [{ kind: 'damage', value: 8 }, { kind: 'heal', value: 3 }], '造成8点伤害并回复3点生命', '✨'),
  C('whirlwind', '旋风连斩', 'attack', 2, [{ kind: 'damageAll', value: 8 }, { kind: 'draw', value: 1 }], '对所有敌人造成8点伤害，抽1张牌', '🌪'),
  C('assassinate', '暗杀', 'attack', 3, [{ kind: 'damage', value: 22 }], '造成22点伤害，消耗。', '☠', 'enemy'),
  // 技能
  C('guard_up', '铁壁', 'skill', 2, [{ kind: 'block', value: 12 }], '获得12点格挡', '🏰'),
  C('quick_step', '疾步', 'skill', 0, [{ kind: 'block', value: 3 }, { kind: 'draw', value: 1 }], '获得3点格挡，抽1张牌', '💨'),
  C('battle_trance', '战吼', 'skill', 1, [{ kind: 'strength', value: 2 }], '本战斗中获得2点力量', '📢'),
  C('taunt', '威慑', 'skill', 1, [{ kind: 'weakAll', value: 2 }], '对所有敌人施加虚弱2', '😟'),
  C('expose', '洞察破绽', 'skill', 1, [{ kind: 'vulnerableAll', value: 2 }], '对所有敌人施加易伤2', '🔍'),
  C('second_wind', '回气', 'skill', 1, [{ kind: 'heal', value: 7 }], '回复7点生命，消耗。', '🌿'),
  C('energy_pulse', '蓄能', 'skill', 0, [{ kind: 'energy', value: 2 }], '获得2点能量，消耗。', '⚡'),
  C('focus_mind', '凝神', 'skill', 1, [{ kind: 'draw', value: 3 }], '抽3张牌', '📜'),
  C('stone_skin', '石肤', 'skill', 1, [{ kind: 'block', value: 6 }, { kind: 'dexterity', value: 1 }], '获得6点格挡，本战斗中+1敏捷', '🪨'),
  C('poison_bomb', '毒雾弹', 'skill', 1, [{ kind: 'poisonAll', value: 6 }], '对所有敌人施加6层中毒', '☁'),
  C('blood_ritual', '血祭', 'skill', 0, [{ kind: 'damage', value: 3, }, ], '失去3点生命，抽2张牌，消耗。', '🩸'),
  // 能力(打出后整场生效)
  C('iron_heart', '铁心', 'power', 2, [{ kind: 'dexterity', value: 2 }], '本战斗中+2敏捷', '❤‍🔥'),
  C('warlord', '战意', 'power', 2, [{ kind: 'strength', value: 3 }], '本战斗中+3力量', '🔥'),
]

/* ================= 敌人原型池 ================= */
export interface EnemyArchetype {
  id: string
  name: string
  art: string
  hp: [number, number]
  tier: 'normal' | 'elite' | 'boss'
  pattern: EnemyAction[]
}

export const ENEMY_POOL: EnemyArchetype[] = [
  { id: 'slime', name: '软泥怪', art: '🟢', hp: [14, 22], tier: 'normal', pattern: [{ kind: 'attack', value: 6 }, { kind: 'defend', value: 4 }] },
  { id: 'rat', name: '啃咬鼠', art: '🐀', hp: [10, 16], tier: 'normal', pattern: [{ kind: 'attack', value: 4 }, { kind: 'debuff', stat: 'weak', value: 1 }] },
  { id: 'archer', name: '暗影射手', art: '🏹', hp: [12, 18], tier: 'normal', pattern: [{ kind: 'attack', value: 8 }, { kind: 'defend', value: 3 }, { kind: 'attack', value: 8 }] },
  { id: 'guard', name: '石像卫兵', art: '🗿', hp: [22, 32], tier: 'normal', pattern: [{ kind: 'defend', value: 6 }, { kind: 'attack', value: 9 }] },
  { id: 'cultist', name: '狂信者', art: '🕯', hp: [16, 24], tier: 'normal', pattern: [{ kind: 'buff', value: 2 }, { kind: 'attack', value: 6 }, { kind: 'heal', value: 6 }] },
  { id: 'wisp', name: '怨火之灵', art: '👻', hp: [12, 18], tier: 'normal', pattern: [{ kind: 'heavy', value: 12 }, { kind: 'defend', value: 2 }] },
  { id: 'brute', name: '腐化蛮兵', art: '🪓', hp: [26, 38], tier: 'elite', pattern: [{ kind: 'attack', value: 11 }, { kind: 'heavy', value: 16 }, { kind: 'defend', value: 5 }] },
  { id: 'shaman', name: '蚀骨巫师', art: '🧿', hp: [24, 34], tier: 'elite', pattern: [{ kind: 'debuff', stat: 'vulnerable', value: 2 }, { kind: 'attack', value: 9 }, { kind: 'buff', value: 2 }] },
  { id: 'golem', name: '符文傀儡', art: '🤖', hp: [40, 55], tier: 'elite', pattern: [{ kind: 'defend', value: 10 }, { kind: 'heavy', value: 18 }] },
  { id: 'warden', name: '深渊守门人', art: '👹', hp: [55, 70], tier: 'boss', pattern: [{ kind: 'attack', value: 12 }, { kind: 'buff', value: 3 }, { kind: 'heavy', value: 20 }, { kind: 'defend', value: 8 }] },
  { id: 'tyrant', name: '湮灭暴君', art: '😈', hp: [65, 85], tier: 'boss', pattern: [{ kind: 'heavy', value: 16 }, { kind: 'attack', value: 10 }, { kind: 'debuff', stat: 'weak', value: 2 }, { kind: 'heavy', value: 22 }] },
]

/* ================= 主题词库 ================= */
export interface Theme {
  id: string
  label: string
  /** 各内核的氛围描述 */
  desc: string
  hue: string
  /** 卡牌内核：敌人名字替换 & 玩家称谓 & 符号 */
  cardSkin: { playerArt: string; enemyNames?: Record<string, string>; bossNames?: Record<string, string> }
  /** 经营内核：建筑/事件皮肤与货币称呼 */
  buildSkin: { locale: string; buildingNames?: Record<string, string>; eventNames?: Record<string, string> }
  /** 网格内核：守卫与瓦片文案 */
  gridSkin: { guardName: string; treasureName: string; exitName: string; guardArt: string; treasureArt: string; exitArt: string; keyArt: string }
  /** 抽奖用的地点名词(用于文案) */
  places: string[]
}

export const THEMES: Theme[] = [
  {
    id: 'dungeon', label: '幽暗地城', hue: '#7c6cf0', desc: '潮湿的石阶通往深渊，魔物在黑暗中窸窣。',
    cardSkin: { playerArt: '🧝' },
    buildSkin: { locale: '地下集市' },
    gridSkin: { guardName: '傀儡守卫', treasureName: '遗迹宝藏', exitName: '出口石门', guardArt: '🗿', treasureArt: '💎', exitArt: '🚪', keyArt: '🗝' },
    places: ['苔藓回廊', '滴水大厅', '骨堆甬道', '暗河栈桥'],
  },
  {
    id: 'space', label: '深空残骸', hue: '#3ec6ff', desc: '废弃飞船在星海漂流，故障的安保系统仍在巡逻。',
    cardSkin: { playerArt: '👨‍🚀', enemyNames: { slime: '腐蚀黏菌', rat: '变异鼠群', archer: '哨戒炮塔', guard: '安保机甲', cultist: '失控核心', wisp: '电离幽光', brute: '掠夺者机兵', shaman: '故障AI', golem: '重型泰坦', warden: '旗舰主脑', tyrant: '歼星者' } },
    buildSkin: { locale: '轨道殖民地' },
    gridSkin: { guardName: '安保无人机', treasureName: '稀有矿芯', exitName: '逃生舱', guardArt: '🛸', treasureArt: '🔋', exitArt: '🛬', keyArt: '🔑' },
    places: ['冷却舱段', '货仓走廊', '引擎井', '观星穹顶'],
  },
  {
    id: 'pirate', label: '海盗群岛', hue: '#f0a35e', desc: '咸腥的海风里，藏宝图与弯刀同样重要。',
    cardSkin: { playerArt: '🏴‍☠️', enemyNames: { slime: '礁石水母', rat: '船鼠', archer: '火枪手', guard: '登船水鬼', cultist: '海巫', wisp: '溺亡者', brute: '巨汉大副', shaman: '风暴祭司', golem: '珊瑚魔像', warden: '黑帆船长', tyrant: '北海妖王' } },
    buildSkin: { locale: '走私港' },
    gridSkin: { guardName: '巡岛卫兵', treasureName: '沉船金箱', exitName: '小艇', guardArt: '🦜', treasureArt: '💰', exitArt: '⛵', keyArt: '🗝' },
    places: ['白沙滩', '棕榈林', '礁石滩', '藏宝洞'],
  },
  {
    id: 'wuxia', label: '江湖夜雨', hue: '#e05c5c', desc: '刀光剑影，恩怨情仇，客栈的灯还亮着。',
    cardSkin: { playerArt: '🥷', enemyNames: { slime: '毒虫', rat: '暗桩', archer: '弓手', guard: '刀客', cultist: '邪派弟子', wisp: '阴魂', brute: '金钟罩武僧', shaman: '蛊师', golem: '铁甲力士', warden: '魔教护法', tyrant: '武林盟主' } },
    buildSkin: { locale: '镖局产业' },
    gridSkin: { guardName: '巡夜更夫', treasureName: '秘籍残卷', exitName: '后院角门', guardArt: '🏮', treasureArt: '📖', exitArt: '⛩', keyArt: '🔑' },
    places: ['听雨楼', '竹林小径', '藏剑阁', '渡口'],
  },
  {
    id: 'apocalypse', label: '废土末日', hue: '#9aa05a', desc: '辐射尘落定后的世界，每一罐食物都是命。',
    cardSkin: { playerArt: '🥾', enemyNames: { slime: '变异苔藓', rat: '辐射鼠', archer: '狙击拾荒者', guard: '废土战车', cultist: '辐射信徒', wisp: '毒雾幽灵', brute: '重装掠夺者', shaman: '酸沼萨满', golem: '装甲巨兽', warden: '避难所AI', tyrant: '变种暴君' } },
    buildSkin: { locale: '幸存者营地' },
    gridSkin: { guardName: '狂徒', treasureName: '补给箱', exitName: '避难所入口', guardArt: '🐕', treasureArt: '🥫', exitArt: '🕳', keyArt: '🔑' },
    places: ['加油站废墟', '高架桥下', '超市残骸', '净水站'],
  },
  {
    id: 'farm', label: '田园牧歌', hue: '#6fbf5e', desc: '春种一粒粟，秋收万颗子，但也别错过集市的好价钱。',
    cardSkin: { playerArt: '🧑‍🌾', enemyNames: { slime: '害虫群', rat: '田鼠', archer: '偷粮鸦', guard: '看门鹅', cultist: '债务催收员', wisp: '田间精怪', brute: '野猪', shaman: '旱魃', golem: '稻草巨人', warden: '贪婪地主', tyrant: '蝗灾之母' } },
    buildSkin: { locale: '溪谷农庄' },
    gridSkin: { guardName: '巡田人', treasureName: '丰收祭品', exitName: '村口', guardArt: '🚜', treasureArt: '🎃', exitArt: '🏘', keyArt: '🔑' },
    places: ['向阳坡田', '果树林', '灌溉渠', '谷仓'],
  },
  {
    id: 'kingdom', label: '王国纪元', hue: '#c9a227', desc: '税收、粮仓与人心，比城堡的城墙更重要。',
    cardSkin: { playerArt: '🏰', enemyNames: { slime: '沼泽史莱姆', rat: '地窖鼠', archer: '叛军弓手', guard: '叛变骑士', cultist: '煽动者', wisp: '先王之魂', brute: '雇佣兵头子', shaman: '宫廷术士', golem: '攻城傀儡', warden: '叛军首领', tyrant: '篡位者' } },
    buildSkin: { locale: '边境行省' },
    gridSkin: { guardName: '叛军斥候', treasureName: '王室金库', exitName: '城堡大门', guardArt: '🛡', treasureArt: '👑', exitArt: '🏛', keyArt: '🔑' },
    places: ['市集广场', '粮仓区', '工坊街', '王座厅'],
  },
  {
    id: 'cyber', label: '赛博霓虹', hue: '#ff4fd8', desc: '义体、数据与信用点，在这座城市里都能交易。',
    cardSkin: { playerArt: '🦾', enemyNames: { slime: '数据黏团', rat: '拾荒义鼠', archer: '黑客狙击手', guard: '治安无人机', cultist: '邪教骇客', wisp: '幽灵进程', brute: '重装义体人', shaman: '网络巫毒', golem: '防暴机甲', warden: '企业猎杀者', tyrant: '主控AI' } },
    buildSkin: { locale: '底层街区' },
    gridSkin: { guardName: '巡逻警机', treasureName: '加密数据核', exitName: '黑客出口', guardArt: '🤖', treasureArt: '💾', exitArt: '🚇', keyArt: '🔐' },
    places: ['霓虹夜市', '高架层', '数据黑市', '天台'],
  },
  {
    id: 'horror', label: '午夜凶宅', hue: '#8a2be2', desc: '老宅的钟停在三点，走廊尽头有脚步声。',
    cardSkin: { playerArt: '🔦', enemyNames: { slime: '腐蚀黏液', rat: '鼠群', archer: '肖像画中的枪手', guard: '盔甲幽灵', cultist: '邪教徒', wisp: '哭泣女鬼', brute: '无头巨人', shaman: '通灵者', golem: '石像鬼', warden: '宅邸主人', tyrant: '深渊意志' } },
    buildSkin: { locale: '旧宅修缮' },
    gridSkin: { guardName: '游荡怨灵', treasureName: '被诅咒的遗物', exitName: '正门', guardArt: '👤', treasureArt: '🕯', exitArt: '🚪', keyArt: '🗝' },
    places: ['长廊', '阁楼', '地下室', '镜子厅'],
  },
  {
    id: 'campus', label: '校园风云', hue: '#4f9dde', desc: '学分、社团与考试周，也是一种生存游戏。',
    cardSkin: { playerArt: '🎒', enemyNames: { slime: '胶水史莱姆', rat: '图书馆书虫', archer: '纸飞机射手', guard: '教导主任', cultist: '学霸团', wisp: '困意幻影', brute: '体育特长生', shaman: '出题人', golem: '课桌巨人', warden: '期末监考AI', tyrant: '绩点魔神' } },
    buildSkin: { locale: '校园社团' },
    gridSkin: { guardName: '巡逻保安', treasureName: '学分证书', exitName: '校门口', guardArt: '🦺', treasureArt: '🎓', exitArt: '🏫', keyArt: '🔑' },
    places: ['教学楼', '操场', '图书馆', '食堂'],
  },
  {
    id: 'forest', label: '远古森林', hue: '#3f8f5f', desc: '树冠之上是神灵，树根之下是旧日的秘密。',
    cardSkin: { playerArt: '🏹', enemyNames: { slime: '树汁史莱姆', rat: '荆棘貂', archer: '藤蔓射手', guard: '古树人', cultist: '堕德鲁伊', wisp: '萤火之灵', brute: '巨熊', shaman: '苔藓萨满', golem: '石中树', warden: '森林之怒', tyrant: '枯萎古神' } },
    buildSkin: { locale: '林地村寨' },
    gridSkin: { guardName: '巡林者', treasureName: '古树果实', exitName: '林间空地', guardArt: '🌲', treasureArt: '🍎', exitArt: '🛖', keyArt: '🔑' },
    places: ['菌菇环', '独木桥', '鹿径', '月泉'],
  },
  {
    id: 'desert', label: '大漠商路', hue: '#d8973c', desc: '驼铃声里，水比黄金贵，谎言比水便宜。',
    cardSkin: { playerArt: '🐪', enemyNames: { slime: '流沙怪', rat: '沙鼠', archer: '沙匪弓手', guard: '石板卫士', cultist: '蛇教信徒', wisp: '海市蜃灵', brute: '沙暴巨蝎', shaman: '占卜师', golem: '法老石像', warden: '商路霸主', tyrant: '沙漠之神' } },
    buildSkin: { locale: '绿洲商站' },
    gridSkin: { guardName: '沙匪哨兵', treasureName: '法老遗宝', exitName: '商队营地', guardArt: '🦂', treasureArt: '🏺', exitArt: '⛺', keyArt: '🔑' },
    places: ['枯井', '石拱门', '沙丘背风处', '遗迹入口'],
  },
]

export const THEME_MAP = new Map(THEMES.map(t => [t.id, t]))

/** 主题化的敌人命名 */
export function enemyName(theme: Theme, archetype: EnemyArchetype): { name: string; art: string } {
  const override = archetype.tier === 'boss' ? theme.cardSkin.bossNames?.[archetype.id] : theme.cardSkin.enemyNames?.[archetype.id]
  return { name: override ?? archetype.name, art: archetype.art }
}

/* ================= 经营建筑原型池 ================= */
export interface BuildingArchetype {
  id: string
  name: string
  art: string
  text: string
  cost: { gold?: number; materials?: number }
  output: { gold?: number; food?: number; materials?: number; prosperity?: number; pop?: number }
  upkeep?: { gold?: number; food?: number }
  workers: number
  maxCount: number
}

export const BUILDING_POOL: BuildingArchetype[] = [
  { id: 'farm', name: '农田', art: '🌾', text: '每回合产出2食物', cost: { gold: 8 }, output: { food: 2 }, workers: 1, maxCount: 6 },
  { id: 'lumber', name: '伐木场', art: '🪵', text: '每回合产出2材料', cost: { gold: 10 }, output: { materials: 2 }, workers: 1, maxCount: 4 },
  { id: 'house', name: '居所', art: '🏠', text: '人口+2，每回合维护1食物', cost: { gold: 6, materials: 4 }, output: { pop: 2 }, upkeep: { food: 1 }, workers: 0, maxCount: 6 },
  { id: 'market', name: '集市', art: '🏪', text: '每回合获得4金币(需要人口)', cost: { gold: 12, materials: 2 }, output: { gold: 4 }, workers: 1, maxCount: 4 },
  { id: 'granary', name: '粮仓', art: '🏚', text: '提升食物储存上限30，保护收成', cost: { gold: 8, materials: 6 }, output: {}, workers: 0, maxCount: 2 },
  { id: 'shrine', name: '圣地', art: '⛩', text: '每回合繁荣度+2(需要人口)', cost: { gold: 20, materials: 8 }, output: { prosperity: 2 }, workers: 1, maxCount: 2 },
  { id: 'academy', name: '学院', art: '📚', text: '每回合繁荣度+1，产出1金币', cost: { gold: 16, materials: 6 }, output: { prosperity: 1, gold: 1 }, workers: 1, maxCount: 3 },
  { id: 'watchtower', name: '哨塔', art: '🗼', text: '减少灾害损失，产出1材料', cost: { gold: 10, materials: 8 }, output: { materials: 1 }, workers: 0, maxCount: 2 },
  { id: 'caravan', name: '商队驿站', art: '🐫', text: '每回合额外2金币，交易税减半', cost: { gold: 14 }, output: { gold: 2 }, workers: 1, maxCount: 2 },
  { id: 'mine', name: '矿坑', art: '⛏', text: '每回合产出3材料，维护1金币', cost: { gold: 14 }, output: { materials: 3 }, upkeep: { gold: 1 }, workers: 2, maxCount: 3 },
]

/* ================= 经营事件原型池 ================= */
export interface EventArchetype {
  id: string
  name: string
  art: string
  weight: number
  mode: 'auto' | 'choice'
  text: string
  delta?: { gold?: number; food?: number; materials?: number; prosperity?: number; pop?: number }
  options?: { label: string; text: string; cost?: Record<string, number>; delta?: Record<string, number>; riskChance?: number; riskDelta?: Record<string, number>; riskText?: string }[]
  once?: boolean
}

export const EVENT_POOL: EventArchetype[] = [
  { id: 'harvest', name: '丰收', art: '🌾', weight: 8, mode: 'auto', text: '风调雨顺，粮仓满溢。', delta: { food: 5 } },
  { id: 'merchant', name: '行商来访', art: '🛒', weight: 8, mode: 'choice', text: '一位行商愿意用低价收购你的物资。', options: [
    { label: '出售食物', text: '失去5食物，获得12金币', cost: { food: 5 }, delta: { gold: 12 } },
    { label: '出售材料', text: '失去5材料，获得14金币', cost: { materials: 5 }, delta: { gold: 14 } },
  ] },
  { id: 'storm', name: '风暴来袭', art: '⛈', weight: 7, mode: 'choice', text: '乌云压城，修整还是硬抗？', options: [
    { label: '花钱加固', text: '支付8金币，平安无事', cost: { gold: 8 } },
    { label: '硬抗', text: '70%概率损失建筑产出', riskChance: 0.7, riskDelta: { materials: -6, food: -4 }, riskText: '损失了部分物资' },
  ] },
  { id: 'migrants', name: '流民投奔', art: '🧳', weight: 7, mode: 'auto', text: '一群流民希望在定居点落脚。', delta: { pop: 2, food: -3 } },
  { id: 'festival', name: '庆典', art: '🎪', weight: 6, mode: 'choice', text: '举办庆典可以凝聚人心。', options: [
    { label: '大办庆典', text: '花费10金币，繁荣度+3', cost: { gold: 10 }, delta: { prosperity: 3 } },
    { label: '小办一下', text: '花费4金币，繁荣度+1', cost: { gold: 4 }, delta: { prosperity: 1 } },
  ] },
  { id: 'blight', name: '病害', art: '🦠', weight: 6, mode: 'auto', text: '病害在田垄间蔓延。', delta: { food: -6 } },
  { id: 'discovery', name: '意外发现', art: '💎', weight: 5, mode: 'auto', text: '工人在施工时挖到了一窖藏金。', delta: { gold: 15 } },
  { id: 'tithe', name: '上级征税', art: '📜', weight: 5, mode: 'auto', text: '上级来使收走了赋税。', delta: { gold: -10 } },
  { id: 'quest', name: '委托任务', art: '📮', weight: 5, mode: 'choice', text: '一纸委托悬赏勇敢者。', options: [
    { label: '接下委托', text: '50%概率获得繁荣度+3', riskChance: 0.5, riskDelta: { prosperity: 3 }, riskText: '任务成功，声名远扬！' },
    { label: '婉拒', text: '安然无恙' },
  ] },
  { id: 'plague', name: '疫病', art: '🧟', weight: 4, mode: 'choice', text: '疫病在人群中传播。', options: [
    { label: '隔离治疗', text: '花费12金币，保住人口', cost: { gold: 12 } },
    { label: '放任不管', text: '60%概率人口-2', riskChance: 0.6, riskDelta: { pop: -2 }, riskText: '瘟疫夺走了两条性命' },
  ] },
  { id: 'caravan_rob', name: '商队被劫', art: '🏴', weight: 4, mode: 'auto', text: '山贼劫走了货款。', delta: { gold: -8 } },
  { id: 'visitor', name: '远方的贵客', art: '🕌', weight: 4, mode: 'auto', text: '贵客赞赏了你的建设，留下厚礼。', delta: { prosperity: 2, gold: 5 } },
]

/* ================= 难度曲线 ================= */
export const DIFFICULTY_PRESETS: Record<Difficulty, {
  hpMul: number; enemyHpMul: number; enemyDmgMul: number; rewardQuality: number
  buildGold: number; buildEventHarm: number; buildTargetMul: number
  gridStamina: number; gridVision: number; gridGuards: number
}> = {
  easy:   { hpMul: 1.25, enemyHpMul: 0.85, enemyDmgMul: 0.75, rewardQuality: 1.1, buildGold: 1.3, buildEventHarm: 0.7, buildTargetMul: 0.9, gridStamina: 1.35, gridVision: 0.85, gridGuards: 0.8 },
  normal: { hpMul: 1.0,  enemyHpMul: 1.0,  enemyDmgMul: 0.85, rewardQuality: 1.0, buildGold: 1.0, buildEventHarm: 1.0, buildTargetMul: 1.55, gridStamina: 1.0,  gridVision: 1.0,  gridGuards: 1.0 },
  hard:   { hpMul: 0.8,  enemyHpMul: 1.2,  enemyDmgMul: 1.1, rewardQuality: 0.9, buildGold: 0.75, buildEventHarm: 1.3, buildTargetMul: 1.9, gridStamina: 0.8,  gridVision: 1.15, gridGuards: 1.2 },
}
