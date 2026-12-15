import { useEffect, useRef, useState } from 'react';
import type { GridConfig } from '../../core/schema';
import { GridEngine, type Cell, type GridRun } from '../../core/engines/grid/engine';
import { THEME_MAP } from '../../core/content';
import { Btn, LogFeed, Meter, Panel } from '../shared';

interface Props {
  cfg: GridConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const CELL = 34;

export function GridGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<GridEngine | null>(null);
  if (!engineRef.current) engineRef.current = new GridEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const rerender = () => force((v) => v + 1);
  const run: GridRun = engine.run;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const walkingRef = useRef(false);
  const skin = THEME_MAP.get(cfg.theme)?.gridSkin;
  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }

  /* ---------- 渲染 ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const tiles = engine.tileGrid;

    for (let y = 0; y < cfg.height; y++) {
      for (let x = 0; x < cfg.width; x++) {
        const discovered = run.discovered[y]?.[x];
        const ch = tiles[y][x];
        // 底色
        ctx.fillStyle = discovered ? (ch === '#' ? '#10141c' : '#232a38') : '#05070b';
        ctx.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
        if (!discovered) continue;
        // 内容物
        let glyph = '';
        if (ch === 'D') glyph = '🚪';
        else if (ch === 'K') glyph = skin?.keyArt ?? '🗝';
        else if (ch === 'T') glyph = skin?.treasureArt ?? '💎';
        else if (ch === 'I') glyph = '🎁';
        else if (ch === 'E') glyph = skin?.exitArt ?? '🚪';
        if (glyph) {
          ctx.font = '20px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyph, x * CELL + CELL / 2, y * CELL + CELL / 2);
        }
      }
    }

    // 烟雾
    for (const s of run.smokeClouds) {
      ctx.fillStyle = 'rgba(180,190,210,0.5)';
      ctx.beginPath();
      ctx.arc(s.x * CELL + CELL / 2, s.y * CELL + CELL / 2, CELL * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }

    // 守卫视野
    for (const g of run.guards) {
      const cells: Cell[] = engine.guardVisionCells(g);
      ctx.fillStyle = g.alerted ? 'rgba(255,80,80,0.22)' : 'rgba(255,210,90,0.14)';
      for (const c of cells) {
        ctx.fillRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 3, CELL - 3);
      }
    }

    // 守卫
    for (const g of run.guards) {
      const px = g.x * CELL + CELL / 2,
        py = g.y * CELL + CELL / 2;
      ctx.font = '22px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(skin?.guardArt ?? '🗿', px, py);
      // 朝向指示
      ctx.fillStyle = g.alerted ? '#ff5555' : '#ffd257';
      ctx.beginPath();
      ctx.arc(px + g.dirX * 12, py + g.dirY * 12, 3.4, 0, Math.PI * 2);
      ctx.fill();
      // 疑心条
      if (g.suspicion > 0) {
        ctx.fillStyle = '#333';
        ctx.fillRect(px - 13, py - CELL * 0.72, 26, 4);
        ctx.fillStyle = g.suspicion > 66 ? '#ff4d4d' : g.suspicion > 33 ? '#ffb84d' : '#ffe97d';
        ctx.fillRect(px - 13, py - CELL * 0.72, 26 * Math.min(1, g.suspicion / 100), 4);
      }
    }

    // 出口高亮(宝物集齐时)
    if (run.treasures >= cfg.requireTreasures) {
      for (let y = 0; y < cfg.height; y++)
        for (let x = 0; x < cfg.width; x++) {
          if (tiles[y][x] === 'E') {
            ctx.strokeStyle = '#5ef2a0';
            ctx.lineWidth = 2;
            ctx.strokeRect(x * CELL + 2, y * CELL + 2, CELL - 5, CELL - 5);
          }
        }
    }

    // 玩家
    const px = run.player.x * CELL + CELL / 2,
      py = run.player.y * CELL + CELL / 2;
    if (run.cloakTurns > 0) {
      ctx.globalAlpha = 0.45;
    }
    ctx.font = '22px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🕵️', px, py);
    ctx.globalAlpha = 1;
  });

  /* ---------- 输入 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (run.phase !== 'playing') return;
      const map: Record<string, Cell> = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        w: { x: 0, y: -1 },
        s: { x: 0, y: 1 },
        a: { x: -1, y: 0 },
        d: { x: 1, y: 0 },
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        walkingRef.current = false;
        doMove(dir.x, dir.y);
      } else if (e.key === ' ') {
        e.preventDefault();
        engine.wait();
        rerender();
      } else if (e.key === 'q') {
        engine.useSmoke();
        rerender();
      } else if (e.key === 'e') {
        engine.useCloak();
        rerender();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const doMove = (dx: number, dy: number) => {
    engine.move(dx, dy);
    rerender();
  };

  /** 点击寻路：BFS 避墙(可开门)，逐格走，遇险即停 */
  const clickCell = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (run.phase !== 'playing' || walkingRef.current) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const scale = (cfg.width * CELL) / rect.width;
    const cx = Math.floor(((e.clientX - rect.left) * scale) / CELL);
    const cy = Math.floor(((e.clientY - rect.top) * scale) / CELL);
    const path = bfsPathTo(engine, { x: cx, y: cy });
    if (!path || !path.length) return;
    walkingRef.current = true;
    const step = () => {
      if (!walkingRef.current || engine.run.phase !== 'playing') {
        walkingRef.current = false;
        return;
      }
      const next = path.shift();
      if (!next) {
        walkingRef.current = false;
        return;
      }
      const dx = next.x - engine.run.player.x,
        dy = next.y - engine.run.player.y;
      if (Math.abs(dx) + Math.abs(dy) !== 1) {
        walkingRef.current = false;
        return;
      }
      // 前方危险(守卫可见/守卫所在)则停下
      const danger = engine.run.guards.some((g) => {
        if (g.x === next.x && g.y === next.y) return true;
        return engine.guardVisionCells(g).some((c) => c.x === next.x && c.y === next.y);
      });
      if (danger) {
        walkingRef.current = false;
        rerender();
        return;
      }
      engine.move(dx, dy);
      rerender();
      if (path.length) setTimeout(step, 130);
      else walkingRef.current = false;
    };
    step();
  };

  const seen = engine.anyGuardSeesPlayer() !== null;

  return (
    <div className="gridgame">
      <div className="game-topbar">
        <Btn
          variant="ghost"
          onClick={() => {
            walkingRef.current = false;
            onExit();
          }}
        >
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          回合 {run.turn} · 种子 {cfg.seed}
        </div>
        <Btn
          variant="ghost"
          onClick={() => {
            walkingRef.current = false;
            onRestart();
          }}
        >
          重开
        </Btn>
      </div>

      <div className="gridgame-main">
        <div className="gridgame-canvas-wrap">
          <canvas
            ref={canvasRef}
            width={cfg.width * CELL}
            height={cfg.height * CELL}
            onClick={clickCell}
            className={seen ? 'canvas-danger' : ''}
          />
          <div className="grid-help">
            方向键/WASD 移动 · 空格 蛰伏 · Q 烟雾弹 · E 斗篷 · 也可点击目标格自动寻路(遇险即停)
          </div>
        </div>

        <div className="gridgame-side">
          <Panel>
            <div className="panel-title">🎯 任务</div>
            <div className="mission-line">
              {skin?.treasureName ?? '宝物'}{' '}
              <b>
                {run.treasures}/{cfg.requireTreasures}
              </b>
            </div>
            <Meter value={run.treasures} max={cfg.requireTreasures} color="#5ef2a0" compact />
            <div className="mission-line">
              🗝 钥匙 ×{run.keys} · 出口{run.treasures >= cfg.requireTreasures ? '已解锁' : '需集齐宝物'}
            </div>
            <Meter value={run.stamina} max={cfg.stamina} color="#6fc3ff" label="体力" />
            <div className="item-row">
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.useSmoke();
                  rerender();
                }}
                disabled={run.items.smoke <= 0}
              >
                💨 烟雾弹 ×{run.items.smoke}
              </Btn>
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.useCloak();
                  rerender();
                }}
                disabled={run.items.cloak <= 0}
              >
                🎽 斗篷 ×{run.items.cloak}
              </Btn>
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.wait();
                  rerender();
                }}
              >
                ⏳ 蛰伏
              </Btn>
            </div>
            <div className={`alert-line ${seen ? 'alert-on' : ''}`}>
              {seen
                ? '⚠ 你正暴露在守卫视野中！'
                : engine.maxSuspicion() > 0
                  ? '……守卫起疑了，找个阴影躲躲'
                  : '目前未被察觉'}
            </div>
          </Panel>

          <Panel>
            <div className="panel-title">👁 守卫状态</div>
            {run.guards.map((g) => (
              <div key={g.id} className="guard-line">
                <span>
                  {skin?.guardArt ?? '🗿'} {g.name}
                </span>
                <div className="guard-susp">
                  <div
                    className="guard-susp-fill"
                    style={{
                      width: `${Math.min(100, g.suspicion)}%`,
                      background: g.suspicion > 66 ? '#ff4d4d' : '#ffb84d',
                    }}
                  />
                </div>
              </div>
            ))}
          </Panel>

          <Panel>
            <div className="panel-title">📡 行动记录</div>
            <LogFeed log={run.log} height={170} />
          </Panel>
        </div>
      </div>

      {run.outcome && (
        <div className="overlay">
          <div className="overlay-title big">{run.outcome === 'win' ? '🏆 满载而归！' : '💀 任务失败'}</div>
          <div className="dim">
            {run.outcome === 'win'
              ? `带走 ${run.treasures} 件${skin?.treasureName ?? '宝物'}，用时 ${run.turn} 回合。`
              : run.loseReason}
          </div>
          <div className="overlay-row">
            <Btn
              variant="primary"
              onClick={() => {
                walkingRef.current = false;
                onRestart();
              }}
            >
              再潜一次(新种子)
            </Btn>
            <Btn
              onClick={() => {
                walkingRef.current = false;
                onExit();
              }}
            >
              返回大厅
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

function bfsPathTo(engine: GridEngine, target: Cell): Cell[] | null {
  const W = engine.cfg.width,
    H = engine.cfg.height;
  const tiles = engine.tileGrid;
  if (target.x < 0 || target.y < 0 || target.x >= W || target.y >= H) return null;
  const start = engine.run.player;
  const prev = new Map<number, number>();
  const sk = start.y * W + start.x;
  const q = [sk];
  const seen = new Set([sk]);
  while (q.length) {
    const cur = q.shift()!;
    if (cur === target.y * W + target.x) {
      const path: Cell[] = [];
      let k = cur;
      while (k !== sk) {
        path.push({ x: k % W, y: Math.floor(k / W) });
        k = prev.get(k)!;
      }
      return path.reverse();
    }
    const cx = cur % W,
      cy = Math.floor(cur / W);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx,
        ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = tiles[ny][nx];
      if (t === '#') continue;
      const nk = ny * W + nx;
      if (seen.has(nk)) continue;
      seen.add(nk);
      prev.set(nk, cur);
      q.push(nk);
    }
  }
  return null;
}
