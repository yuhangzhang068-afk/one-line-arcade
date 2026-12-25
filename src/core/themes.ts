import type { Difficulty } from './schema';
/** 主题词库：8 个主题的命名、配色与氛围词。从 content.ts 拆出以满足单文件 500 行门禁。 */
/* ================= 主题词库 ================= */
export interface Theme {
  id: string;
  label: string;
  /** 各内核的氛围描述 */
  desc: string;
  hue: string;
  /** 卡牌内核：敌人名字替换 & 玩家称谓 & 符号 */
  cardSkin: { playerArt: string; enemyNames?: Record<string, string>; bossNames?: Record<string, string> };
  /** 经营内核：建筑/事件皮肤与货币称呼 */
  buildSkin: { locale: string; buildingNames?: Record<string, string>; eventNames?: Record<string, string> };
  /** 网格内核：守卫与瓦片文案 */
  gridSkin: {
    guardName: string;
    treasureName: string;
    exitName: string;
    guardArt: string;
    treasureArt: string;
    exitArt: string;
    keyArt: string;
  };
  /** 抽奖用的地点名词(用于文案) */
  places: string[];
}

export const THEMES: Theme[] = [
  {
    id: 'dungeon',
    label: '幽暗地城',
    hue: '#c27a3a',
    desc: '潮湿的石阶通往深渊，魔物在黑暗中窸窣。',
    cardSkin: { playerArt: 'mage' },
    buildSkin: { locale: '地下集市' },
    gridSkin: {
      guardName: '傀儡守卫',
      treasureName: '遗迹宝藏',
      exitName: '出口石门',
      guardArt: 'golm',
      treasureArt: 'gem',
      exitArt: 'door',
      keyArt: 'key',
    },
    places: ['苔藓回廊', '滴水大厅', '骨堆甬道', '暗河栈桥'],
  },
  {
    id: 'space',
    label: '深空残骸',
    hue: '#3ec6ff',
    desc: '废弃飞船在星海漂流，故障的安保系统仍在巡逻。',
    cardSkin: {
      playerArt: 'astr',
      enemyNames: {
        slime: '腐蚀黏菌',
        rat: '变异鼠群',
        archer: '哨戒炮塔',
        guard: '安保机甲',
        cultist: '失控核心',
        wisp: '电离幽光',
        brute: '掠夺者机兵',
        shaman: '故障AI',
        golem: '重型泰坦',
        warden: '旗舰主脑',
        tyrant: '歼星者',
      },
    },
    buildSkin: { locale: '轨道殖民地' },
    gridSkin: {
      guardName: '安保无人机',
      treasureName: '稀有矿芯',
      exitName: '逃生舱',
      guardArt: 'trac',
      treasureArt: 'batt',
      exitArt: 'pod',
      keyArt: 'key',
    },
    places: ['冷却舱段', '货仓走廊', '引擎井', '观星穹顶'],
  },
  {
    id: 'pirate',
    label: '海盗群岛',
    hue: '#f0a35e',
    desc: '咸腥的海风里，藏宝图与弯刀同样重要。',
    cardSkin: {
      playerArt: 'pirt',
      enemyNames: {
        slime: '礁石水母',
        rat: '船鼠',
        archer: '火枪手',
        guard: '登船水鬼',
        cultist: '海巫',
        wisp: '溺亡者',
        brute: '巨汉大副',
        shaman: '风暴祭司',
        golem: '珊瑚魔像',
        warden: '黑帆船长',
        tyrant: '北海妖王',
      },
    },
    buildSkin: { locale: '走私港' },
    gridSkin: {
      guardName: '巡岛卫兵',
      treasureName: '沉船金箱',
      exitName: '小艇',
      guardArt: 'bird',
      treasureArt: 'gold',
      exitArt: 'boat',
      keyArt: 'key',
    },
    places: ['白沙滩', '棕榈林', '礁石滩', '藏宝洞'],
  },
  {
    id: 'wuxia',
    label: '江湖夜雨',
    hue: '#e05c5c',
    desc: '刀光剑影，恩怨情仇，客栈的灯还亮着。',
    cardSkin: {
      playerArt: 'ninj',
      enemyNames: {
        slime: '毒虫',
        rat: '暗桩',
        archer: '弓手',
        guard: '刀客',
        cultist: '邪派弟子',
        wisp: '阴魂',
        brute: '金钟罩武僧',
        shaman: '蛊师',
        golem: '铁甲力士',
        warden: '魔教护法',
        tyrant: '武林盟主',
      },
    },
    buildSkin: { locale: '镖局产业' },
    gridSkin: {
      guardName: '巡夜更夫',
      treasureName: '秘籍残卷',
      exitName: '后院角门',
      guardArt: 'lant',
      treasureArt: 'book',
      exitArt: 'tori',
      keyArt: 'key',
    },
    places: ['听雨楼', '竹林小径', '藏剑阁', '渡口'],
  },
  {
    id: 'apocalypse',
    label: '废土末日',
    hue: '#9aa05a',
    desc: '辐射尘落定后的世界，每一罐食物都是命。',
    cardSkin: {
      playerArt: 'boot',
      enemyNames: {
        slime: '变异苔藓',
        rat: '辐射鼠',
        archer: '狙击拾荒者',
        guard: '废土战车',
        cultist: '辐射信徒',
        wisp: '毒雾幽灵',
        brute: '重装掠夺者',
        shaman: '酸沼萨满',
        golem: '装甲巨兽',
        warden: '避难所AI',
        tyrant: '变种暴君',
      },
    },
    buildSkin: { locale: '幸存者营地' },
    gridSkin: {
      guardName: '狂徒',
      treasureName: '补给箱',
      exitName: '避难所入口',
      guardArt: 'dog',
      treasureArt: 'jar',
      exitArt: 'hole',
      keyArt: 'key',
    },
    places: ['加油站废墟', '高架桥下', '超市残骸', '净水站'],
  },
  {
    id: 'farm',
    label: '田园牧歌',
    hue: '#6fbf5e',
    desc: '春种一粒粟，秋收万颗子，但也别错过集市的好价钱。',
    cardSkin: {
      playerArt: 'farm',
      enemyNames: {
        slime: '害虫群',
        rat: '田鼠',
        archer: '偷粮鸦',
        guard: '看门鹅',
        cultist: '债务催收员',
        wisp: '田间精怪',
        brute: '野猪',
        shaman: '旱魃',
        golem: '稻草巨人',
        warden: '贪婪地主',
        tyrant: '蝗灾之母',
      },
    },
    buildSkin: { locale: '溪谷农庄' },
    gridSkin: {
      guardName: '巡田人',
      treasureName: '丰收祭品',
      exitName: '村口',
      guardArt: 'trac',
      treasureArt: 'appl',
      exitArt: 'hut',
      keyArt: 'key',
    },
    places: ['向阳坡田', '果树林', '灌溉渠', '谷仓'],
  },
  {
    id: 'kingdom',
    label: '王国纪元',
    hue: '#c9a227',
    desc: '税收、粮仓与人心，比城堡的城墙更重要。',
    cardSkin: {
      playerArt: 'cast',
      enemyNames: {
        slime: '沼泽史莱姆',
        rat: '地窖鼠',
        archer: '叛军弓手',
        guard: '叛变骑士',
        cultist: '煽动者',
        wisp: '先王之魂',
        brute: '雇佣兵头子',
        shaman: '宫廷术士',
        golem: '攻城傀儡',
        warden: '叛军首领',
        tyrant: '篡位者',
      },
    },
    buildSkin: { locale: '边境行省' },
    gridSkin: {
      guardName: '叛军斥候',
      treasureName: '王室金库',
      exitName: '城堡大门',
      guardArt: 'shld',
      treasureArt: 'crwn',
      exitArt: 'cast',
      keyArt: 'key',
    },
    places: ['市集广场', '粮仓区', '工坊街', '王座厅'],
  },
  {
    id: 'cyber',
    label: '赛博霓虹',
    hue: '#d95a3a',
    desc: '义体、数据与信用点，在这座城市里都能交易。',
    cardSkin: {
      playerArt: 'armr',
      enemyNames: {
        slime: '数据黏团',
        rat: '拾荒义鼠',
        archer: '黑客狙击手',
        guard: '治安无人机',
        cultist: '邪教骇客',
        wisp: '幽灵进程',
        brute: '重装义体人',
        shaman: '网络巫毒',
        golem: '防暴机甲',
        warden: '企业猎杀者',
        tyrant: '主控AI',
      },
    },
    buildSkin: { locale: '底层街区' },
    gridSkin: {
      guardName: '巡逻警机',
      treasureName: '加密数据核',
      exitName: '黑客出口',
      guardArt: 'robt',
      treasureArt: 'disk',
      exitArt: 'subw',
      keyArt: 'lock',
    },
    places: ['霓虹夜市', '高架层', '数据黑市', '天台'],
  },
  {
    id: 'horror',
    label: '午夜凶宅',
    hue: '#8a6a4a',
    desc: '老宅的钟停在三点，走廊尽头有脚步声。',
    cardSkin: {
      playerArt: 'lant',
      enemyNames: {
        slime: '腐蚀黏液',
        rat: '鼠群',
        archer: '肖像画中的枪手',
        guard: '盔甲幽灵',
        cultist: '邪教徒',
        wisp: '哭泣女鬼',
        brute: '无头巨人',
        shaman: '通灵者',
        golem: '石像鬼',
        warden: '宅邸主人',
        tyrant: '深渊意志',
      },
    },
    buildSkin: { locale: '旧宅修缮' },
    gridSkin: {
      guardName: '游荡怨灵',
      treasureName: '被诅咒的遗物',
      exitName: '正门',
      guardArt: 'gost',
      treasureArt: 'cndl',
      exitArt: 'door',
      keyArt: 'key',
    },
    places: ['长廊', '阁楼', '地下室', '镜子厅'],
  },
  {
    id: 'campus',
    label: '校园风云',
    hue: '#c98a3a',
    desc: '学分、社团与考试周，也是一种生存游戏。',
    cardSkin: {
      playerArt: 'pack',
      enemyNames: {
        slime: '胶水史莱姆',
        rat: '图书馆书虫',
        archer: '纸飞机射手',
        guard: '教导主任',
        cultist: '学霸团',
        wisp: '困意幻影',
        brute: '体育特长生',
        shaman: '出题人',
        golem: '课桌巨人',
        warden: '期末监考AI',
        tyrant: '绩点魔神',
      },
    },
    buildSkin: { locale: '校园社团' },
    gridSkin: {
      guardName: '巡逻保安',
      treasureName: '学分证书',
      exitName: '校门口',
      guardArt: 'vest',
      treasureArt: 'cap',
      exitArt: 'schl',
      keyArt: 'key',
    },
    places: ['教学楼', '操场', '图书馆', '食堂'],
  },
  {
    id: 'forest',
    label: '远古森林',
    hue: '#3f8f5f',
    desc: '树冠之上是神灵，树根之下是旧日的秘密。',
    cardSkin: {
      playerArt: 'bow',
      enemyNames: {
        slime: '树汁史莱姆',
        rat: '荆棘貂',
        archer: '藤蔓射手',
        guard: '古树人',
        cultist: '堕德鲁伊',
        wisp: '萤火之灵',
        brute: '巨熊',
        shaman: '苔藓萨满',
        golem: '石中树',
        warden: '森林之怒',
        tyrant: '枯萎古神',
      },
    },
    buildSkin: { locale: '林地村寨' },
    gridSkin: {
      guardName: '巡林者',
      treasureName: '古树果实',
      exitName: '林间空地',
      guardArt: 'tree',
      treasureArt: 'appl',
      exitArt: 'hut',
      keyArt: 'key',
    },
    places: ['菌菇环', '独木桥', '鹿径', '月泉'],
  },
  {
    id: 'desert',
    label: '大漠商路',
    hue: '#d8973c',
    desc: '驼铃声里，水比黄金贵，谎言比水便宜。',
    cardSkin: {
      playerArt: 'caml',
      enemyNames: {
        slime: '流沙怪',
        rat: '沙鼠',
        archer: '沙匪弓手',
        guard: '石板卫士',
        cultist: '蛇教信徒',
        wisp: '海市蜃灵',
        brute: '沙暴巨蝎',
        shaman: '占卜师',
        golem: '法老石像',
        warden: '商路霸主',
        tyrant: '沙漠之神',
      },
    },
    buildSkin: { locale: '绿洲商站' },
    gridSkin: {
      guardName: '沙匪哨兵',
      treasureName: '法老遗宝',
      exitName: '商队营地',
      guardArt: 'scrp',
      treasureArt: 'jar',
      exitArt: 'tent',
      keyArt: 'key',
    },
    places: ['枯井', '石拱门', '沙丘背风处', '遗迹入口'],
  },
];

