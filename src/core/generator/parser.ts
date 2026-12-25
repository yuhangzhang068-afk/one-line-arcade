/**
 * 离线自然语言创意解析器：
 * 输入一句话 → 识别玩法类型 / 主题 / 数值 / 机制关键词 → 生成合法 GameConfig。
 * 不依赖任何网络与模型；不理解的玩法会明确说明限制并给出最接近的受支持方案。
 */
import type { Difficulty, GameKind, GameConfig, PerkId } from '../schema';
import { validateGameConfig } from '../schema';
import { pickVariant } from '../variants';
import { THEMES } from '../themes';
import {
  buildCardConfig,
  buildBuildConfig,
  buildGridConfig,
  buildDiceConfig,
  buildRhythmConfig,
  buildPuzzleConfig,
} from './builders';

/* ---------------- 关键词表 ---------------- */
const KIND_KEYWORDS: Record<GameKind, [string, number][]> = {
  card: [
    ['卡牌', 5],
    ['牌组', 4],
    ['抽卡', 4],
    ['抽牌', 5],
    ['出牌', 4],
    ['爬塔', 4],
    ['构筑', 3],
    ['卡', 3],
    ['牌', 2],
    ['回合制战斗', 3],
    ['战斗', 2],
    ['武器', 2],
    ['装备', 1],
    ['首领', 2],
    ['boss', 2],
    ['敌人', 1],
    ['攻防', 2],
    ['技能', 1],
    ['连击', 2],
    ['对决', 2],
    ['试炼', 2],
  ],
  build: [
    ['经营', 5],
    ['种田', 4],
    ['建造', 4],
    ['建设', 4],
    ['殖民地', 4],
    ['农场', 3],
    ['城市', 3],
    ['村庄', 3],
    ['贸易', 3],
    ['商队', 3],
    ['发展', 3],
    ['繁荣', 3],
    ['资源管理', 3],
    ['人口', 2],
    ['交易', 2],
    ['集市', 2],
    ['税收', 2],
    ['囤', 1],
    ['庄园', 3],
    ['定居', 3],
    ['基地', 2],
  ],
  dice: [
    ['骰子', 5],
    ['掷骰', 5],
    ['摇骰', 5],
    ['骰', 4],
    ['赌桌', 4],
    ['赌博', 4],
    ['摇点', 4],
    ['点数', 4],
    ['运气', 3],
    ['赌坊', 4],
    ['对决', 2],
    ['dice', 4],
  ],
  grid: [
    ['潜行', 5],
    ['潜入', 5],
    ['越狱', 5],
    ['偷', 4],
    ['窃取', 4],
    ['巡逻', 4],
    ['迷宫', 4],
    ['地牢', 3],
    ['地下城', 3],
    ['躲避', 3],
    ['守卫', 3],
    ['保安', 3],
    ['监控', 3],
    ['隐形', 3],
    ['探索', 3],
    ['撤离', 4],
    ['暗影', 2],
    ['夜袭', 3],
    ['密室', 3],
    ['宝藏', 2],
    ['地图', 1],
    ['视线', 3],
    ['取回', 3],
    ['避开', 3],
    ['潜逃', 4],
    ['逃脱', 3],
    ['哨兵', 3],
    ['无人机', 2],
  ],
  rhythm: [
    ['节奏', 6],
    ['音游', 6],
    ['节拍', 5],
    ['音乐', 4],
    ['打歌', 5],
    ['跳舞机', 5],
    ['鼓点', 4],
    ['旋律', 3],
    ['rhythm', 5],
  ],
  puzzle: [
    ['解谜', 6],
    ['点灯', 6],
    ['灯阵', 6],
    ['拼图', 5],
    ['机关', 4],
    ['谜题', 5],
    ['推箱子', 4],
    ['华容道', 4],
    ['数独', 4],
    ['puzzle', 5],
  ],
};

