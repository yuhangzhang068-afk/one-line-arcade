import { useEffect, useRef, useState } from 'react';
import type { GridConfig } from '../../core/schema';
import { GridEngine, type Cell, type GridRun } from '../../core/engines/grid/engine';
import { THEME_MAP } from '../../core/content';
import { Btn, LogFeed, Meter, Panel, EndOverlay } from '../shared';
import { ICON_BITMAPS, PixelIcon, toIconName, type IconName } from '../pixelIcons';
import { playSfx } from '../audio';

interface Props {
  cfg: GridConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const CELL = 42;
/** 窄屏只显示玩家周围 9×9，格子才看得清、点得准。 */
const VIEW = 9;

/** 在 Canvas 上按像素网格绘制 8×8 图标，避免任何字体/emoji 依赖。 */
function drawPixelIcon(
  ctx: CanvasRenderingContext2D,
  name: string,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  const icon: IconName = toIconName(name, 'hut');
  const rows = ICON_BITMAPS[icon];
  const px = size / 8;
  ctx.fillStyle = color;
  rows.forEach((row, y) => {
    row.split('').forEach((ch, x) => {
      if (ch === '#')
        ctx.fillRect(
          Math.round(cx - size / 2 + x * px),
          Math.round(cy - size / 2 + y * px),
          Math.ceil(px),
          Math.ceil(px)
        );
    });
  });
}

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
  const narrow = typeof window !== 'undefined' && window.innerWidth < 700;
  const viewW = narrow ? Math.min(VIEW, cfg.width) : cfg.width;
  const viewH = narrow ? Math.min(VIEW, cfg.height) : cfg.height;
  const follow = (p: number, size: number, view: number) =>
    Math.max(0, Math.min(size - view, p - Math.floor(view / 2)));
  const camX = follow(run.player.x, cfg.width, viewW);
  const camY = follow(run.player.y, cfg.height, viewH);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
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
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(-camX * CELL, -camY * CELL);
    const tiles = engine.tileGrid;

    for (let y = 0; y < cfg.height; y++) {
      for (let x = 0; x < cfg.width; x++) {
        const discovered = run.discovered[y]?.[x];
        const ch = tiles[y][x];
        // 底色（深色主题下也保证棋盘与页面背景有足够明度差）
        ctx.fillStyle = discovered ? (ch === '#' ? '#1e2738' : '#33405a') : '#182133';
        ctx.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
        ctx.strokeStyle = discovered ? 'rgba(244,234,214,0.18)' : 'rgba(244,234,214,0.09)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 2, CELL - 2);
        if (!discovered) continue;
        // 内容物（全部用原创像素图标绘制）
        let icon = '';
        if (ch === 'D') icon = 'door';
        else if (ch === 'K') icon = skin?.keyArt ?? 'key';
        else if (ch === 'T') icon = skin?.treasureArt ?? 'gem';
        else if (ch === 'I') icon = 'gift';
        else if (ch === 'E') icon = skin?.exitArt ?? 'door';
        if (icon) drawPixelIcon(ctx, icon, x * CELL + CELL / 2, y * CELL + CELL / 2, 24, '#f4ead6');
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
      ctx.fillStyle = g.alerted ? 'rgba(255, 96, 96, 0.5)' : 'rgba(255, 206, 64, 0.58)';
      ctx.strokeStyle = g.alerted ? 'rgba(255, 160, 160, 0.9)' : 'rgba(255, 232, 140, 0.9)';
      ctx.lineWidth = 2;
      for (const c of cells) {
        ctx.fillRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 3, CELL - 3);
        ctx.strokeRect(c.x * CELL + 2, c.y * CELL + 2, CELL - 5, CELL - 5);
      }
    }

    // 守卫
    for (const g of run.guards) {
      const px = g.x * CELL + CELL / 2,
        py = g.y * CELL + CELL / 2;
      drawPixelIcon(ctx, skin?.guardArt ?? 'golm', px, py, 26, g.alerted ? '#ff6a1a' : '#f0c15a');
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
    drawPixelIcon(ctx, 'spy', px, py, 26, '#9bff5a');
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
        playSfx('grid');
        rerender();
      } else if (e.key === 'q') {
        engine.useSmoke();
        playSfx('grid');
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
    if (engine.run.phase !== 'playing') return;
    engine.move(dx, dy);
    playSfx('grid');
    rerender();
  };

  /** 点击寻路：BFS 避墙(可开门)，逐格走，遇险即停 */
  const clickCell = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    if (run.phase !== 'playing' || walkingRef.current) return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const scale = (viewW * CELL) / rect.width;
    const cx = camX + Math.floor(((e.clientX - rect.left) * scale) / CELL);
    const cy = camY + Math.floor(((e.clientY - rect.top) * scale) / CELL);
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
      playSfx('grid');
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
            width={viewW * CELL}
            height={viewH * CELL}
            onClick={clickCell}
            onTouchStart={(e) => {
              touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
              swipedRef.current = false;
            }}
            onTouchEnd={(e) => {
              const from = touchRef.current;
              if (!from) return;
              const dx = e.changedTouches[0].clientX - from.x;
              const dy = e.changedTouches[0].clientY - from.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
              swipedRef.current = true;
              walkingRef.current = false;
              if (Math.abs(dx) > Math.abs(dy)) doMove(Math.sign(dx), 0);
              else doMove(0, Math.sign(dy));
            }}
            className={seen ? 'canvas-danger' : ''}
          />
          <div className="grid-dpad" aria-label="方向键">
            <button type="button" className="grid-dpad-btn dpad-up" aria-label="上移" onClick={() => doMove(0, -1)}>
              ↑ 上
            </button>
            <button type="button" className="grid-dpad-btn dpad-left" aria-label="左移" onClick={() => doMove(-1, 0)}>
              ← 左
            </button>
            <button type="button" className="grid-dpad-btn dpad-right" aria-label="右移" onClick={() => doMove(1, 0)}>
              → 右
            </button>
            <button type="button" className="grid-dpad-btn dpad-down" aria-label="下移" onClick={() => doMove(0, 1)}>
              ↓ 下
            </button>
          </div>
          <div className="grid-legend">
            <span>
              <i className="gdot gdot-me" /> 你
            </span>
            <span>
              <i className="gdot gdot-guard" /> 守卫
            </span>
            <span>
              <i className="gdot gdot-loot" /> {skin?.treasureName ?? '宝物'}/出口
            </span>
            <span>
              <i className="gdot gdot-floor" /> 探明地面
            </span>
            <span>
              <i className="gdot gdot-fog" /> 未探明
            </span>
          </div>
          <div className="grid-help">
            <span className="help-desktop">
              方向键/WASD 移动 · 空格 蛰伏 · Q 烟雾弹 · E 斗篷 · 也可点击目标格自动寻路（遇险即停）
            </span>
            <span className="help-touch">点目标格自动寻路（遇险即停），或用下方方向键逐格移动；道具见任务卡。</span>
          </div>
        </div>

