import { useRef, useState } from 'react';
import type { BuildConfig } from '../../core/schema';
import { BuildEngine, resName } from '../../core/engines/build/engine';
import type { BuildRun } from '../../core/engines/build/engine';
import { THEME_MAP } from '../../core/content';
import { Btn, LogFeed, Meter, Panel } from '../shared';

interface Props {
  cfg: BuildConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

const RES_META: Record<string, { art: string; color: string }> = {
  gold: { art: '💰', color: '#e8b64c' },
  food: { art: '🌾', color: '#7fbf5e' },
  materials: { art: '🪵', color: '#b08050' },
  pop: { art: '🧑', color: '#6fa8dc' },
  prosperity: { art: '🏛', color: '#c9a7e8' },
};

export function BuildGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<BuildEngine | null>(null);
  if (!engineRef.current) engineRef.current = new BuildEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const rerender = () => force((v) => v + 1);
  const run: BuildRun = engine.run;

  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }

  const act = (fn: () => boolean) => {
    fn();
    rerender();
  };
  const theme = THEME_MAP.get(cfg.theme);
  const locale = theme?.buildSkin.locale ?? '定居点';

  const tradeRow = (res: 'food' | 'materials') => (
    <div className="trade-row" key={res}>
      <span>
        {RES_META[res].art} {resName(res)}{' '}
        <b className="dim">
          @
          {res === 'food'
            ? engine.buyPrice() + '/' + engine.sellPrice()
            : engine.matBuyPrice() + '/' + engine.matSellPrice()}
        </b>
      </span>
      <div className="trade-btns">
        <Btn onClick={() => act(() => engine.trade(res, 5, 'buy'))}>买5</Btn>
        <Btn onClick={() => act(() => engine.trade(res, 5, 'sell'))}>卖5</Btn>
        <Btn onClick={() => act(() => engine.trade(res, 10, 'sell'))}>卖10</Btn>
      </div>
      <span className="res-hold">持有 {res === 'food' ? run.res.food : run.res.materials}</span>
    </div>
  );

  return (
    <div className="buildgame">
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          回合 {Math.min(run.turn, cfg.turns)}/{cfg.turns} · {engine.goalText()} · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>

      <div className="buildgame-main">
        <div className="buildgame-left">
          {/* 资源栏 */}
          <div className="res-bar">
            <ResChip k="gold" v={run.res.gold} />
            <ResChip k="food" v={`${run.res.food}/${engine.foodCap()}`} />
            <ResChip k="materials" v={`${run.res.materials}/${engine.matCap()}`} />
            <ResChip k="pop" v={`${run.res.pop} (空闲${engine.freePop()})`} />
            <div className="res-chip goal-chip">
              🏛 繁荣度 <b>{run.res.prosperity}</b>
              {cfg.goal.metric === 'prosperity' && <span className="dim"> / 目标 {cfg.goal.target}</span>}
            </div>
          </div>
          <Meter
            value={cfg.goal.metric === 'prosperity' ? run.res.prosperity : 0}
            max={cfg.goal.target}
            color="#c9a7e8"
            compact
          />

          {/* 建造区 */}
          <Panel>
            <div className="panel-title">🏗 建造 —— {locale}</div>
            <div className="building-grid">
              {cfg.buildings.map((b) => {
                const err = engine.canBuild(b.id);
                const count = engine.placedCount(b.id);
                const costText = Object.entries(b.cost)
                  .map(([k, v]) => `${RES_META[k]?.art ?? ''}${v}`)
                  .join(' ');
                const outText = Object.entries(b.output)
                  .map(([k, v]) => `${RES_META[k]?.art ?? ''}+${v}`)
                  .join(' ');
                const upText = [
                  b.upkeep?.gold ? `💰-${b.upkeep.gold}` : '',
                  b.upkeep?.food ? `🌾-${b.upkeep.food}` : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div
                    key={b.id}
                    className={`building-card ${err ? 'disabled' : ''}`}
                    onClick={() => (err ? undefined : act(() => engine.build(b.id)))}
                  >
                    <div className="building-head">
                      <span className="building-art">{b.art}</span>
                      <span className="building-name">{b.name}</span>
                      <span className="building-count">
                        {count}/{b.maxCount}
                      </span>
                    </div>
                    <div className="building-text">{b.text}</div>
                    <div className="building-cost">
                      <span>{costText}</span>
                      {outText && <span className="good">{outText}</span>}
                      {upText && <span className="bad">{upText}</span>}
                      {b.workers > 0 && <span className="dim">👥{b.workers}</span>}
                    </div>
                    {err && <div className="building-err">{err}</div>}
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* 交易区 */}
          <Panel>
            <div className="panel-title">
              🏪 {locale}集市{' '}
              {engine.run.buildings.some((b) => b.specId === 'caravan') ? '· 驿站免税' : '· 有 20% 价差'}
            </div>
            {tradeRow('food')}
            {tradeRow('materials')}
          </Panel>
        </div>

        <div className="buildgame-side">
          <Panel>
            <div className="panel-title">📅 运营日志</div>
            <LogFeed log={run.log} height={260} />
          </Panel>
          <Panel>
            <div className="panel-title">🏘 已建成 {run.buildings.length}</div>
            <div className="placed-list">
              {run.buildings.length === 0 && <span className="dim">还没有任何建筑</span>}
              {run.buildings.map((b) => {
                const spec = engine.spec(b.specId)!;
                return (
                  <span key={b.uid} className="chip" title={`${spec.name} · ${b.workersFilled}/${spec.workers} 工人`}>
                    {spec.art}
                    {spec.name}
                    {spec.workers > 0 && b.workersFilled < spec.workers ? '⚠' : ''}
                  </span>
                );
              })}
            </div>
          </Panel>
          <Btn variant="primary" big disabled={run.phase !== 'plan'} onClick={() => act(() => engine.endTurn())}>
            结束回合 →
          </Btn>
        </div>
      </div>

      {/* 事件弹窗 */}
      {run.phase === 'event' && run.pendingEvent && (
        <div className="event-modal">
          <div className="event-card">
            <div className="event-art">{run.pendingEvent.spec.art ?? '❗'}</div>
            <div className="event-name">{run.pendingEvent.spec.name}</div>
            <div className="event-text">{run.pendingEvent.spec.text}</div>
            <div className="event-options">
              {run.pendingEvent.spec.options?.map((o, i) => {
                const afford =
                  !o.cost || Object.entries(o.cost).every(([k, v]) => (run.res as any)[k] >= (v as number));
                return (
                  <button
                    key={i}
                    className={`event-option ${afford ? '' : 'unaffordable'}`}
                    disabled={!afford}
                    onClick={() => act(() => engine.eventChoice(i))}
                  >
                    <b>{o.label}</b>
                    <span>{o.text}</span>
                    {!afford && <span className="risk">资源不足</span>}
                    {afford && o.riskChance !== undefined && (
                      <span className="risk">
                        ⚠ {Math.round(o.riskChance * 100)}% 风险{o.riskText ? `：${o.riskText}` : ''}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 结算 */}
      {run.outcome && (
        <div className="overlay">
          <div className="overlay-title big">{run.outcome === 'win' ? '🏆 大功告成！' : '💀 基业倾覆'}</div>
          <div className="dim">{run.outcome === 'win' ? engine.goalText() + ' — 恭喜！' : run.loseReason}</div>
          <div className="dim">
            第 {run.turn} 回合 · 繁荣度 {run.res.prosperity} · 人口 {run.res.pop} · 金币 {run.res.gold}
          </div>
          <div className="overlay-row">
            <Btn variant="primary" onClick={onRestart}>
              再来一局(新种子)
            </Btn>
            <Btn onClick={onExit}>返回大厅</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

function ResChip({ k, v }: { k: string; v: string | number }) {
  const m = RES_META[k];
  return (
    <div className="res-chip">
      <span className="res-art">{m.art}</span>
      <span className="res-name">{resName(k)}</span>
      <b>{v}</b>
    </div>
  );
}
