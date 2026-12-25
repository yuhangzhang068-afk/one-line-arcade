/**
 * GameConfig 严格 Schema(zod) + 语义校验 + 清洗(clamp)。
 * 三种内核的配置全部是纯数据，引用内容池白名单 id，效果由引擎解释。
 * 任何来源(离线解析/AI增强/手动编辑/导入)的配置都必须通过这里的校验才能进入引擎。
 */
import { z } from 'zod';
import { clamp } from './rng';
import { VARIANTS } from './variants';

export const GameKind = z.enum(['card', 'build', 'grid', 'dice', 'rhythm', 'puzzle']);
export type GameKind = z.infer<typeof GameKind>;
export const Difficulty = z.enum(['easy', 'normal', 'hard']);
export type Difficulty = z.infer<typeof Difficulty>;

const int = (min: number, max: number) => z.number().int().min(min).max(max);

/* ---------- 公共头 ---------- */
const Meta = z.object({
  version: z.literal(1),
  seed: int(0, 2147483647),
  kind: GameKind,
  title: z.string().min(1).max(48),
  theme: z.string().min(1).max(32),
  difficulty: Difficulty,
  tagline: z.string().max(80),
  description: z.string().max(600),
  parsedFrom: z.string().max(500).optional(),
  /** 规则变体 id，缺省为标准规则 */
  variant: z.string().max(12).optional(),
  notes: z.array(z.string().max(200)).max(12).optional(),
});

/* ---------- 内核A：卡牌构筑 ---------- */
export const CardEffect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('damage'), value: int(-9, 99) }),
  z.object({ kind: z.literal('block'), value: int(0, 99) }),
  z.object({ kind: z.literal('draw'), value: int(0, 6) }),
  z.object({ kind: z.literal('energy'), value: int(-2, 3) }),
  z.object({ kind: z.literal('heal'), value: int(0, 25) }),
  z.object({ kind: z.literal('poison'), value: int(0, 9) }),
  z.object({ kind: z.literal('weak'), value: int(0, 4) }),
  z.object({ kind: z.literal('vulnerable'), value: int(0, 4) }),
  z.object({ kind: z.literal('strength'), value: int(-2, 4) }),
  z.object({ kind: z.literal('dexterity'), value: int(-2, 4) }),
  z.object({ kind: z.literal('damageAll'), value: int(0, 40) }),
  z.object({ kind: z.literal('poisonAll'), value: int(0, 9) }),
  z.object({ kind: z.literal('weakAll'), value: int(0, 4) }),
  z.object({ kind: z.literal('vulnerableAll'), value: int(0, 4) }),
]);
export type CardEffect = z.infer<typeof CardEffect>;

const CardDef = z.object({
  id: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9_.-]+$/),
  name: z.string().min(1).max(12),
  type: z.enum(['attack', 'skill', 'power']),
  cost: int(0, 5),
  target: z.enum(['enemy', 'self']),
  text: z.string().max(60),
  effects: z.array(CardEffect).min(1).max(4),
  art: z.string().max(4).optional(),
  exhaust: z.boolean().optional(),
});

const EnemyAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('attack'), value: int(0, 60) }),
  z.object({ kind: z.literal('heavy'), value: int(0, 80) }),
  z.object({ kind: z.literal('defend'), value: int(0, 30) }),
  z.object({ kind: z.literal('buff'), value: int(1, 5) }),
  z.object({ kind: z.literal('debuff'), stat: z.enum(['weak', 'vulnerable']), value: int(1, 4) }),
  z.object({ kind: z.literal('heal'), value: int(1, 20) }),
]);
export type EnemyAction = z.infer<typeof EnemyAction>;

const EnemySpec = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(16),
  hp: int(5, 220),
  pattern: z.array(EnemyAction).min(1).max(6),
  art: z.string().max(4).optional(),
});
export type EnemySpec = z.infer<typeof EnemySpec>;

const Encounter = z.object({
  tier: z.enum(['normal', 'elite', 'boss']),
  enemies: z.array(EnemySpec).min(1).max(3),
});

const CardRef = z.object({ id: z.string().min(1).max(32), count: int(1, 6) });
export const PerkId = z.enum(['lifesteal', 'regen', 'thorns', 'berserk', 'fortify', 'insight']);
export type PerkId = z.infer<typeof PerkId>;

