import type { DiceConfig } from '../schema';
import { Rng, clamp } from '../rng';
import { DIFFICULTY_PRESETS } from '../content';
import { themeOf, type GenOptions } from './options';
import { genText } from './textGen';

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
  // 骰子对决单独校准：玩家每轮 3d6(均值 10.5) 远高于敌方 2-4 骰，
  // 旧版 easy 敌方 40–46 血导致机器人 60/60 全胜。目标胜率 easy 70–85% / normal 40–60% / hard 15–35%。
  // E4.1 接入 boardgame.io MCTSBot 后发现：同一配置下高手代理（MCTS 200 次迭代）在 easy 约 97%，
  // 几乎必胜；把 easy 敌方生命再抬约 4%（54–60 → 56–62），启发式 bot 约 72%、MCTS 约 93%，两边都不再 100%。
  const playerHp = opts.difficulty === 'easy' ? 36 : Math.round(30 * (2 - diff.hpMul * 0.5));
  const enemyArch = {
    ...rng.pick(DICE_ENEMIES),
    dice: opts.difficulty === 'easy' ? 2 : opts.difficulty === 'hard' ? 4 : 3,
    aggression: opts.difficulty === 'easy' ? 0.85 : opts.difficulty === 'hard' ? 1 : 0.95,
  };
  const enemyHp = Math.max(
    20,
    Math.round(
      opts.difficulty === 'easy' ? rng.int(56, 62) : opts.difficulty === 'hard' ? rng.int(34, 44) : rng.int(48, 54)
    )
  );
  const text = genText('dice', opts.seed, theme, {
    rounds: String(rounds),
    sides: String(sides),
    enemy: [enemyArch.name],
  });
  return {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'dice',
    title: opts.title ?? text.title,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: text.tagline,
    description: text.description,
    parsedFrom: opts.parsedFrom,
    rounds,
    sides,
    player: { hp: playerHp, dice: 3 },
    enemy: { ...enemyArch, hp: enemyHp },
  };
}
