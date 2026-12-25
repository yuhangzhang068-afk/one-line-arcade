/** 卡带：一盒由种子程序化生成像素标签插画的游戏卡带（原创 SVG，无 emoji）。 */
import type { GameKind } from '../core/schema';
import { PixelIcon } from './pixelIcons';

const KIND_LABEL: Record<GameKind, string> = {
  card: '卡牌构筑',
  build: '经营策略',
  grid: '潜行探索',
  dice: '骰子对决',
  rhythm: '节奏打击',
  puzzle: '点灯解谜',
};

const KIND_PALETTE: Record<GameKind, string[]> = {
  card: ['#2f5d4a', '#f0c15a', '#e8dfc8', '#c24d2c'],
  build: ['#2f4f6d', '#f0c15a', '#d9e6ef', '#b8452a'],
  grid: ['#1f2326', '#9bff5a', '#d7d7cf', '#f0c15a'],
  dice: ['#5a2e1c', '#ff6a1a', '#f4ead6', '#9bff5a'],
  rhythm: ['#341c2a', '#ff9a3c', '#f4ead6', '#9bff5a'],
  puzzle: ['#1c2620', '#f0c15a', '#9bff5a', '#ff6a1a'],
};

function hash32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function Cartridge({
  seed,
  title,
  kind,
  size = 1,
}: {
  seed: number;
  title: string;
  kind: GameKind;
  size?: number;
}) {
  const rnd = hash32(seed);
  const pal = KIND_PALETTE[kind];
  const cols = 12;
  const rows = 8;
  const cells: { x: number; y: number; c: string }[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const r = rnd();
      // 程序化像素画：对称 + 稀疏，让每盒卡带标签都不一样
      const mx = x < cols / 2 ? x : cols - 1 - x;
      if (r > 0.42) cells.push({ x: mx, y, c: pal[Math.floor(rnd() * 2) + 1] });
      if (r > 0.78) cells.push({ x: cols - 1 - mx, y, c: pal[3] });
    }
  }
  const w = 220 * size;
  const h = 286 * size;
  return (
    <div className="cartridge" style={{ width: w, height: h }} data-kind={kind}>
      <div className="cartridge-shell">
        <div className="cartridge-notch" />
        <div className="cartridge-label">
          <div className="cartridge-label-top">
            <span className="cartridge-kind">
              <PixelIcon name="cartridge" size={11} /> {KIND_LABEL[kind]}
            </span>
            <span className="cartridge-seed">#{String(seed).slice(-5)}</span>
          </div>
          <svg className="cartridge-art" viewBox={`0 0 ${cols} ${rows}`} shapeRendering="crispEdges">
            <rect x="0" y="0" width={cols} height={rows} fill={pal[0]} />
            {cells.map((c, i) => (
              <rect key={i} x={c.x} y={c.y} width="1" height="1" fill={c.c} />
            ))}
          </svg>
          <div className="cartridge-title" title={title}>
            {title}
          </div>
          <div className="cartridge-foot">ONE-LINE ARCADE · 1 CART</div>
        </div>
        <div className="cartridge-grip" />
      </div>
    </div>
  );
}