const CardConfigData = Meta.extend({
  kind: z.literal('card'),
  player: z.object({
    maxHp: int(20, 120),
    energy: int(2, 6),
    draw: int(3, 7),
  }),
  perks: z.array(PerkId).max(3),
  floors: int(3, 9),
  encounters: z.array(Encounter).min(3).max(9),
  campfireFloors: z.array(int(1, 8)).max(4),
  restHeal: int(4, 30),
  healPerFloor: int(0, 15),
  sacrificePerFloor: z.boolean(),
  rewardChoices: int(2, 4),
  startDeck: z.array(CardRef).min(2).max(10),
  cardPool: z.array(CardRef).min(3).max(12),
  cards: z.array(CardDef).min(3).max(40),
});
export type CardConfig = z.infer<typeof CardConfigData>;

/* ---------- 内核B：回合制经营 ---------- */
export const ResKey = z.enum(['gold', 'food', 'materials', 'prosperity', 'pop']);
export type ResKey = z.infer<typeof ResKey>;
const ResDelta = z.object({
  gold: int(-99, 99).optional(),
  food: int(-99, 99).optional(),
  materials: int(-99, 99).optional(),
  prosperity: int(-99, 99).optional(),
  pop: int(-99, 99).optional(),
});

const BuildingSpec = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(12),
  art: z.string().max(4).optional(),
  text: z.string().max(60),
  cost: ResDelta.refine((c) => Object.keys(c).length > 0, '建筑必须有成本'),
  output: ResDelta,
  upkeep: z
    .object({ gold: int(0, 9).optional(), food: int(0, 9).optional() })
    .partial()
    .optional(),
  workers: int(0, 3),
  maxCount: int(1, 8),
});
export type BuildingSpec = z.infer<typeof BuildingSpec>;

const EventOption = z.object({
  label: z.string().min(1).max(20),
  text: z.string().max(80),
  cost: ResDelta.optional(),
  delta: ResDelta.optional(),
  riskChance: z.number().min(0).max(1).optional(),
  riskDelta: ResDelta.optional(),
  riskText: z.string().max(80).optional(),
});

const EventSpec = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(16),
  art: z.string().max(4).optional(),
  weight: int(1, 10),
  mode: z.enum(['auto', 'choice']),
  text: z.string().max(120),
  delta: ResDelta.optional(),
  options: z.array(EventOption).min(1).max(2).optional(),
  once: z.boolean().optional(),
});
export type EventSpec = z.infer<typeof EventSpec>;

const BuildConfigData = Meta.extend({
  kind: z.literal('build'),
  turns: int(8, 24),
  start: z.object({
    gold: int(0, 200),
    food: int(0, 99),
    materials: int(0, 99),
    pop: int(1, 20),
    prosperity: int(0, 30),
  }),
  goal: z.object({
    metric: z.enum(['prosperity', 'gold', 'survive']),
    target: int(1, 999),
  }),
  storage: z.object({ food: int(10, 200), materials: int(10, 200) }),
  market: z.object({
    foodPrice: int(1, 12),
    materialPrice: int(1, 12),
    volatility: z.number().min(0).max(0.5),
  }),
  buildings: z.array(BuildingSpec).min(3).max(10),
  events: z.array(EventSpec).min(2).max(12),
  crisisEvery: int(0, 6), // 每N回合触发一次高压事件，0=关闭
});
export type BuildConfig = z.infer<typeof BuildConfigData>;

/* ---------- 内核C：网格探索潜行 ---------- */
const TileChars = z.enum(['#', '.', 'D', 'S', 'E', 'K', 'T', 'I']);

const GuardSpec = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(12),
  path: z
    .array(z.object({ x: int(0, 30), y: int(0, 30) }))
    .min(2)
    .max(8),
  visionRange: int(1, 6),
});
export type GuardSpec = z.infer<typeof GuardSpec>;

