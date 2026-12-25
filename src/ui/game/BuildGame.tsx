import { townArt } from '../../core/resultArt';
import { useRef, useState } from 'react';
import type { BuildConfig } from '../../core/schema';
import { BuildEngine, CAT_LABEL, PAIR_HINT, TOWN_DAYS, catOf } from '../../core/engines/build/engine';
import { Btn, EndOverlay } from '../shared';
import { playSfx } from '../audio';

interface Props {
  cfg: BuildConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

export function BuildGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<BuildEngine | null>(null);
  if (!engineRef.current) engineRef.current = new BuildEngine(cfg);
  const engine = engineRef.current;
  const run = engine.run;
  const [picked, setPicked] = useState(0);
  const [pop, setPop] = useState<{ cell: number; text: string; key: number } | null>(null);
  const target = cfg.goal.target;
  const boomToday = engine.boom(run.day);
  const boomNext = engine.boom(run.day + 1);

  const place = (cell: number) => {
    const p = engine.preview(picked, cell);
    if (!p || !engine.place(picked, cell)) return;
    playSfx('build');
    setPop({ cell, text: `+${p.gain}${p.parts.length ? ` ${p.parts[p.parts.length - 1]}` : ''}`, key: run.day });
    setPicked(0);
    if (engine.run.outcome) onFinish(engine.run.outcome);
  };

  return (
    <div className="buildgame">
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          第 {Math.min(run.day, TOWN_DAYS)}/{TOWN_DAYS} 天 · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>

      <div className="town">
        <div className="town-score">
          <b key={run.score}>{run.score}</b>
          <span>/ {target} 人气</span>
          <i style={{ width: `${Math.min(100, (run.score / target) * 100)}%` }} />
        </div>
        <div className={`town-news ${boomToday ? 'town-boom' : ''}`}>
          {boomToday
            ? `今天是集市日：「${CAT_LABEL[boomToday]}」类得分翻倍！`
            : boomNext
              ? `预告：明天「${CAT_LABEL[boomNext]}」类翻倍`
              : PAIR_HINT}
        </div>

        <div className="town-board">
          {run.board.map((id, cell) => {
            // 翻新规则下已有建筑的格子也能盖
            const p = engine.preview(picked, cell);
            return (
              <button
                key={cell}
                className={`town-cell ${id ? `town-${catOf(id)}` : 'town-empty'} ${p && p.parts.length ? 'town-good' : ''}`}
                disabled={!p}
                onClick={() => place(cell)}
                aria-label={
                  id
                    ? `${engine.spec(id)?.name ?? id}${p ? `，可翻新，可得 ${p.gain}` : ''}`
                    : `空地 ${cell + 1}，可得 ${p?.gain ?? 0}`
                }
              >
                {id ? (
                  <>
                    <b>{CAT_LABEL[catOf(id)]}</b>
                    <small>{engine.spec(id)?.name}</small>
                    {p && <small>可翻新 +{p.gain}</small>}
                  </>
                ) : (
                  p && <em>+{p.gain}</em>
                )}
                {pop && pop.cell === cell && (
                  <span key={pop.key} className="town-pop">
                    {pop.text}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="town-offers">
          {run.offers.map((id, i) => (
            <button
              key={`${run.day}-${i}`}
              className={`town-offer town-${catOf(id)} ${i === picked ? 'town-picked' : ''}`}
              onClick={() => setPicked(i)}
              aria-pressed={i === picked}
            >
              <b>{CAT_LABEL[catOf(id)]}</b>
              <small>{engine.spec(id)?.name}</small>
            </button>
          ))}
        </div>
        <p className="town-help">
          ① 选一个建筑 ② 点一块{cfg.variant === 'rebuild' ? '地，盖过的也能翻新' : '空地'}（数字是能得的人气）·{' '}
          {PAIR_HINT}
        </p>
      </div>

      {run.outcome && (
        <EndOverlay
          win={run.outcome === 'win'}
          seed={cfg.seed}
          art={townArt(run.board.map((id) => (id ? catOf(id) : null)))}
          title={run.outcome === 'win' ? '小镇火了' : '人气不够'}
          lines={[`人气 ${run.score}（目标 ${target}）`, ...(run.loseReason ? [run.loseReason] : [])]}
          onRestart={onRestart}
          onExit={onExit}
        />
      )}
    </div>
  );
}