const THEME_KEYWORDS: [string, string[]][] = [
  ['dungeon', ['地下城', '地牢', '地穴', '魔物', '深渊', '魔王', '爬塔', '迷宫', '墓穴', 'dungeon']],
  ['space', ['太空', '星际', '宇宙', '飞船', '残骸', '空间站', '星球', '外星', '宇航', 'space']],
  ['pirate', ['海盗', '海岛', '宝藏', '航海', '水手', '藏宝', '孤岛', '帆船', 'pirate']],
  ['wuxia', ['武侠', '江湖', '剑客', '门派', '侠客', '武林', '客栈', '镖局', '内力']],
  ['apocalypse', ['末日', '废土', '丧尸', '辐射', '幸存者', '避难所', '灾变', '病毒', 'apocalypse']],
  ['farm', ['农场', '田园', '种田', '庄稼', '丰收', '农田', '牧歌', '牧场', '面包', '面包店', '烘焙', '村庄']],
  ['kingdom', ['王国', '城堡', '国王', '帝国', '王座', '领地', '骑士', '行省', '王室', '中世纪', '酒馆', '商队']],
  ['cyber', ['赛博', '黑客', '霓虹', '机器人', '义体', '机械', 'ai', '人工智能', '数据', '网络']],
  ['horror', ['恐怖', '鬼屋', '诅咒', '凶宅', '怨灵', '午夜', '幽灵', '惊魂']],
  ['campus', ['校园', '考试', '学校', '社团', '学分', '大学', '课堂', '同学']],
  ['forest', ['森林', '精灵', '远古', '丛林', '树林', '自然', '德鲁伊', '古树']],
  ['desert', ['沙漠', '大漠', '商路', '绿洲', '驼队', '法老', '金字塔', '流沙']],
];

/** 明确不支持的玩法 → 最接近的受支持方案 */
const UNSUPPORTED_GENRES: [string, string[], GameKind, string][] = [
  [
    '射击/动作',
    ['射击', '枪战', 'fps', '动作游戏', '跑酷', '格斗', '砍杀', '弹幕'],
    'card',
    '即时动作与弹幕无法在回合制内核中还原。已为你转化为策略卡牌战斗：一样的火拼快感，靠出牌顺序与资源规划取胜。',
  ],
  [
    '塔防',
    ['塔防', '守塔', ' waves', 'wave'],
    'build',
    '塔防需要实时布阵。已转化为经营策略：把「防线」变成建筑与人口运营，用资源抵挡一波波危机事件。',
  ],
  [
    '即时战略',
    ['rts', '即时战略', '星际争霸'],
    'build',
    'RTS 需要实时操作。已转化为回合制经营策略：保留扩张、资源与对抗压力。',
  ],
  [
    '竞速',
    ['赛车', '竞速', '跑圈', '漂移'],
    'grid',
    '竞速玩法需要实时物理。已转化为网格探索：在有限的体力预算下规划最短路线，一样分秒必争。',
  ],
  [
    '多人对战',
    ['联机', '多人', '对战平台', 'pvp', '双人'],
    'card',
    '本平台为单机离线运行。已将对抗压力转化为具有不同策略的敌人 AI。',
  ],
  [
    '养成/文字',
    ['养成', '文字冒险', '视觉小说', 'galgame'],
    'build',
    '纯剧情文字玩法不在本平台范围。已转化为经营策略：用事件与抉择推动你的故事。',
  ],
];

const CN_NUM: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

/** 解析中文/阿拉伯数字 */
function parseCnNumber(s: string): number {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (s.length === 1) return CN_NUM[s] ?? 0;
  if (s.startsWith('十')) return 10 + (CN_NUM[s[1]] ?? 0);
  if (s.endsWith('十')) return (CN_NUM[s[0]] ?? 1) * 10;
  if (s.includes('十')) {
    const [a, b] = s.split('十');
    return (CN_NUM[a] ?? 1) * 10 + (CN_NUM[b] ?? 0);
  }
  return CN_NUM[s[0]] ?? 0;
}

export interface ParseOverrides {
  kind?: GameKind;
  themeId?: string;
  difficulty?: Difficulty;
  seed?: number;
  floors?: number;
  turns?: number;
  treasures?: number;
  sacrificePerFloor?: boolean;
  perk?: PerkId | null;
  title?: string;
  variant?: string;
}

export interface ParseResult {
  config: GameConfig;
  notes: string[];
  unsupported: string[];
  confidence: number;
  detectedKind: GameKind;
  detectedTheme: string;
  detectedDifficulty: Difficulty;
  detected: {
    floors?: number;
    turns?: number;
    treasures?: number;
    sacrifice?: boolean;
    perk?: PerkId;
  };
}