const GridConfigData = Meta.extend({
  kind: z.literal('grid'),
  width: int(11, 23),
  height: int(9, 17),
  rows: z.array(z.string().max(23)).min(9).max(17),
  guards: z.array(GuardSpec).min(1).max(6),
  stamina: int(15, 99),
  requireTreasures: int(1, 6),
  startItems: z.object({ smoke: int(0, 3), cloak: int(0, 3) }),
  moveCost: int(1, 2),
});
export type GridConfig = z.infer<typeof GridConfigData>;

/* ---------- 内核D：骰子对决 ---------- */
const DiceConfigData = Meta.extend({
  kind: z.literal('dice'),
  rounds: int(5, 15),
  sides: int(4, 12),
  player: z.object({ hp: int(20, 60), dice: int(2, 4) }),
  enemy: z.object({
    id: z.string().min(1).max(32),
    name: z.string().min(1).max(16),
    // 上限 80：easy 档校准后敌方生命最高到 63（E4.2），留出余量
    hp: int(20, 80),
    dice: int(2, 4),
    aggression: z.number().min(0.4).max(1),
  }),
});
export type DiceConfig = z.infer<typeof DiceConfigData>;

/* ---------- 内核E：节奏打击 ---------- */
const RhythmConfigData = Meta.extend({
  kind: z.literal('rhythm'),
  lanes: int(3, 4),
  bpm: int(60, 160),
  beats: int(12, 32),
  leadInBeats: int(2, 4),
  hitWindow: z.number().min(0.06).max(0.22),
  lives: int(3, 12),
  targetAccuracy: z.number().min(0.45).max(0.95),
  notes: z
    .array(z.object({ beat: int(0, 31), lane: int(0, 3), bomb: z.boolean().optional() }))
    .min(8)
    .max(96),
});
export type RhythmConfig = z.infer<typeof RhythmConfigData>;

/* ---------- 内核F：点灯解谜 ---------- */
const PuzzleConfigData = Meta.extend({
  kind: z.literal('puzzle'),
  size: int(3, 4),
  rows: z.array(z.string().max(4)).min(3).max(4),
  moves: int(4, 18),
  par: int(1, 12),
});
export type PuzzleConfig = z.infer<typeof PuzzleConfigData>;

export const GameConfig = z.discriminatedUnion('kind', [
  CardConfigData,
  BuildConfigData,
  GridConfigData,
  DiceConfigData,
  RhythmConfigData,
  PuzzleConfigData,
]);
export type GameConfig = z.infer<typeof GameConfig>;

/* ---------- 校验入口 ---------- */

export interface ValidateResult {
  ok: boolean;
  config?: GameConfig;
  errors: string[];
}

/** zod 结构校验 + 语义规则(每内核专属不变量) */
export function validateGameConfig(raw: unknown): ValidateResult {
  const parsed = GameConfig.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 8).map((iss) => {
      const path = iss.path.join('.');
      return `${path || 'config'}: ${iss.message}`;
    });
    return { ok: false, errors };
  }
  const cfg = parsed.data;
  const errors =
    cfg.kind === 'card'
      ? validateCardSemantics(cfg)
      : cfg.kind === 'build'
        ? validateBuildSemantics(cfg)
        : cfg.kind === 'grid'
          ? validateGridSemantics(cfg)
          : cfg.kind === 'dice'
            ? validateDiceSemantics(cfg)
            : cfg.kind === 'rhythm'
              ? validateRhythmSemantics(cfg)
              : validatePuzzleSemantics(cfg);
  if (cfg.variant && !VARIANTS[cfg.kind].some((v) => v.id === cfg.variant)) errors.push(`未知规则: ${cfg.variant}`);
  if (errors.length) return { ok: false, errors };
  return { ok: true, config: cfg, errors: [] };
}

function validateCardSemantics(cfg: CardConfig): string[] {
  const errors: string[] = [];
  if (cfg.encounters.length !== cfg.floors) errors.push(`遭遇数(${cfg.encounters.length})必须等于层数(${cfg.floors})`);
  if (cfg.encounters[cfg.floors - 1]?.tier !== 'boss') errors.push('最后一层必须是 boss');
  if (cfg.encounters.slice(0, -1).some((e) => e.tier === 'boss')) errors.push('boss 只能出现在最后一层');
  const known = new Set(cfg.cards.map((c) => c.id));
  for (const ref of [...cfg.startDeck, ...cfg.cardPool]) {
    if (!known.has(ref.id)) errors.push(`卡牌引用未知 id: ${ref.id}`);
  }
  for (const cf of cfg.campfireFloors) {
    if (cf >= cfg.floors) errors.push(`篝火层 ${cf} 必须小于总层数 ${cfg.floors}`);
  }
  return errors;
}

