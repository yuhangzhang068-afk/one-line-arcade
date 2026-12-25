/**
 * 文案语法适配层：标题 / 卖点 / 描述由 tracery-grammar（Tracery 的 JS 移植，ISC）语法展开，
 * 随机源绑定到项目种子 Rng —— 同一 (句子, 种子) 文案可复现，换种子文案随之变化。
 * 语法符号里的变量由各 builder 传入（层数、目标、BPM 等），主题词由 Theme 提供。
 */
import tracery from 'tracery-grammar';
import { Rng } from '../rng';
import type { Theme } from '../themes';
import type { GameKind } from '../schema';

type VarValue = string | string[];
type Vars = Record<string, VarValue>;

interface GrammarSpec {
  title: string[];
  tagline: string[];
  desc: string[];
  /** 额外语法符号，例如 card 的 #cardTitle# 词表 */
  [extra: string]: string[];
}

const GRAMMARS: Record<GameKind, GrammarSpec> = {
  card: {
    title: ['#theme#·#cardTitle#'],
    cardTitle: ['试炼之路', '腐化回廊', '遗誓阶梯', '黑潮牌局', '荆棘王座', '残灯塔楼'],
    tagline: ['#floors# 层试炼，斩落深渊之主', '#floors# 层高塔，一路构筑到首领', '攀登 #floors# 层，用牌组杀穿到底'],
    desc: [
      '#themeDesc# 你将自底层向上攀登 #floors# 层，在#place#不断构筑自己的牌组，最终击败守关的首领。',
      '#themeDesc# #floors# 层高塔横在眼前：一路选牌、删牌、强化，在#place#尽头与首领决战。',
      '#themeDesc# 从底层杀上 #floors# 层，每一场战斗都会让手里的牌组更锋利。',
    ],
  },
  build: {
    title: ['#theme#·#locale#', '#theme#·#locale#兴衰记', '#theme#·#locale#账本', '#theme#·#locale#春秋'],
    tagline: ['#turns# 天盖满一条街，人气冲到 #target#', '九块地怎么摆，#locale#的人气才能到 #target#'],
    desc: [
      '#themeDesc# 你有九块地和 #turns# 天：每天挑一个建筑摆进#locale#，邻居搭得好就加人气，达到 #target# 算成功。',
      '#themeDesc# 接手#locale#：三选一、摆进九宫格，住挨商、住挨乐最旺，赶上集市日翻倍，目标人气 #target#。',
    ],
  },
  grid: {
    title: [
      '#theme#·暗影行动',
      '#theme#·夜行潜入',
      '#theme#·无声取证',
      '#theme#·暗巷突入',
      '#theme#·雨夜窃宝',
      '#theme#·禁区取宝',
    ],
    tagline: [
      '取回 #treasures# 件#treasure#，从#exit#撤离',
      '绕开#guard#的视线，带走 #treasures# 件#treasure#',
      '潜入#place#窃出 #treasures# 件#treasure#，在#exit#脱身',
      '带着 #treasures# 件#treasure# 摸到#exit#，别惊动#guard#',
    ],
    desc: [
      '#themeDesc# 潜入#place#，避开#guard#的视野，收集#treasure#后从#exit#撤离。体力有限，每一步都要计划。',
      '#themeDesc# 你摸进#place#：避开#guard#的巡逻视线，凑齐 #treasures# 件#treasure#，再从#exit#悄悄离开。',
      '#themeDesc# #place#的夜色正好行动——借着掩体躲开#guard#，把#treasure#带出#exit#。',
    ],
  },
  dice: {
    title: ['#theme#·骰子对决', '#theme#·命运赌桌', '#theme#·点数之争', '#theme#·骰影赌局'],
    tagline: [
      '#rounds# 轮骰子对决，击倒#enemy#',
      '#rounds# 轮掷骰攻防，把#enemy#的生命清零',
      '#sides# 面骰定胜负，#rounds# 轮内击倒#enemy#',
    ],
    desc: [
      '#themeDesc# 你在#locale#的牌桌上与#enemy#掷骰对决：每轮选择强攻或守备，在 #rounds# 轮内把对手生命削到 0。',
      '#themeDesc# #locale#里摆开赌桌，你和#enemy#各掷 #sides# 面骰：攻守之间拿捏节奏，#rounds# 轮内放倒对手。',
      '#themeDesc# 与#enemy#对坐赌桌：每一轮先看点数，再决定强攻、守备还是蓄力，#rounds# 轮内分高下。',
    ],
  },
  rhythm: {
    title: ['#theme#·节拍舞台', '#theme#·霓虹节拍', '#theme#·鼓点擂台', '#theme#·星拍舞台'],
    tagline: [
      '#bpm# BPM · #lanes# 轨 · #notes# 个音符',
      '跟着 #bpm# BPM 敲击 #lanes# 条轨道',
      '#lanes# 轨下落音符 · #bpm# BPM · 命中率需达 #target#%',
    ],
    desc: [
      '#themeDesc# 你站上#locale#的舞台，跟着 #bpm# BPM 的鼓点敲击 #lanes# 条轨道：按 D/F/J/K（或屏幕轨道）接住下落的音符，保持连击并把命中率维持在 #target#% 以上。',
      '#themeDesc# #locale#的灯光亮起：音符沿 #lanes# 条轨道落下，踩准 #bpm# BPM 的拍子，把命中率守在 #target#% 以上。',
      '#themeDesc# 在#place#搭起临时舞台——跟着 #bpm# BPM 的节奏敲键，别漏掉任何一个音符，命中率要过 #target#%。',
    ],
  },
  puzzle: {
    title: ['#theme#·点灯解谜', '#theme#·灯阵机关', '#theme#·明灭灯阵', '#theme#·灯火回廊'],
    tagline: [
      '#size#×#size# 灯阵，#moves# 次点击内点亮全部灯火',
      '#size#×#size# 点灯机关 · 最多 #moves# 次点击',
      '点亮 #size#×#size# 灯阵，#moves# 次点击以内',
    ],
    desc: [
      '#themeDesc# 你闯入#locale#深处的机关房：每点一盏灯，它和上下左右都会翻转。用不超过 #moves# 次点击让整片 #size#×#size# 灯阵全亮，即可打开出口。',
      '#themeDesc# #place#的尽头藏着一座 #size#×#size# 灯阵机关：每点一盏灯，相邻四格一起翻转，在 #moves# 次点击内全亮才能脱身。',
      '#themeDesc# 推开#locale#机关房的门，灯面明灭不定。点一盏灯会翻转它和四周，用 #moves# 次点击以内把 #size#×#size# 灯阵点满。',
    ],
  },
};

function themeVars(theme: Theme): Vars {
  return {
    theme: [theme.label],
    place: theme.places.length ? theme.places : [theme.label],
    locale: [theme.buildSkin.locale],
    guard: [theme.gridSkin.guardName],
    treasure: [theme.gridSkin.treasureName],
    exit: [theme.gridSkin.exitName],
    themeDesc: [theme.desc],
  };
}

/** 用 Tracery 展开一个内核的标题/卖点/描述；同一 (kind, seed, theme, vars) 结果完全一致。 */
export function genText(
  kind: GameKind,
  seed: number,
  theme: Theme,
  vars: Vars
): { title: string; tagline: string; description: string } {
  const spec = GRAMMARS[kind];
  const rng = new Rng(`textgen:${kind}:${seed}`);
  const base = { ...themeVars(theme), ...spec, ...vars };
  const make = (symbol: 'title' | 'tagline' | 'desc'): string => {
    tracery.setRng(() => rng.next());
    const grammar = tracery.createGrammar({ ...base, origin: spec[symbol] });
    return grammar.flatten('#origin#');
  };
  return { title: make('title'), tagline: make('tagline'), description: make('desc') };
}
