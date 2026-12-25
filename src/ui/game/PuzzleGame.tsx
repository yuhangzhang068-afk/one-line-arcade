import { bar } from '../../core/resultArt';
import { useRef, useState } from 'react';
import type { PuzzleConfig } from '../../core/schema';
import { variantOf } from '../../core/variants';
import { PuzzleEngine, applyToggle, puzzleSolved, solvePuzzle, type PuzzleRun } from '../../core/engines/puzzle/engine';
import { Btn, LogFeed, Panel, EndOverlay } from '../shared';
import { PixelIcon } from '../pixelIcons';
import { playSfx } from '../audio';

interface Props {
  cfg: PuzzleConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

export function PuzzleGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<PuzzleEngine | null>(null);
  if (!engineRef.current) engineRef.current = new PuzzleEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const run: PuzzleRun = engine.run;
  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }
  const [hint, setHint] = useState<{ x: number; y: number } | null>(null);
  const [hints, setHints] = useState(3);
  const [last, setLast] = useState<{ x: number; y: number; key: number } | null>(null);
  const askHint = () => {
    const step = solvePuzzle(run.grid, cfg.variant)[0];
    if (!step || hints <= 0) return;
    setHint(step);
    setHints(hints - 1);
  };
  const toggle = (x: number, y: number) => {
    setHint(null);
    setLast((l) => ({ x, y, key: (l?.key ?? 0) + 1 }));
    engine.toggle(x, y);
    playSfx('puzzle');
    force((v) => v + 1);
  };
  const lit = run.grid.reduce((sum, row) => sum + row.filter((v) => v === 1).length, 0);
  const total = run.size * run.size;
  // 翻转动画跟着本局规则走
  let flipped: number[][] | null = null;
  if (last) {
    flipped = run.grid.map((row) => row.map(() => 0));
    applyToggle(flipped, last.x, last.y, cfg.variant);
  }

  return (
    <div className="puzzlegame">
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          {cfg.size}×{cfg.size} 灯阵 · 基准解 {cfg.par} 步 · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>

      <div className="puzzle-main">
        <div className="puzzle-machine">
          <div className="puzzle-machine-head">
            <span>
              <PixelIcon name="spark" size={14} /> 机关灯阵
            </span>
            <span className="puzzle-lit-count">
              已亮 {lit}/{total}
            </span>
          </div>
          <div
            className="puzzle-board"
            style={{ ['--size' as string]: run.size }}
            role="grid"
            aria-label={`${run.size}乘${run.size}点灯解谜灯阵`}
          >
            {run.grid.map((row, y) =>
              row.map((v, x) => (
                <button
                  key={`${x}-${y}`}
                  className={`puzzle-cell ${v === 1 ? 'lit' : 'off'} ${hint?.x === x && hint.y === y ? 'puzzle-hint' : ''} ${
                    flipped?.[y][x] && last ? `puzzle-flip-${last.key % 2}` : ''
                  }`}
                  onClick={() => toggle(x, y)}
                  disabled={run.outcome !== null}
                  aria-label={`第 ${y + 1} 行第 ${x + 1} 列，${v === 1 ? '亮' : '灭'}`}
                >
                  <PixelIcon name="spark" size={run.size === 4 ? 26 : 34} />
                </button>
              ))
            )}
          </div>
          <Btn onClick={askHint} disabled={hints <= 0 || run.outcome !== null}>
            提示（{hints}）
          </Btn>
          <div className="puzzle-machine-foot">
            {run.outcome === 'win'
              ? '全部灯火点亮，机关解除。'
              : run.outcome === 'lose'
                ? '机关锁死，灯阵熄灭了。'
                : puzzleSolved(run.grid)
                  ? '灯阵全亮'
                  : '提示：先看清亮灭分布，再决定点击顺序；顶栏可随时重开。'}
          </div>
        </div>

        <Panel className="puzzle-hud">
          <div className="panel-title">
            <PixelIcon name="spark" size={14} /> 操作台
          </div>
          <div className="puzzle-counter">
            <span className="puzzle-counter-label">剩余点击</span>
            <b className={run.movesLeft <= 2 && !run.outcome ? 'puzzle-danger' : ''}>{run.movesLeft}</b>
            <span className="dim">/ {cfg.moves}</span>
          </div>
          <div className="puzzle-progress-label">
            <span>已亮灯火</span>
            <span>
              {lit}/{total}
            </span>
          </div>
          <div className="puzzle-progress">
            <div className="puzzle-progress-fill" style={{ width: `${(lit / total) * 100}%` }} />
          </div>
          <div className="puzzle-rules">
            <p>1. 点亮全部 {total} 盏灯。</p>
            <p>2. {variantOf(cfg).rule}。</p>
            <p>3. 点击次数耗尽仍未全亮即失败。</p>
          </div>
          <div className="puzzle-legend" aria-hidden="true">
            <span className="puzzle-legend-item">
              <i className="puzzle-legend-cell lit" />
              亮灯
            </span>
            <span className="puzzle-legend-item">
              <i className="puzzle-legend-cell off" />
              灭灯
            </span>
          </div>
          {run.log.length <= 1 && (
            <div className="log-empty-hint">点按任意灯格开始解谜；每次翻转与剩余点击都会记在这里。</div>
          )}
          <LogFeed log={run.log.slice(-8)} height={9999} />
        </Panel>
      </div>

      {run.outcome && (
        <EndOverlay
          win={run.outcome === 'win'}
          seed={cfg.seed}
          art={bar(run.movesUsed, cfg.moves, '🟨')}
          title={run.outcome === 'win' ? '机关解除' : '机关锁死'}
          lines={[
            `用了 ${run.movesUsed} 次点击（上限 ${cfg.moves}）`,
            `剩余 ${run.movesLeft} 次`,
            ...(run.loseReason ? [run.loseReason] : []),
          ]}
          onRestart={onRestart}
          onExit={onExit}
        />
      )}
    </div>
  );
}
