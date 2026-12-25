import { bar } from '../../core/resultArt';
import { useEffect, useRef, useState } from 'react';
import type { RhythmConfig } from '../../core/schema';
import {
  RhythmEngine,
  rhythmAccuracy,
  rhythmBeatMs,
  rhythmNoteTimeMs,
  type RhythmRun,
} from '../../core/engines/rhythm/engine';
import { Btn, LogFeed, Meter, Panel, EndOverlay } from '../shared';
import { PixelIcon } from '../pixelIcons';
import { playSfx } from '../audio';

interface Props {
  cfg: RhythmConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const KEY_LABELS = ['D', 'F', 'J', 'K'];
const KEY_MAP: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, '1': 0, '2': 1, '3': 2, '4': 3 };

export function RhythmGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<RhythmEngine | null>(null);
  if (!engineRef.current) engineRef.current = new RhythmEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const run: RhythmRun = engine.run;
  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      // 切到后台或卡顿时只走一小步，回来接着演，不会一次漏掉一串
      const dt = Math.min(now - last, 100);
      last = now;
      engine.advance(dt);
      acc += dt;
      if (acc >= 32 || engine.run.outcome) {
        acc = 0;
        force((v) => v + 1);
      }
      if (!engine.run.outcome) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const lane = KEY_MAP[e.key.toLowerCase()];
      if (lane === undefined || lane >= cfg.lanes) return;
      e.preventDefault();
      engine.hit(lane);
      playSfx('rhythm');
      force((v) => v + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, cfg.lanes]);

  const press = (lane: number) => {
    engine.hit(lane);
    force((v) => v + 1);
  };

  const beatMs = rhythmBeatMs(cfg);
  const leadMs = cfg.leadInBeats * beatMs;
  const horizon = beatMs * 2.4;
  const now = run.elapsedMs;
  const countdown = now < leadMs ? Math.ceil((leadMs - now) / beatMs) : 0;
  const accuracy = rhythmAccuracy(run);
  const progress = Math.min(100, (now / Math.max(1, run.durationMs)) * 100);
  const laneKeys = KEY_LABELS.slice(0, cfg.lanes);

  return (
    <div className="rhythmgame">
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          {cfg.bpm} BPM · {cfg.lanes} 轨 · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>

      <div className="rhythm-stage-wrap">
        <div className="rhythm-stage" style={{ ['--lanes' as string]: cfg.lanes }}>
          <div className="rhythm-horizon" />
          <div className="rhythm-hitline" />
          {run.notes.map((n) => {
            if (n.state !== 'pending') return null;
            const t = rhythmNoteTimeMs(cfg, n.beat);
            const delta = t - now;
            if (delta > horizon || delta < -cfg.hitWindow * 1000) return null;
            // 音符从轨道上沿下方 6% 处生成，到判定线（78%）正好落点，下方留出键帽区
            const top = 78 - (delta / horizon) * 72;
            return (
              <div
                key={n.id}
                className={`rhythm-note ${delta <= cfg.hitWindow * 1000 ? 'near' : ''} ${n.bomb ? 'bomb' : ''}`}
                style={{
                  left: `${(n.lane / cfg.lanes) * 100}%`,
                  width: `${100 / cfg.lanes}%`,
                  top: `${top}%`,
                }}
              >
                <span className="rhythm-note-pill">
                  <PixelIcon name="music" size={20} />
                </span>
              </div>
            );
          })}
          <div className="rhythm-lanes">
            {Array.from({ length: cfg.lanes }, (_, lane) => (
              <button
                key={lane}
                className="rhythm-lane"
                aria-label={`轨道 ${lane + 1}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  press(lane);
                }}
              >
                <span className="rhythm-key">{laneKeys[lane]}</span>
              </button>
            ))}
          </div>
          {countdown > 0 && <div className="rhythm-count">{countdown}</div>}
          {run.combo > 0 && (
            <div key={run.hits} className="rhythm-pop" aria-hidden="true">
              {run.combo >= 10 ? '爆了！' : run.combo >= 5 ? '漂亮！' : '中！'} ×{run.combo}
            </div>
          )}
        </div>

        <Panel className="rhythm-hud">
          <div className="rhythm-score-row">
            <div>
              <div className="rhythm-stat-label">得分</div>
              <div className="rhythm-score">{run.score}</div>
            </div>
            <div>
              <div className="rhythm-stat-label">连击</div>
              <div className="rhythm-combo">{run.combo}</div>
            </div>
            <div>
              <div className="rhythm-stat-label">命中率</div>
              <div className="rhythm-acc">
                {Math.round(accuracy * 100)}%<span className="dim"> / 需 {Math.round(cfg.targetAccuracy * 100)}%</span>
              </div>
            </div>
          </div>
          <Meter value={run.lives} max={run.maxLives} color="#ff6a1a" label={`生命 ${run.lives}/${run.maxLives}`} />
          <div className="rhythm-progress-label">
            <span>曲目进度</span>
            <span>{Math.min(100, Math.round(progress))}%</span>
          </div>
          <div className="rhythm-progress">
            <div className="rhythm-progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="rhythm-detail">
            <span>命中 {run.hits}</span>
            <span>漏拍 {run.misses}</span>
            <span>空击 {run.stray}</span>
            <span>最高连击 {run.maxCombo}</span>
          </div>
          <div className="rhythm-keys-hint">
            键盘 {laneKeys.join(' / ')} 或点击轨道 · 支持数字键 1-{cfg.lanes}
          </div>
          <div className="rhythm-log-head">
            <span>节拍记录 · 最近 8 条</span>
            <span>已判定 {run.hits + run.misses + run.stray} 拍</span>
          </div>
          {run.log.length <= 1 && (
            <div className="log-empty-hint">
              敲击 {laneKeys.join(' / ')} 或点击轨道；命中、漏拍与连击会实时记在这里。
            </div>
          )}
          <LogFeed log={run.log.slice(-8)} height={9999} />
        </Panel>
      </div>

      {run.outcome && (
        <EndOverlay
          win={run.outcome === 'win'}
          seed={cfg.seed}
          art={bar(accuracy, 1, '🟪')}
          title={run.outcome === 'win' ? '演出成功' : '演出中断'}
          lines={[
            `得分 ${run.score}`,
            `命中率 ${Math.round(accuracy * 100)}%（要求 ${Math.round(cfg.targetAccuracy * 100)}%）`,
            `最高连击 ${run.maxCombo}`,
            ...(run.loseReason ? [run.loseReason] : []),
          ]}
          onRestart={onRestart}
          onExit={onExit}
        />
      )}
    </div>
  );
}
