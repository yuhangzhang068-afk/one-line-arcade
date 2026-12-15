import type { DiceConfig } from '../schema';
import { Rng, clamp } from '../rng';
import { DIFFICULTY_PRESETS } from '../content';
import { themeOf, type GenOptions } from './options';

/* ================= 骰子对决内核 ================= */
const DICE_ENEMIES: { id: string; name: string; dice: number; aggression: number }[] = [
  { id: 'goblin', name: '骰子地精', dice: 2, aggression: 0.7 },
  { id: 'bandit', name: '赌坊打手', dice: 3, aggression: 0.8 },
  { id: 'oracle', name: '命运先知', dice: 3, aggression: 0.95 },
];

export function buildDiceConfig(opts: GenOptions): DiceConfig {
  const rng = new Rng(`dicegen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  const diff = DIFFICULTY_PRESETS[opts.difficulty];
  const rounds = clamp(
    Math.round(10 * (opts.difficulty === 'easy' ? 1.2 : opts.difficulty === 'hard' ? 0.8 : 1)),
    5,
    15
  );
  const sides = opts.difficulty === 'hard' ? 8 : 6;
  const playerHp = Math.round(30 * (2 - diff.hpMul * 0.5));
  const enemyArch = {
    ...rng.pick(DICE_ENEMIES),
    dice: opts.difficulty === 'easy' ? 2 : opts.difficulty === 'hard' ? 4 : 3,
    aggression: opts.difficulty === 'easy' ? 0.85 : opts.difficulty === 'hard' ? 1 : 0.95,
  };
  const enemyHp = Math.max(
    20,
    Math.round(
      opts.difficulty === 'easy' ? rng.int(40, 46) : opts.difficulty === 'hard' ? rng.int(44, 54) : rng.int(42, 50)
    )
  );
  return {
    version: 1,
    seed: opts.seed,
    kind: 'dice',
    title: opts.title ?? `${theme.label}·骰子对决`,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: `${rounds} 轮骰子对决，击倒${enemyArch.name}`,
    description: `${theme.desc} 你在${theme.buildSkin.locale}的牌桌上与${enemyArch.name}掷骰对决：每轮选择强攻或守备，在 ${rounds} 轮内把对手生命削到 0。`,
    parsedFrom: opts.parsedFrom,
    rounds,
    sides,
    player: { hp: playerHp, dice: 3 },
    enemy: { ...enemyArch, hp: enemyHp },
  };
}