function validateBuildSemantics(cfg: BuildConfig): string[] {
  const errors: string[] = [];
  const bIds = new Set<string>();
  for (const b of cfg.buildings) {
    if (bIds.has(b.id)) errors.push(`建筑 id 重复: ${b.id}`);
    bIds.add(b.id);
  }
  const eIds = new Set<string>();
  for (const e of cfg.events) {
    if (eIds.has(e.id)) errors.push(`事件 id 重复: ${e.id}`);
    eIds.add(e.id);
    if (e.mode === 'choice' && (!e.options || e.options.length === 0)) errors.push(`选择型事件 ${e.id} 必须带选项`);
  }
  if (cfg.goal.metric === 'survive' && cfg.goal.target !== 1) errors.push('survive 目标的 target 必须为 1');
  return errors;
}

function validateGridSemantics(cfg: GridConfig): string[] {
  const errors: string[] = [];
  if (cfg.rows.length !== cfg.height) errors.push(`行数(${cfg.rows.length})必须等于 height(${cfg.height})`);
  let s = 0,
    e = 0,
    doors = 0,
    keys = 0,
    treasures = 0;
  cfg.rows.forEach((row, y) => {
    if (row.length !== cfg.width) errors.push(`第 ${y + 1} 行长度(${row.length})必须等于 width(${cfg.width})`);
    for (const ch of row) {
      if (!TileChars.safeParse(ch).success) errors.push(`非法地图字符: "${ch}"`);
      if (ch === 'S') s++;
      if (ch === 'E') e++;
      if (ch === 'D') doors++;
      if (ch === 'K') keys++;
      if (ch === 'T') treasures++;
    }
  });
  if (errors.length) return errors;
  if (s !== 1) errors.push(`起点 S 必须恰好 1 个(当前 ${s})`);
  if (e !== 1) errors.push(`出口 E 必须恰好 1 个(当前 ${e})`);
  if (keys < doors) errors.push(`钥匙数(${keys})必须 ≥ 门数(${doors})`);
  if (treasures < cfg.requireTreasures) errors.push(`宝物数(${treasures})必须 ≥ 要求携带数(${cfg.requireTreasures})`);
  // 守卫必须站在可走瓦片上
  cfg.guards.forEach((g, i) => {
    for (const p of g.path) {
      if (p.y >= cfg.height || p.x >= cfg.width) {
        errors.push(`守卫${i + 1} 路径越界`);
        return;
      }
      const ch = cfg.rows[p.y][p.x];
      if (ch === '#') errors.push(`守卫${i + 1}(${g.name})路径点 (${p.x},${p.y}) 位于墙内`);
    }
  });
  return errors;
}

function validateDiceSemantics(cfg: DiceConfig): string[] {
  const errors: string[] = [];
  if (cfg.player.hp < cfg.sides * 2) errors.push('玩家生命不足以承受两轮最大伤害');
  if (cfg.enemy.hp < 1) errors.push('敌人生命必须为正');
  return errors;
}

function validateRhythmSemantics(cfg: RhythmConfig): string[] {
  const errors: string[] = [];
  if (cfg.notes.length < 8) errors.push('音符数量不足 8 个');
  for (const n of cfg.notes) {
    if (n.lane >= cfg.lanes) errors.push(`音符轨道 ${n.lane} 越界(共 ${cfg.lanes} 轨)`);
    if (n.beat >= cfg.beats) errors.push(`音符拍点 ${n.beat} 超出总拍数 ${cfg.beats}`);
  }
  const keys = cfg.notes.map((n) => `${n.beat}:${n.lane}`);
  if (new Set(keys).size !== keys.length) errors.push('同一拍同一轨道存在重复音符');
  if (cfg.lives > cfg.notes.length) errors.push('生命数不能超过音符数');
  return errors;
}