export function parseIdea(input: string, overrides: ParseOverrides = {}, seedBase?: number, attempt = 0): ParseResult {
  // 与 schema 的 parsedFrom 上限一致：超长输入截断到 500 字，避免回退路径无限递归
  const rawInput = input.slice(0, 500);
  const text = rawInput.trim().toLowerCase();
  const notes: string[] = [];
  const unsupported: string[] = [];
  const rawSeed = overrides.seed ?? seedBase ?? Math.floor(Math.random() * 2147483647);
  const seed = Number.isFinite(rawSeed)
    ? Math.abs(Math.trunc(rawSeed)) % 2147483648
    : Math.floor(Math.random() * 2147483647);

  /* 1. 玩法类型识别 */
  const kinds = Object.keys(KIND_KEYWORDS) as GameKind[];
  const kindScores = Object.fromEntries(kinds.map((k) => [k, 0])) as Record<GameKind, number>;
  for (const kind of kinds) {
    for (const [kw, w] of KIND_KEYWORDS[kind]) {
      if (text.includes(kw)) kindScores[kind] += w;
    }
  }
  // 「失去X获得Y」是卡牌构筑的经典表达
  const sacrificePhrase = /(失去|牺牲|舍弃|献祭|代价).{0,8}(能力|记忆|一件|技能)|永久失去/.test(input);
  if (sacrificePhrase) kindScores.card += 4;
  // 明确不支持的玩法
  for (const [label, kws, nearest, why] of UNSUPPORTED_GENRES) {
    if (kws.some((k) => text.includes(k))) {
      unsupported.push(`检测到「${label}」玩法：${why}`);
      kindScores[nearest] += 2;
      break;
    }
  }
  let detectedKind: GameKind = overrides.kind ?? 'card';
  if (!overrides.kind) {
    const best = (Object.entries(kindScores) as [GameKind, number][]).sort((a, b) => b[1] - a[1])[0];
    // 认不出时给最容易上手的一种
    detectedKind = best[1] > 0 ? best[0] : 'build';
    if (best[1] === 0) notes.push('没有识别到明确的玩法关键词，默认开一局「九宫格小镇」。你可以在下方手动切换类型。');
  }

  /* 2. 主题识别 */
  let detectedTheme = overrides.themeId ?? '';
  if (!overrides.themeId) {
    const themeScores = THEME_KEYWORDS.map(
      ([id, kws]) => [id, kws.reduce((s, k) => s + (text.includes(k) ? 1 : 0), 0)] as const
    ).sort((a, b) => b[1] - a[1]);
    if (themeScores[0][1] > 0) detectedTheme = themeScores[0][0];
    else {
      // 没有题材关键词时不再永远落回「幽暗地城」：按输入文本哈希稳定地选一个非地城主题（同种子可复现）。
      const pool = THEMES.filter((t) => t.id !== 'dungeon');
      let h = 0;
      for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) >>> 0;
      const pick = pool[h % pool.length];
      detectedTheme = pick.id;
      notes.push(`没有识别到明确的题材，按输入为你挑了「${pick.label}」；可在下方手动换题材。`);
    }
  }

  /* 3. 难度 */
  let detectedDifficulty: Difficulty = overrides.difficulty ?? 'normal';
  if (!overrides.difficulty) {
    if (/(简单|休闲|轻松|入门|easy)/.test(text)) detectedDifficulty = 'easy';
    else if (/(困难|地狱|硬核|极限|挑战|hard)/.test(text)) detectedDifficulty = 'hard';
  }

  /* 4. 数值抽取 */
  const detected: ParseResult['detected'] = {};
  const floorMatch = input.match(/([0-9一二两三四五六七八九十]+)\s*(层|关|楼)/);
  if (floorMatch && detectedKind === 'card') {
    const n = parseCnNumber(floorMatch[1]);
    if (n >= 3 && n <= 9) {
      detected.floors = n;
      notes.push(`识别到 ${n} 层结构。`);
    } else if (n > 9) {
      detected.floors = 9;
      unsupported.push(`「${n} 层」超出单局体量(上限9层)，已调整为 9 层。`);
    }
  }
  const turnMatch = input.match(/([0-9一二两三四五六七八九十]+)\s*(回合|天|年|周|个季度)/);
  if (turnMatch && detectedKind === 'build') {
    const n = parseCnNumber(turnMatch[1]);
    if (n >= 8 && n <= 24) {
      detected.turns = n;
      notes.push(`目标期限设为 ${n} 回合。`);
    } else if (n > 24) {
      detected.turns = 24;
      unsupported.push(`「${n} 回合」超出单局时长(上限24)，已调整为 24。`);
    } else {
      detected.turns = 8 + Math.floor(n);
    }
  }
  const treMatch = input.match(
    /([0-9一二两三四五六七八九十]+)\s*(件|个|枚|块)?\s*(宝物|宝藏|遗物|秘籍|矿芯|金箱|宝石|圣物|赃物)/
  );
  if (treMatch && detectedKind === 'grid') {
    const n = parseCnNumber(treMatch[1]);
    detected.treasures = Math.max(1, Math.min(5, n));
    notes.push(`需要收集 ${detected.treasures} 件宝物。`);
  }

  /* 5. 特殊机制 */
  if (overrides.sacrificePerFloor !== undefined) detected.sacrifice = overrides.sacrificePerFloor;
  else if (sacrificePhrase) {
    detected.sacrifice = true;
    if (detectedKind === 'card')
      notes.push('「永久失去能力换取武器」→ 启用「献祭模式」：每层战斗胜利后拿新牌必须弃掉一张旧牌。');
  }
  const perks: [RegExp, PerkId, string][] = [
    [/(吸血|饮血|汲取)/, 'lifesteal', '吸血 → 特性【饮血】：击倒敌人回复 3 点生命'],
    [/(荆棘|反伤|刺甲)/, 'thorns', '荆棘 → 特性【荆棘】：被攻击时反噬 3 点伤害'],
    [/(狂暴|暴怒|嗜血)/, 'berserk', '狂暴 → 特性【狂战】：生命低于一半时力量+2'],
    [/(再生|恢复|回春|治疗)/, 'regen', '再生 → 特性【回息】：每回合开始回复 1 点生命'],
    [/(铁壁|护盾|坚守|铜墙)/, 'fortify', '护盾 → 特性【堡垒】：每回合开始获得 3 点格挡'],
    [/(智慧|博学|洞察|学霸)/, 'insight', '智慧 → 特性【洞察】：每回合多抽 1 张牌'],
  ];
  if (overrides.perk !== undefined && overrides.perk !== null) detected.perk = overrides.perk;
  else if (overrides.perk === undefined) {
    for (const [re, perk, note] of perks) {
      if (re.test(text) && detectedKind === 'card') {
        detected.perk = perk;
        notes.push(note);
        break;
      }
    }
  }

  /* 6. 生成配置 */
  const genOpts = {
    seed,
    themeId: detectedTheme,
    difficulty: detectedDifficulty,
    parsedFrom: rawInput.trim(),
    floors: overrides.floors ?? detected.floors,
    turns: overrides.turns ?? detected.turns,
    treasures: overrides.treasures ?? detected.treasures,
    sacrificePerFloor: detected.sacrifice,
    perk: detected.perk,
    title: overrides.title,
    variant: overrides.variant ?? pickVariant(detectedKind, rawInput.trim()),
  };
  let config: GameConfig;
  if (detectedKind === 'card') config = buildCardConfig(genOpts);
  else if (detectedKind === 'build') config = buildBuildConfig(genOpts);
  else if (detectedKind === 'grid') config = buildGridConfig(genOpts);
  else if (detectedKind === 'rhythm') config = buildRhythmConfig(genOpts);
  else if (detectedKind === 'puzzle') config = buildPuzzleConfig(genOpts);
  else config = buildDiceConfig(genOpts);

  // 保险：万一生成器产出了非法配置(内容池改动导致)，回退到默认参数重生成
  // 超长输入按关键词识别仍可能带上非法参数，回退时清空所有可选覆盖且只重试一次
  let v = validateGameConfig(config);
  if (!v.ok) {
    if (attempt > 0) throw new Error(`配置生成失败: ${v.errors.join('; ')}`);
    config = parseIdea(
      rawInput,
      {
        ...overrides,
        floors: undefined,
        turns: undefined,
        treasures: undefined,
        sacrificePerFloor: undefined,
        perk: undefined,
        difficulty: undefined,
        themeId: undefined,
        kind: undefined,
        title: undefined,
        variant: undefined,
        seed: undefined,
      },
      seed,
      attempt + 1
    ).config;
    v = validateGameConfig(config);
    if (!v.ok) throw new Error(`配置生成失败: ${v.errors.join('; ')}`);
  }

  const signalCount =
    (detectedKind ? 1 : 0) +
    (overrides.themeId || THEME_KEYWORDS.some(([, kws]) => kws.some((k) => text.includes(k))) ? 1 : 0) +
    notes.length;
  const confidence = Math.min(1, 0.35 + signalCount * 0.18);

  return { config, notes, unsupported, confidence, detectedKind, detectedTheme, detectedDifficulty, detected };
}
