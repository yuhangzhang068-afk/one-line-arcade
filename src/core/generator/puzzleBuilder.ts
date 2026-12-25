/** 点灯解谜生成器：从全亮终局倒推合法灯阵，保证有解且步数上限足够。 */
import type { PuzzleConfig } from '../schema';
import { Rng } from '../rng';
import { themeOf, type GenOptions } from './options';
import { genText } from './textGen';
import { variantOf } from '../variants';
import { applyToggle, solvePuzzle } from '../engines/puzzle/engine';

export function buildPuzzleConfig(opts: GenOptions): PuzzleConfig {
  const rng = new Rng(`puzzlegen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  // 30 秒内能赢：默认 3×3、三步可解、留四步余量
  const easy = opts.difficulty === 'easy';
  const hard = opts.difficulty === 'hard';
  const size = hard ? 4 : 3;
  const want = easy ? 2 : hard ? 4 : 3;
  // 有些规则下随机点出来的灯阵一下就能解开：按真实最少步数挑，取最接近标称值的那张
  let rows: string[] = [];
  let par = 0;
  for (let attempt = 0; attempt < 40 && par < want; attempt++) {
    const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => 1));
    const cells = rng.shuffle(Array.from({ length: size * size }, (_, i) => i));
    for (const cell of cells.slice(0, want)) applyToggle(grid, cell % size, Math.floor(cell / size), opts.variant);
    const min = solvePuzzle(grid, opts.variant).length;
    if (min > par && min <= want) {
      par = min;
      rows = grid.map((r) => r.join(''));
    }
  }
  const moves = par + (easy ? 5 : hard ? 3 : 4);
  const text = genText('puzzle', opts.seed, theme, { size: String(size), moves: String(moves) });
  return {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'puzzle',
    title: opts.title ?? text.title,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: text.tagline,
    description:
      opts.variant && opts.variant !== 'classic'
        ? `${variantOf({ kind: 'puzzle', variant: opts.variant }).rule}。用不超过 ${moves} 次点击把 ${size}×${size} 盏灯全部点亮。`
        : text.description,
    parsedFrom: opts.parsedFrom,
    size,
    rows,
    moves,
    par,
  };
}