function validatePuzzleSemantics(cfg: PuzzleConfig): string[] {
  const errors: string[] = [];
  if (cfg.rows.length !== cfg.size) errors.push(`行数(${cfg.rows.length})必须等于 size(${cfg.size})`);
  let lit = 0;
  cfg.rows.forEach((row, y) => {
    if (row.length !== cfg.size) errors.push(`第 ${y + 1} 行长度(${row.length})必须等于 size(${cfg.size})`);
    for (const ch of row) {
      if (ch !== '0' && ch !== '1') errors.push(`非法灯阵字符: "${ch}"`);
      else if (ch === '1') lit++;
    }
  });
  if (errors.length) return errors;
  if (lit === cfg.size * cfg.size) errors.push('初始灯阵已全亮，无需解谜');
  if (cfg.moves < cfg.par) errors.push(`步数上限(${cfg.moves})不能小于基准解(${cfg.par})`);
  return errors;
}

/* ---------- 清洗：把越界数值夹回合法区间(用于 AI/手动编辑的容错) ---------- */

export function sanitizeConfig(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const cfg = raw as Record<string, any>;
  const num = (v: any, min: number, max: number, dflt: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, min, max)) : dflt;
  const seed = num(cfg.seed, 0, 2147483647, Math.floor(Math.random() * 2147483647));
  const base: Record<string, any> = { ...cfg, version: 1, seed };
  if (cfg.kind === 'card') {
    base.player = {
      maxHp: num(cfg.player?.maxHp, 20, 120, 72),
      energy: num(cfg.player?.energy, 2, 6, 3),
      draw: num(cfg.player?.draw, 3, 7, 5),
    };
    base.floors = num(cfg.floors, 3, 9, 6);
  } else if (cfg.kind === 'build') {
    base.turns = num(cfg.turns, 8, 24, 14);
    base.start = {
      gold: num(cfg.start?.gold, 0, 200, 50),
      food: num(cfg.start?.food, 0, 99, 10),
      materials: num(cfg.start?.materials, 0, 99, 10),
      pop: num(cfg.start?.pop, 1, 20, 4),
      prosperity: num(cfg.start?.prosperity, 0, 30, 0),
    };
  } else if (cfg.kind === 'dice') {
    base.rounds = num(cfg.rounds, 5, 15, 10);
    base.sides = num(cfg.sides, 4, 12, 6);
    base.player = { hp: num(cfg.player?.hp, 20, 60, 30), dice: num(cfg.player?.dice, 2, 4, 3) };
    base.enemy = {
      ...(cfg.enemy ?? {}),
      hp: num(cfg.enemy?.hp, 20, 80, 28),
      dice: num(cfg.enemy?.dice, 2, 4, 2),
      aggression:
        typeof cfg.enemy?.aggression === 'number' && Number.isFinite(cfg.enemy.aggression)
          ? Math.min(1, Math.max(0.4, cfg.enemy.aggression))
          : 0.75,
    };
  } else if (cfg.kind === 'grid') {
    base.width = num(cfg.width, 11, 23, 17);
    base.height = num(cfg.height, 9, 17, 11);
    base.stamina = num(cfg.stamina, 15, 99, 45);
    base.requireTreasures = num(cfg.requireTreasures, 1, 6, 3);
  } else if (cfg.kind === 'rhythm') {
    base.lanes = num(cfg.lanes, 3, 4, 4);
    base.bpm = num(cfg.bpm, 60, 160, 110);
    base.beats = num(cfg.beats, 12, 32, 18);
    base.leadInBeats = num(cfg.leadInBeats, 2, 4, 3);
    base.hitWindow = typeof cfg.hitWindow === 'number' ? clamp(cfg.hitWindow, 0.06, 0.22) : 0.14;
    base.lives = num(cfg.lives, 3, 12, 6);
    base.targetAccuracy = typeof cfg.targetAccuracy === 'number' ? clamp(cfg.targetAccuracy, 0.45, 0.95) : 0.7;
  } else if (cfg.kind === 'puzzle') {
    base.size = num(cfg.size, 3, 4, 4);
    base.moves = num(cfg.moves, 4, 18, 8);
    base.par = num(cfg.par, 1, 12, 4);
  }
  return base;
}
