import { useRef, useState } from 'react';
import type { DiceConfig } from '../../core/schema';
import { DiceEngine } from '../../core/engines/dice/engine';
import type { DiceAction, DiceRun } from '../../core/engines/dice/engine';
import { Btn, LogFeed, Meter, Panel } from '../shared';

interface Props {
  cfg: DiceConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const ACTION_LABEL: Record<DiceAction, string> = { strike: '⚔ 强攻', guard: '🛡 守备', charge: '✨ 蓄力' };

export function DiceGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<DiceEngine | null>(null);
  if (!engineRef.current) engineRef.current = new DiceEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const run: DiceRun = engine.run;
  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }
  const act = (action: DiceAction) => {
    engine.act(action);
    force((v) => v + 1);
  };
  return (
    <div className="dicegame">
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          第 {Math.min(run.round, cfg.rounds)}/{cfg.rounds} 轮 · {cfg.player.dice}d{cfg.sides} · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>
      <div className="dicegame-main">
        <Panel>
          <div className="panel-title">🎲 骰子对决 · {cfg.enemy.name}</div>
          <Meter value={run.enemyHp} max={cfg.enemy.hp} color="#e06666" label={`${cfg.enemy.name} 生命`} />
          <Meter value={run.playerHp} max={cfg.player.hp} color="#6fa8dc" label="你的生命" />
          <p>
            你的点数：<b>{run.playerRoll.join(' + ')}</b>
            {run.chargeBonus ? ` + 蓄力 ${run.chargeBonus}` : ''}
          </p>
          <p>
            敌方点数：<b>{run.enemyRoll.join(' + ')}</b>（侵略性 {(cfg.enemy.aggression * 100).toFixed(0)}%）
          </p>
          <div className="dice-actions">
            {(Object.keys(ACTION_LABEL) as DiceAction[]).map((a) => (
              <Btn key={a} variant="primary" disabled={run.phase !== 'choose'} onClick={() => act(a)}>
                {ACTION_LABEL[a]}
              </Btn>
            ))}
          </div>
          {run.outcome && (
            <p className="dice-outcome">
              {run.outcome === 'win' ? '🏆 你赢了！' : `💀 失败：${run.loseReason ?? '再来一局'}`}
            </p>
          )}
        </Panel>
        <Panel>
          <div className="panel-title">📜 对战记录</div>
          <LogFeed log={run.log} height={260} />
        </Panel>
      </div>
    </div>
  );
}