        <div className="gridgame-side">
          <Panel>
            <div className="panel-title">
              <PixelIcon name="targ" size={14} /> 任务
            </div>
            <div className="mission-line">
              目标：取回{skin?.treasureName ?? '宝物'}{' '}
              <b>
                {run.treasures}/{cfg.requireTreasures}
              </b>
            </div>
            <Meter value={run.treasures} max={cfg.requireTreasures} color="#5ef2a0" compact />
            <div className="mission-line">
              <PixelIcon name="key" size={12} /> 钥匙 ×{run.keys}（开门用） · 出口
              {run.treasures >= cfg.requireTreasures
                ? '已解锁，走到出口即撤离'
                : `集齐 ${cfg.requireTreasures} 件${skin?.treasureName ?? '宝物'}即解锁`}
            </div>
            <Meter value={run.stamina} max={cfg.stamina} color="#6fc3ff" label="体力" />
            <div className="item-row">
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.useSmoke();
                  playSfx('grid');
                  rerender();
                }}
                disabled={run.items.smoke <= 0}
              >
                <PixelIcon name="smok" size={13} /> 烟雾弹 ×{run.items.smoke}
              </Btn>
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.useCloak();
                  rerender();
                }}
                disabled={run.items.cloak <= 0}
              >
                <PixelIcon name="cap" size={13} /> 斗篷 ×{run.items.cloak}
              </Btn>
              <Btn
                onClick={() => {
                  walkingRef.current = false;
                  engine.wait();
                  playSfx('grid');
                  rerender();
                }}
              >
                <PixelIcon name="smok" size={13} /> 蛰伏
              </Btn>
            </div>
            <div className={`alert-line ${seen ? 'alert-on' : ''}`}>
              {seen
                ? '你正暴露在守卫视野中！'
                : engine.maxSuspicion() > 0
                  ? '……守卫起疑了，找个阴影躲躲'
                  : '目前未被察觉'}
            </div>
          </Panel>

          <Panel>
            <div className="panel-title">
              <PixelIcon name="eye" size={14} /> 守卫状态
            </div>
            {run.guards.map((g) => (
              <div key={g.id} className="guard-line">
                <span>
                  <PixelIcon name={toIconName(skin?.guardArt, 'golm')} size={14} /> {g.name}
                  <em className="guard-meta">
                    视野 {engine.guardVisionCells(g).length} 格 · 起疑 {Math.round(g.suspicion)}%
                  </em>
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

          <Panel className="gridgame-log">
            <div className="panel-title">
              <PixelIcon name="rdar" size={14} /> 行动记录
            </div>
            {run.log.length <= 1 && (
              <div className="log-empty-hint">移动、拾取或惊动守卫后，这里会逐条记下你的行动与守卫反应。</div>
            )}
            <LogFeed
              log={run.log.map((l) => ({
                ...l,
                text: l.text.split('宝物').join(skin?.treasureName ?? '宝物'),
              }))}
              height={9999}
            />
            <div className="grid-guide">
              <b>潜行须知</b>
              <span>
                亮黄描边格 = 守卫视野，
                {cfg.variant === 'ghost' ? '本局被看见一次就失败。' : '踏入涨起疑；起疑满 100 即暴露。'}
                {cfg.variant === 'dark' && '走过的地方不记地图。'}
              </span>
              <span>
                烟雾弹 ×{run.items.smoke} 遮住脚下，斗篷 ×{run.items.cloak} 隐身，都管两步（含使用这步）；钥匙开门。
              </span>
              <span>
                集齐 {cfg.requireTreasures} 件{skin?.treasureName ?? '宝物'}后走到出口即可撤离。
              </span>
            </div>
          </Panel>
        </div>
      </div>

      {run.outcome && (
        <EndOverlay
          win={run.outcome === 'win'}
          seed={cfg.seed}
          art={`${'💎'.repeat(run.treasures)}${'▫️'.repeat(Math.max(0, cfg.requireTreasures - run.treasures))} ${run.turn} 步`}
          title={run.outcome === 'win' ? '满载而归' : '任务失败'}
          lines={[
            run.outcome === 'win'
              ? `带走 ${run.treasures} 件${skin?.treasureName ?? '宝物'}`
              : (run.loseReason ?? '行动失败'),
            `用时 ${run.turn} 回合`,
          ]}
          onRestart={() => {
            walkingRef.current = false;
            onRestart();
          }}
          onExit={() => {
            walkingRef.current = false;
            onExit();
          }}
          restartLabel="再潜一次（新种子）"
        />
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
