import { bar } from '../../core/resultArt';
import { variantOf } from '../../core/variants';
import { useRef, useState } from 'react';
import type { DiceConfig } from '../../core/schema';
import { DiceEngine } from '../../core/engines/dice/engine';
import { diceForecast } from '../../core/engines/dice/game';
import type { DiceAction, DiceRun } from '../../core/engines/dice/engine';
import { Btn, LogFeed, Meter, Panel, EndOverlay } from '../shared';
import { PixelIcon } from '../pixelIcons';
import { playSfx } from '../audio';

interface Props {
  cfg: DiceConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const ACTION_HINT = '蓄力：下一轮每颗骰子 +2（最多 +6）。';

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
  const [hit, setHit] = useState({ deal: 0, take: 0, key: 0 });
  const next = diceForecast(cfg, run);
  const act = (action: DiceAction) => {
    playSfx('dice');
    const foeHp = run.enemyHp;
    const myHp = run.playerHp;
    engine.act(action);
    setHit((h) => ({ deal: foeHp - engine.run.enemyHp, take: myHp - engine.run.playerHp, key: h.key + 1 }));
    force((v) => v + 1);
  };
  return (
    <div className="dicegame">
      {hit.key > 0 && (
        <div key={hit.key} className={`dice-hit ${hit.take > 0 ? 'dice-hit-hurt' : ''}`} aria-live="polite">
          {hit.deal > 0 && <b className="dice-hit-deal">打中 -{hit.deal}</b>}
          {hit.take > 0 && <b className="dice-hit-take">挨打 -{hit.take}</b>}
          {hit.deal === 0 && hit.take === 0 && <b>毫发无伤</b>}
        </div>
      )}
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
        <Panel className="dice-arena">
          <div className="panel-title dice-foe">
            <span>
              <PixelIcon name="dice" size={14} /> 对手 · {cfg.enemy.name}
            </span>
            <span className="dice-aggr">力度 {Math.round(cfg.enemy.aggression * 100)}%</span>
          </div>
          <Meter value={run.enemyHp} max={cfg.enemy.hp} color="#e06666" label={`对手生命`} />
          <Meter value={run.playerHp} max={cfg.player.hp} color="#6fa8dc" label="你的生命" />
          <div className="dice-tray">
            <span className="dice-tray-label">
              你的点数
              <em>
                {cfg.player.dice} 颗 {cfg.sides} 面骰
              </em>
            </span>
            <div key={run.round} className="dice-big-row dice-roll">
              {run.playerRoll.map((v, i) => (
                <DieBig key={i} value={v} />
              ))}
              {run.chargeBonus > 0 && <span className="dice-bonus">+ 蓄力 {run.chargeBonus}</span>}
            </div>
            <b className="dice-total">{next.mine}</b>
          </div>
          <div className="dice-tray dice-tray-enemy">
            <span className="dice-tray-label">
              对手来袭
              <em>点数打 {Math.round(cfg.enemy.aggression * 100)}%</em>
            </span>
            <div className="dice-big-row dice-big-enemy">
              {run.enemyRoll.map((v, i) => (
                <DieBig key={i} value={v} />
              ))}
            </div>
            <b className="dice-total">{next.foe}</b>
          </div>
          <div className="dice-actions">
            <Btn variant="primary" disabled={run.phase !== 'choose'} onClick={() => act('strike')}>
              <PixelIcon name="fire" size={14} /> 强攻
              <small>
                打 {next.strike.deal} · 挨 {next.strike.take}
              </small>
            </Btn>
            <Btn disabled={run.phase !== 'choose'} onClick={() => act('guard')}>
              <PixelIcon name="lock" size={13} /> 守备
              <small>
                {next.guard.deal > 0 && `弹 ${next.guard.deal} · `}挨 {next.guard.take}
              </small>
            </Btn>
            <Btn disabled={run.phase !== 'choose'} onClick={() => act('charge')}>
              <PixelIcon name="spark" size={13} /> 蓄力
              <small>下轮更猛 · 挨 {next.charge.take}</small>
            </Btn>
          </div>
          <p className="dice-hint">{ACTION_HINT}</p>
          {run.outcome && (
            <p className="dice-outcome">
              {run.outcome === 'win' ? '你赢了！' : `失败：${run.loseReason ?? '再来一局'}`}
            </p>
          )}
        </Panel>
        <Panel className="dice-log">
          <div className="panel-title">
            <PixelIcon name="card" size={14} /> 对战记录
          </div>
          {run.log.length <= 1 && (
            <div className="log-empty-hint">
              每轮在左侧选择「强攻 / 守备 / 蓄力」，这里会逐条记下双方点数、伤害与剩余生命。
            </div>
          )}
          <LogFeed log={run.log} height={9999} />
          <div className="dice-guide">
            <b>规则速查</b>
            <span>强攻：你的点数就是本次伤害，先击倒对手者胜。</span>
            <span>守备：用你的点数抵消敌方来袭；不守备会吃反击。</span>
            <span>蓄力：下一轮每颗骰子 +2，最多 +6。</span>
          </div>
          <div className="dice-guide">
            <b>对手档案</b>
            <span>
              {cfg.enemy.name} · 力度 {Math.round(cfg.enemy.aggression * 100)}% · 每轮 {cfg.enemy.dice}d{cfg.sides}
            </span>
            {cfg.variant && cfg.variant !== 'classic' && <span>本局规则：{variantOf(cfg).rule}。</span>}
            <span>胜利条件：在 {cfg.rounds} 轮内先把对手生命打到 0。</span>
          </div>
        </Panel>
      </div>
      {run.outcome && (
        <EndOverlay
          win={run.outcome === 'win'}
          seed={cfg.seed}
          art={`我 ${bar(run.playerHp, cfg.player.hp)}\n敌 ${bar(run.enemyHp, cfg.enemy.hp, '🟥')}`}
          title={run.outcome === 'win' ? '赌局大胜' : '赌局失利'}
          lines={[
            `第 ${Math.min(run.round, cfg.rounds)}/${cfg.rounds} 轮`,
            `你的生命 ${Math.max(0, run.playerHp)} / ${cfg.player.hp}`,
            `对手生命 ${Math.max(0, run.enemyHp)} / ${cfg.enemy.hp}`,
            ...(run.loseReason ? [run.loseReason] : []),
          ]}
          onRestart={onRestart}
          onExit={onExit}
        />
      )}
    </div>
  );
}

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieBig({ value }: { value: number }) {
  const pips = PIPS[value];
  if (!pips) {
    return (
      <span className="dice-big dice-big-num" aria-label={`点数 ${value}`}>
        {value}
      </span>
    );
  }
  return (
    <span className="dice-big" aria-label={`点数 ${value}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={pips.includes(i) ? 'dice-pip' : 'dice-pip dice-pip-empty'} />
      ))}
    </span>
  );
}