export const THEME_MAP = new Map(THEMES.map((t) => [t.id, t]));

/* ================= 难度曲线 ================= */
export const DIFFICULTY_PRESETS: Record<
  Difficulty,
  {
    hpMul: number;
    enemyHpMul: number;
    enemyDmgMul: number;
    rewardQuality: number;
    buildGold: number;
    buildEventHarm: number;
    buildTargetMul: number;
    gridStamina: number;
    gridVision: number;
    gridGuards: number;
  }
> = {
  easy: {
    hpMul: 1.25,
    enemyHpMul: 0.85,
    enemyDmgMul: 0.75,
    rewardQuality: 1.1,
    buildGold: 1.3,
    buildEventHarm: 0.7,
    buildTargetMul: 0.9,
    gridStamina: 1.35,
    gridVision: 0.85,
    gridGuards: 0.8,
  },
  normal: {
    hpMul: 1.0,
    enemyHpMul: 1.0,
    enemyDmgMul: 0.85,
    rewardQuality: 1.0,
    buildGold: 1.0,
    buildEventHarm: 1.0,
    buildTargetMul: 1.55,
    gridStamina: 1.0,
    gridVision: 1.0,
    gridGuards: 1.0,
  },
  hard: {
    hpMul: 0.8,
    enemyHpMul: 1.2,
    enemyDmgMul: 1.1,
    rewardQuality: 0.9,
    buildGold: 0.75,
    buildEventHarm: 1.3,
    buildTargetMul: 1.9,
    gridStamina: 0.8,
    gridVision: 1.15,
    gridGuards: 1.2,
  },
};
/** 主题化的敌人命名 */
export function enemyName(
  theme: Theme,
  archetype: { tier: string; id: string; name: string; art: string }
): { name: string; art: string } {
  const override =
    archetype.tier === 'boss' ? theme.cardSkin.bossNames?.[archetype.id] : theme.cardSkin.enemyNames?.[archetype.id];
  return { name: override ?? archetype.name, art: archetype.art };
}
