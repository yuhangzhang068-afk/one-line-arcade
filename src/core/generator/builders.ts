/**
 * 配置生成器：把「主题 + 难度 + 选项 + 种子」确定性地产出为合法 GameConfig。
 * 三个内核各一个 builder；离线解析器与 AI 增强都经由这里落配置。
 */
import type { CardConfig, BuildConfig, GridConfig, EnemySpec, EventSpec, BuildingSpec } from '../schema';
import { Rng, clamp } from '../rng';
import { CARD_POOL, ENEMY_POOL, BUILDING_POOL, EVENT_POOL, DIFFICULTY_PRESETS, type Theme } from '../content';
import { gridSolvable } from '../engines/grid/solvable';
import { townTarget } from '../engines/build/bot';
import { themeOf, type GenOptions } from './options';
import { enemyName } from '../content';
import { genText } from './textGen';
export { themeOf } from './options';
export type { GenOptions } from './options';
export { buildDiceConfig } from './diceBuilder';
export { buildRhythmConfig } from './rhythmBuilder';
export { buildPuzzleConfig } from './puzzleBuilder';
import { generateMap, roomCenter, bfs, isCorridor, key, pickFar, patrolPath, type Cell } from './gridMap';

export const KIND_LABEL: Record<string, string> = {
  card: '卡牌构筑',
  build: '经营策略',
  grid: '潜行探索',
  dice: '骰子对决',
  rhythm: '节奏打击',
  puzzle: '点灯解谜',
};

/* ================= 卡牌内核 ================= */
// 卡牌独立平衡校准：旧版 easy 95% / normal 62% / hard 5%，均偏离目标区间。
const CARD_TUNE: Record<'easy' | 'normal' | 'hard', { hp: number; dmg: number; player: number }> = {
  easy: { hp: 1.2, dmg: 1.1, player: 1 },
  normal: { hp: 1.0, dmg: 1.1, player: 1 },
  hard: { hp: 0.85, dmg: 1, player: 1.15 },
};

