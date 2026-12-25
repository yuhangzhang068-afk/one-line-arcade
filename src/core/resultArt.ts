/** 结算战绩的图样：发给朋友时一眼看懂打得怎么样，不带任何可剧透的解法。 */
const CAT_TILE: Record<string, string> = { food: '🟩', shop: '🟧', home: '🟦', fun: '🟪' };

/** 按比例画一条十格进度。 */
export function bar(value: number, max: number, tile = '🟩'): string {
  const full = max > 0 ? Math.round(Math.min(1, Math.max(0, value / max)) * 10) : 0;
  return tile.repeat(full) + '⬜'.repeat(10 - full);
}

/** 小镇按 3×3 画出各地块类别。 */
export function townArt(cats: (string | null)[]): string {
  const tiles = cats.map((c) => (c ? (CAT_TILE[c] ?? '⬛') : '⬜'));
  return [0, 3, 6].map((i) => tiles.slice(i, i + 3).join('')).join('\n');
}
