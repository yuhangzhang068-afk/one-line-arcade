/**
 * 18 套经过验证的创意配置 —— 覆盖 6 种内核、12 个主题、不同难度与特殊机制。
 * 每条都是「一句话创意」，在运行时经 parseIdea 确定性生成(固定种子)。
 */
import type { GameKind } from '../schema';

export interface IdeaPreset {
  id: string;
  idea: string;
  seed: number;
  /** 可选覆盖(用于微调预设的确定性结果) */
  overrides?: { kind?: GameKind; difficulty?: 'easy' | 'normal' | 'hard' };
  tag: string;
}

export const PRESET_IDEAS: IdeaPreset[] = [
  {
    id: 'p1',
    tag: '卡牌·献祭模式',
    seed: 1101,
    idea: '一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。',
  },
  { id: 'p2', tag: '经营·废土营地', seed: 1102, idea: '末日废土上带领幸存者建立营地，种田囤粮，撑过掠夺与饥荒。' },
  { id: 'p3', tag: '网格·深空潜行', seed: 1103, idea: '潜入太空残骸，偷走三块稀有矿芯，别被巡逻的安保无人机发现。' },
  {
    id: 'p4',
    tag: '卡牌·江湖论剑',
    seed: 1104,
    idea: '武侠江湖：以一套剑牌连战八位高手，直至武林之巅。',
    overrides: { kind: 'card' },
  },
  { id: 'p5', tag: '网格·海盗寻宝', seed: 1105, idea: '海盗孤岛寻宝，躲避巡岛卫兵的视野，找到宝藏后乘小艇撤离。' },
  { id: 'p6', tag: '经营·赛博街区', seed: 1106, idea: '经营赛博朋克底层街区的地下据点，十四天内把繁荣度做上去。' },
  {
    id: 'p7',
    tag: '卡牌·考试周',
    seed: 1107,
    idea: '校园考试周：用知识卡片击败期末监考AI，简单休闲难度。',
    overrides: { difficulty: 'easy' },
  },
  { id: 'p8', tag: '网格·午夜凶宅', seed: 1108, idea: '潜入恐怖老宅，收集四件被诅咒的遗物，从正门逃出去。' },
  { id: 'p9', tag: '经营·王国行省', seed: 1109, idea: '执掌王国边境行省：十二回合内让繁荣度达标，当心上级征税。' },
  {
    id: 'p10',
    tag: '经营·大漠商路',
    seed: 1110,
    idea: '在大漠商路经营绿洲商站，轻松休闲地做买卖。',
    overrides: { difficulty: 'easy' },
  },
  { id: 'p11', tag: '网格·远古森林', seed: 1111, idea: '深入远古森林，取回三枚古树果实，避开巡林者的视线。' },
  { id: 'p12', tag: '卡牌·末日血斗', seed: 1112, idea: '末日废墟的地下斗兽场，抽卡求生，我的武器会吸血。' },
  { id: 'p13', tag: '卡牌·骑士试炼', seed: 1113, idea: '王国骑士试炼：五层快速爬塔，每层都有强敌。' },
  {
    id: 'p14',
    tag: '经营·田园牧歌',
    seed: 1114,
    idea: '经营一座溪谷农庄，种田、赶集、盖粮仓，悠闲发展。',
    overrides: { difficulty: 'easy' },
  },
  {
    id: 'p15',
    tag: '网格·硬核潜入',
    seed: 1115,
    idea: '硬核挑战：潜入深空空间站核心区，困难模式，只许成功。',
    overrides: { difficulty: 'hard' },
  },
  {
    id: 'p16',
    tag: '节奏·赛博打歌',
    seed: 1116,
    idea: '来一场霓虹赛博音游，跟着鼓点打歌，接住所有节拍。',
    overrides: { difficulty: 'normal' },
  },
  {
    id: 'p17',
    tag: '解谜·地牢灯阵',
    seed: 1117,
    idea: '地牢深处有一座点灯解谜机关灯阵，点亮所有灯才能开门。',
    overrides: { difficulty: 'normal' },
  },
  {
    id: 'p18',
    tag: '骰子·运气赌桌',
    seed: 1118,
    idea: '在赛博赌坊来一场骰子赌局，掷骰对决，凭运气与判断取胜。',
    overrides: { difficulty: 'normal' },
  },
];