export function buildCardConfig(opts: GenOptions): CardConfig {
  const rng = new Rng(`cardgen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  const diff = DIFFICULTY_PRESETS[opts.difficulty];
  const tune = CARD_TUNE[opts.difficulty];
  const floors = clamp(opts.floors ?? 3, 3, 9);
  const maxHp = Math.round(72 * diff.hpMul * tune.player);
  // 连击版后手伤害更高，敌人相应更耐打
  const hpMul = diff.enemyHpMul * tune.hp * (opts.variant === 'combo' ? 1.3 : 1);
  const dmgMul = diff.enemyDmgMul * tune.dmg;

  const encounters = [];
  for (let f = 0; f < floors; f++) {
    const progress = f / (floors - 1);
    let tier: 'normal' | 'elite' | 'boss' = 'normal';
    if (f === floors - 1) tier = 'boss';
    else if (progress >= 0.55 && (f === Math.floor(floors * 0.66) || f === Math.floor(floors * 0.4))) tier = 'elite';
    const depth = 1 + progress * 0.3;

    let candidates = ENEMY_POOL.filter((e) => e.tier === tier);
    if (tier === 'elite') candidates = ENEMY_POOL.filter((e) => e.tier === 'elite');
    if (tier === 'boss') candidates = ENEMY_POOL.filter((e) => e.tier === 'boss');

    const bossArch = tier === 'boss' ? rng.pick(candidates) : null;
    const enemies: EnemySpec[] = [];
    if (tier === 'boss') {
      const { name, art } = enemyName(theme, bossArch!);
      const pattern = bossArch!.pattern.map((a) =>
        'value' in a && (a.kind === 'attack' || a.kind === 'heavy')
          ? { ...a, value: Math.max(1, Math.round(a.value * dmgMul * depth)) }
          : a
      );
      enemies.push({
        id: bossArch!.id,
        name,
        art,
        hp: Math.round(rng.int(...bossArch!.hp) * hpMul * depth),
        pattern,
      });
    } else {
      const count =
        tier === 'elite'
          ? rng.chance(0.4 * progress + 0.1)
            ? 2
            : 1
          : Math.min(3, 1 + Math.floor(progress * 2.2 + rng.next() * 0.9));
      const archs: typeof ENEMY_POOL = [];
      const normals = ENEMY_POOL.filter((e) => e.tier === 'normal');
      for (let i = 0; i < count; i++) {
        const arch = tier === 'elite' ? rng.pick(candidates) : rng.pick(normals);
        if (archs.includes(arch)) continue;
        archs.push(arch);
        const { name, art } = enemyName(theme, arch);
        const pattern = arch.pattern.map((a) =>
          'value' in a && (a.kind === 'attack' || a.kind === 'heavy')
            ? { ...a, value: Math.max(1, Math.round(a.value * dmgMul * depth)) }
            : a
        );
        enemies.push({
          id: arch.id,
          name,
          art,
          hp: Math.round(rng.int(...arch.hp) * hpMul * depth),
          pattern,
        });
      }
      if (enemies.length === 0) {
        const arch = normals[0];
        const { name, art } = enemyName(theme, arch);
        enemies.push({ id: arch.id, name, art, hp: Math.round(arch.hp[0] * hpMul), pattern: arch.pattern });
      }
    }
    encounters.push({ tier, enemies });
  }

  const poolIds = rng
    .shuffle(CARD_POOL.filter((c) => !['strike', 'defend'].includes(c.id)).map((c) => c.id))
    .slice(0, 10);
  const campfireFloors = floors >= 5 ? [Math.floor(floors * 0.45)] : floors >= 4 ? [2] : [];
  const text = genText('card', opts.seed, theme, { floors: String(floors) });

  return {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'card',
    title: opts.title ?? text.title,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: text.tagline,
    description: text.description,
    parsedFrom: opts.parsedFrom,
    player: { maxHp, energy: 3, draw: 5 },
    perks: opts.perk ? [opts.perk] : [],
    floors,
    encounters,
    campfireFloors,
    restHeal: Math.round(maxHp * 0.3),
    healPerFloor: 6,
    sacrificePerFloor: opts.sacrificePerFloor ?? false,
    rewardChoices: 3,
    startDeck: [
      { id: 'strike', count: 4 },
      { id: 'defend', count: 4 },
      { id: 'cleave', count: 1 },
      { id: 'quick_step', count: 1 },
    ],
    cardPool: poolIds.map((id) => ({ id, count: 1 })),
    cards: CARD_POOL,
  };
}

/* ================= 经营内核 ================= */
export function buildBuildConfig(opts: GenOptions): BuildConfig {
  const rng = new Rng(`buildgen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  const diff = DIFFICULTY_PRESETS[opts.difficulty];
  // 小镇固定 9 天（3×3 地块）
  const turns = 9;

  const buildings: BuildingSpec[] = BUILDING_POOL.map((b) => ({
    ...b,
    name: theme.buildSkin.buildingNames?.[b.id] ?? b.name,
    cost: Object.fromEntries(
      Object.entries(b.cost).map(([k, v]) => [k, Math.round((v as number) * (2 - diff.buildGold))])
    ) as BuildingSpec['cost'],
    output: Object.fromEntries(
      Object.entries(b.output).map(([k, v]) => [
        k,
        k === 'prosperity' ? Math.max(1, Math.round((v as number) * diff.buildTargetMul)) : v,
      ])
    ) as BuildingSpec['output'],
  }));

  const events: EventSpec[] = rng
    .shuffle(
      EVENT_POOL.filter((e) => !(opts.difficulty === 'easy' && ['plague', 'tithe', 'caravan_rob'].includes(e.id)))
    )
    .slice(0, opts.difficulty === 'easy' ? 7 : 9)
    .map((e) => ({
      ...e,
      name: theme.buildSkin.eventNames?.[e.id] ?? e.name,
      delta: e.delta
        ? (Object.fromEntries(
            Object.entries(e.delta).map(([k, v]) => [k, v < 0 ? Math.round(v * diff.buildEventHarm) : v])
          ) as EventSpec['delta'])
        : undefined,
      options: e.options?.map((o) => ({
        ...o,
        riskChance:
          o.riskChance !== undefined
            ? clamp(o.riskChance * (opts.difficulty === 'hard' ? 1.15 : opts.difficulty === 'easy' ? 0.75 : 1), 0, 1)
            : undefined,
        riskDelta: o.riskDelta
          ? Object.fromEntries(
              Object.entries(o.riskDelta).map(([k, v]) => [k, v < 0 ? Math.round(v * diff.buildEventHarm) : v])
            )
          : undefined,
      })),
    }));

  const cfg: BuildConfig = {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'build',
    title: opts.title ?? theme.id,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: '',
    description: '',
    parsedFrom: opts.parsedFrom,
    turns,
    start: {
      gold: Math.round(50 * diff.buildGold),
      food: 12,
      materials: 10,
      pop: 4,
      prosperity: 0,
    },
    goal: { metric: 'prosperity', target: 9 },
    storage: { food: 40, materials: 40 },
    market: { foodPrice: rng.int(2, 4), materialPrice: rng.int(3, 5), volatility: 0.18 },
    buildings,
    events,
    crisisEvery: opts.difficulty === 'hard' ? 4 : opts.difficulty === 'normal' ? 6 : 0,
  };
  const k = opts.difficulty === 'easy' ? 0.4 : opts.difficulty === 'hard' ? 0.95 : 0.7;
  cfg.goal.target = townTarget(cfg, k);
  const text = genText('build', opts.seed, theme, { turns: String(turns), target: String(cfg.goal.target) });
  cfg.title = opts.title ?? text.title;
  cfg.tagline = text.tagline;
  cfg.description = text.description;
  return cfg;
}
export function buildGridConfig(opts: GenOptions): GridConfig {
  const rng = new Rng(`gridgen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  const diff = DIFFICULTY_PRESETS[opts.difficulty];
  const size =
    opts.difficulty === 'easy' ? { w: 15, h: 9 } : opts.difficulty === 'hard' ? { w: 21, h: 13 } : { w: 17, h: 11 };
  const width = size.w,
    height = size.h;
  const requireTreasures = clamp(opts.treasures ?? 3, 1, 5);
  const guardCount = opts.difficulty === 'hard' ? 3 : 1;
  const visionBase = 2.5;
  const text = genText('grid', opts.seed, theme, { treasures: String(requireTreasures) });

  for (let attempt = 0; attempt < 30; attempt++) {
    const map = generateMap(rng, width, height);
    if (!map) continue;
    const { rooms, walk } = map;

    // 起点与出口
    const start = roomCenter(rooms[0]);
    // 出口取离起点 BFS 最远的房间中心
    const dist = bfs(walk, start, width, height);
    let exitRoom = rooms[0],
      bestD = -1;
    for (const r of rooms) {
      const c = roomCenter(r);
      const d = dist[c.y * width + c.x];
      if (d !== undefined && d > bestD) {
        bestD = d;
        exitRoom = r;
      }
    }
    const exit = roomCenter(exitRoom);

    const cells = [...walk];
    const taken = new Set<string>([key(start), key(exit)]);
    const free = () => {
      for (let i = 0; i < 50; i++) {
        const c = rng.pick(cells);
        if (!taken.has(key(c))) {
          taken.add(key(c));
          return c;
        }
      }
      return null;
    };

    // 门与钥匙：门放在走廊瓦片，钥匙一定放在「不穿门可达」区域
    const doors = opts.difficulty === 'easy' ? (rng.chance(0.5) ? 1 : 0) : opts.difficulty === 'hard' ? 2 : 1;
    const corridorCells = cells.filter((c) => isCorridor(map!, c, width, height) && !taken.has(key(c)));
    const doorCells: Cell[] = [];
    for (let i = 0; i < doors; i++) {
      if (!corridorCells.length) break;
      const idx = rng.int(0, corridorCells.length - 1);
      const c = corridorCells.splice(idx, 1)[0];
      if (!taken.has(key(c))) {
        taken.add(key(c));
        doorCells.push(c);
      }
    }
    // 不穿门可达区域
    const openSet = new Set(doorCells.map(key));
    const region = bfs(walk, start, width, height, openSet);
    const regionCells = cells.filter((c) => region[c.y * width + c.x] !== undefined && !taken.has(key(c)));
    if (doors > 0 && regionCells.length < 6) continue; // 地图退化，重生成

    const keyCells: Cell[] = [];
    for (let i = 0; i < doorCells.length; i++) {
      const c = regionCells.length ? regionCells.splice(rng.int(0, regionCells.length - 1), 1)[0] : null;
      if (!c) continue;
      taken.add(key(c));
      keyCells.push(c);
    }

    // 宝物与道具
    const treasureCells: Cell[] = [];
    for (let i = 0; i < Math.min(5, requireTreasures + 1); i++) {
      const c = free();
      if (c) treasureCells.push(c);
    }
    const itemCells: Cell[] = [];
    for (let i = 0; i < rng.int(1, 2); i++) {
      const c = free();
      if (c) itemCells.push(c);
    }

    // 守卫：远离起点，巡逻路径只在可走瓦片
    const guards = [];
    let guardId = 1;
    for (let i = 0; i < guardCount; i++) {
      let spawn: Cell | null = null,
        path: Cell[] = [];
      for (let t = 0; t < 12; t++) {
        const cand = pickFar(rng, cells, dist, width, Math.max(6, Math.round(bestD * 0.35)), taken);
        if (!cand) break;
        const p = patrolPath(rng, walk, cand, width, height, 5);
        if (p.length < 2) continue;
        // 整条巡逻路径都不得贴近起点(曼哈顿≥4)，避免出生即被扫到
        if (p.some((c) => Math.abs(c.x - start.x) + Math.abs(c.y - start.y) < 4)) continue;
        spawn = cand;
        path = p;
        break;
      }
      if (!spawn) break;
      taken.add(key(spawn));
      guards.push({
        id: `g${guardId++}`,
        name: theme.gridSkin.guardName + (guards.length ? guards.length : ''),
        path,
        visionRange: Math.max(2, Math.round(visionBase * diff.gridVision)),
      });
    }
    if (guards.length < 1) continue;

    // 生成行字符串
    const rows: string[] = [];
    const put = (c: Cell, ch: string) => {
      const row = rows[c.y] ? rows[c.y].split('') : new Array(width).fill('#');
      row[c.x] = ch;
      rows[c.y] = row.join('');
    };
    for (let y = 0; y < height; y++) rows.push(new Array(width).fill('#').join(''));
    for (const c of cells) put(c, '.');
    put(exit, 'E');
    put(start, 'S');
    doorCells.forEach((c) => put(c, 'D'));
    keyCells.forEach((c) => put(c, 'K'));
    treasureCells.forEach((c) => put(c, 'T'));
    itemCells.forEach((c) => put(c, 'I'));

    // E4.2 校准：hard 档三名守卫会把胜率压到带外，故用体力补偿；normal 档在 bot 不再无限蛰伏后
    // 胜率升到 64%，用体力 ×0.7 拉回 40–60% 区间（easy 保持 78%）。
    // E4 接入 seedrandom 后重标：normal 0.7→0.6、hard 1.25→1.15。
    const stamina = Math.round(
      54 * diff.gridStamina * (opts.difficulty === 'hard' ? 1.04 : opts.difficulty === 'normal' ? 0.56 : 1)
    );
    const cfg: GridConfig = {
      version: 1,
      seed: opts.seed,
      variant: opts.variant,
      kind: 'grid',
      title: opts.title ?? text.title,
      theme: theme.id,
      difficulty: opts.difficulty,
      tagline: text.tagline,
      description: text.description,
      parsedFrom: opts.parsedFrom,
      width,
      height,
      rows,
      guards,
      stamina,
      requireTreasures,
      startItems: { smoke: 2, cloak: opts.difficulty === 'easy' ? 1 : 0 },
      moveCost: 1,
    };
    // 体力至少要够走完最短取宝路线（留一成余量绕守卫）
    const route = gridSolvable(cfg);
    if (!route.solvable) continue;
    cfg.stamina = Math.min(99, Math.max(cfg.stamina, Math.ceil(route.steps! * cfg.moveCost * 1.1)));
    return cfg;
  }
  // 30 次都失败几乎不可能(兜底：空旷地图)
  return fallbackGrid(opts, theme, width, height, text);
}

function fallbackGrid(
  opts: GenOptions,
  theme: Theme,
  width: number,
  height: number,
  text: { title: string; tagline: string; description: string }
): GridConfig {
  const rows: string[] = [];
  for (let y = 0; y < height; y++) rows.push(new Array(width).fill('.').join(''));
  const rowS = rows[1].split('');
  rowS[1] = 'S';
  rows[1] = rowS.join('');
  const rowE = rows[height - 2].split('');
  rowE[width - 2] = 'E';
  rows[height - 2] = rowE.join('');
  const rowT = rows[height - 2].split('');
  rowT[width - 3] = 'T';
  rowT[width - 4] = 'T';
  rowT[width - 5] = 'T';
  rows[height - 2] = rowT.join('');
  return {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'grid',
    title: opts.title ?? text.title,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: text.tagline,
    description: text.description,
    parsedFrom: opts.parsedFrom,
    width,
    height,
    rows,
    guards: [
      {
        id: 'g1',
        name: theme.gridSkin.guardName,
        path: [
          { x: Math.floor(width / 2), y: 1 },
          { x: Math.floor(width / 2), y: height - 2 },
        ],
        visionRange: 3,
      },
    ],
    stamina: 54,
    requireTreasures: 3,
    startItems: { smoke: 1, cloak: 0 },
    moveCost: 1,
  };
}
