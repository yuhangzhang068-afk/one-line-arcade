import { useMemo, useRef, useState } from 'react';
import type { CardConfig } from '../../core/schema';
import { CardEngine, enemyIntent, type CardInstance, type CombatEnemy } from '../../core/engines/card/engine';
import type { CardRun } from '../../core/engines/card/engine';
import { THEME_MAP } from '../../core/content';
import { Btn, LogFeed, Meter, Panel } from '../shared';

interface Props {
  cfg: CardConfig;
  onExit: () => void;
  onRestart: () => void;
  onFinish: (result: 'win' | 'lose') => void;
}

export function CardGame({ cfg, onExit, onRestart, onFinish }: Props) {
  const engineRef = useRef<CardEngine | null>(null);
  if (!engineRef.current) engineRef.current = new CardEngine(cfg);
  const engine = engineRef.current;
  const [, force] = useState(0);
  const [selected, setSelected] = useState<CardInstance | null>(null);
  const rerender = () => force((v) => v + 1);

  const run: CardRun = engine.run;
  const combat = run.combat;
  const endedRef = useRef(false);
  if ((run.outcome === 'win' || run.outcome === 'lose') && !endedRef.current) {
    endedRef.current = true;
    setTimeout(() => onFinish(run.outcome as 'win' | 'lose'), 0);
  }

  const act = (fn: () => void) => {
    fn();
    setSelected(null);
    rerender();
  };

  const playSelected = (enemy?: CombatEnemy) => {
    if (!selected) return;
    act(() => engine.playCard(selected.uid, enemy?.uid));
  };

  const themeHue = useMemo(
    () =>
      (({ dungeon: '#7c6cf0', space: '#3ec6ff', pirate: '#f0a35e' }) as Record<string, string>)[cfg.theme] ?? '#8b7cf6',
    [cfg.theme]
  );

  const cardDef = (id: string) => engine.cardDef(id)!;

  /* ---------- 覆盖层 ---------- */
  const overlay = (() => {
    if (run.phase === 'reward') {
      return (
        <div className="overlay">
          <div className="overlay-title">战利品 —— 选择一张牌加入牌组</div>
          <div className="overlay-cards">
            {run.rewardChoices.map((id) => {
              const d = cardDef(id);
              return <GameCard key={id} def={d} onClick={() => act(() => engine.chooseReward(id))} glow />;
            })}
          </div>
          <Btn variant="ghost" onClick={() => act(() => engine.chooseReward(null))}>
            放弃奖励
          </Btn>
        </div>
      );
    }
    if (run.phase === 'sacrifice') {
      return (
        <div className="overlay">
          <div className="overlay-title">献祭模式 —— 永久舍弃一张牌，换取新武器</div>
          <div className="overlay-cards small">
            {run.deck.map((c) => (
              <GameCard
                key={c.uid}
                def={cardDef(c.id)}
                upgraded={c.upgraded}
                danger
                onClick={() => act(() => engine.sacrifice(c.uid))}
              />
            ))}
          </div>
        </div>
      );
    }
    if (run.phase === 'campfire') {
      return (
        <div className="overlay">
          <div className="overlay-title">🔥 篝火 —— 稍作休整</div>
          <div className="overlay-row">
            <Btn variant="primary" onClick={() => act(() => engine.campfire('rest'))}>
              休息：回复 {cfg.restHeal} 点生命
            </Btn>
            <span className="dim">或</span>
            <span>磨砺一张牌（数值永久提升）：</span>
          </div>
          <div className="overlay-cards small">
            {run.deck.map((c) => (
              <GameCard
                key={c.uid}
                def={cardDef(c.id)}
                upgraded={c.upgraded}
                onClick={() => act(() => engine.campfire('train', c.uid))}
              />
            ))}
          </div>
        </div>
      );
    }
    if (run.outcome) {
      const win = run.outcome === 'win';
      return (
        <div className="overlay">
          <div className="overlay-title big">{win ? '🏆 通关胜利！' : '💀 挑战失败'}</div>
          <div className="dim">
            {win
              ? `你登顶了 ${cfg.floors} 层${cfg.sacrificePerFloor ? '，每一步都付出了代价' : ''}。`
              : `倒在了第 ${run.floor + 1} 层。`}
            出牌 {run.cardsPlayed} 次 · 击倒 {run.enemyKills} 名敌人 · 终局牌组 {run.deck.length} 张
          </div>
          <div className="overlay-row">
            <Btn variant="primary" onClick={onRestart}>
              再来一局(新种子)
            </Btn>
            <Btn onClick={onExit}>返回大厅</Btn>
          </div>
        </div>
      );
    }
    return null;
  })();

  /* ---------- 战斗视图 ---------- */
  return (
    <div className="cardgame" style={{ ['--hue' as string]: themeHue }}>
      <div className="game-topbar">
        <Btn variant="ghost" onClick={onExit}>
          ← 大厅
        </Btn>
        <div className="game-title">{cfg.title}</div>
        <div className="game-sub">
          第 {run.floor + 1}/{cfg.floors} 层 · 种子 {cfg.seed}
        </div>
        <Btn variant="ghost" onClick={onRestart}>
          重开
        </Btn>
      </div>

      <div className="cardgame-main">
        <div className="cardgame-left">
          {/* 敌人区 */}
          <div className="enemy-area">
            {combat!.enemies.map((e) => (
              <EnemyCard
                key={e.uid}
                enemy={e}
                pattern={cfg.encounters[run.floor].enemies.find((x) => x.id === e.id)!.pattern}
                selected={selected != null && cardDef(selected.id).target === 'enemy'}
                onClick={() => playSelected(e)}
              />
            ))}
          </div>

          {/* 玩家状态 */}
          <div className="player-row">
            <div className="player-art">{THEME_MAP.get(cfg.theme)?.cardSkin.playerArt ?? '🧝'}</div>
            <div className="player-stats">
              <Meter value={combat!.player.hp} max={cfg.player.maxHp} color="#e05c5c" label="生命" />
              <div className="stat-chips">
                <span className="chip chip-block">🛡 格挡 {combat!.player.block}</span>
                <span className="chip chip-energy">
                  ⚡ {combat!.player.energy}/{cfg.player.energy}
                </span>
                {combat!.player.strength !== 0 && (
                  <span className="chip">
                    💪 力量 {combat!.player.strength > 0 ? '+' : ''}
                    {combat!.player.strength}
                  </span>
                )}
                {combat!.player.dexterity !== 0 && (
                  <span className="chip">
                    🌀 敏捷 {combat!.player.dexterity > 0 ? '+' : ''}
                    {combat!.player.dexterity}
                  </span>
                )}
                {combat!.player.weak > 0 && <span className="chip chip-bad">😟 虚弱 {combat!.player.weak}</span>}
                {combat!.player.vulnerable > 0 && (
                  <span className="chip chip-bad">🔍 易伤 {combat!.player.vulnerable}</span>
                )}
                {cfg.perks.map((p) => (
                  <span key={p} className="chip chip-perk">
                    {perkName(p)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 手牌 */}
          <div className="hand-area">
            {combat!.hand.map((c) => {
              const d = cardDef(c.id);
              const playable = d.cost <= combat!.player.energy;
              return (
                <GameCard
                  key={c.uid}
                  def={d}
                  upgraded={c.upgraded}
                  playable={playable}
                  selected={selected?.uid === c.uid}
                  onClick={() => {
                    if (
                      d.target === 'enemy' &&
                      d.effects.some((e) => ['damage', 'poison', 'weak', 'vulnerable'].includes(e.kind))
                    ) {
                      setSelected(selected?.uid === c.uid ? null : c);
                    } else {
                      act(() => engine.playCard(c.uid));
                    }
                  }}
                />
              );
            })}
          </div>

          <div className="pile-row">
            <span className="dim">抽牌堆 {combat!.draw.length}</span>
            <Btn variant="primary" onClick={() => act(() => engine.endTurn())} disabled={run.phase !== 'battle'}>
              结束回合
            </Btn>
            <span className="dim">弃牌堆 {combat!.discard.length}</span>
          </div>
        </div>

        <div className="cardgame-side">
          <Panel>
            <div className="panel-title">牌组 {run.deck.length} 张</div>
            <div className="deck-list">
              {countDeck(run.deck).map(([id, n, up]) => (
                <div key={id + String(up)} className="deck-line">
                  <span className="deck-art">{cardDef(id).art}</span>
                  <span className={up ? 'deck-up' : ''}>
                    {cardDef(id).name}
                    {up ? '+' : ''}
                  </span>
                  <span className="dim">×{n}</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <div className="panel-title">战斗记录</div>
            <LogFeed log={run.log} height={220} />
          </Panel>
        </div>
      </div>

      {selected && (
        <div className="target-hint" onClick={() => setSelected(null)}>
          选择目标…（点击敌人执行 / 点击此处取消）
        </div>
      )}
      {overlay}
    </div>
  );
}

function countDeck(deck: CardInstance[]): [string, number, boolean][] {
  const map = new Map<string, number>();
  for (const c of deck) {
    const k = `${c.id}|${c.upgraded}`;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([k, n]) => {
    const [id, up] = k.split('|');
    return [id, n, up === 'true'] as [string, number, boolean];
  });
}

function perkName(p: string): string {
  return (
    (
      {
        lifesteal: '🩸饮血',
        regen: '🌿回息',
        thorns: '🌵荆棘',
        berserk: '🔥狂战',
        fortify: '🏰堡垒',
        insight: '📜洞察',
      } as Record<string, string>
    )[p] ?? p
  );
}

function EnemyCard({
  enemy: e,
  pattern,
  selected,
  onClick,
}: {
  enemy: CombatEnemy;
  pattern: any[];
  selected: boolean;
  onClick: () => void;
}) {
  const dead = e.hp <= 0;
  return (
    <div
      className={`enemy-card ${dead ? 'dead' : ''} ${selected ? 'targetable' : ''}`}
      onClick={dead ? undefined : onClick}
    >
      <div className="enemy-intent">{dead ? '☠' : enemyIntent(e, pattern)}</div>
      <div className="enemy-art">{e.art}</div>
      <div className="enemy-name">{e.name}</div>
      <Meter value={Math.max(0, e.hp)} max={e.maxHp} color="#e05c5c" compact />
      <div className="enemy-status">
        {e.block > 0 && <span className="chip">🛡{e.block}</span>}
        {e.strength > 0 && <span className="chip">💪+{e.strength}</span>}
        {e.poison > 0 && <span className="chip chip-poison">🧪{e.poison}</span>}
        {e.weak > 0 && <span className="chip chip-bad">😟{e.weak}</span>}
        {e.vulnerable > 0 && <span className="chip chip-bad">🔍{e.vulnerable}</span>}
      </div>
    </div>
  );
}

export function GameCard({
  def,
  upgraded,
  onClick,
  playable = true,
  selected,
  glow,
  danger,
  compact,
}: {
  def: { name: string; type: string; cost: number; text: string; effects: any[]; art?: string; exhaust?: boolean };
  upgraded?: boolean;
  onClick?: () => void;
  playable?: boolean;
  selected?: boolean;
  glow?: boolean;
  danger?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={[
        'gcard',
        `gcard-${def.type}`,
        playable ? '' : 'gcard-unplayable',
        selected ? 'gcard-selected' : '',
        glow ? 'gcard-glow' : '',
        danger ? 'gcard-danger' : '',
        compact ? 'gcard-compact' : '',
      ].join(' ')}
      onClick={onClick}
    >
      <div className="gcard-cost">{def.cost}</div>
      <div className="gcard-art">{def.art ?? (def.type === 'attack' ? '⚔' : def.type === 'skill' ? '🛡' : '🔥')}</div>
      <div className="gcard-name">
        {def.name}
        {upgraded ? <span className="plus">+</span> : ''}
      </div>
      <div className="gcard-text">{def.text}</div>
      {def.exhaust && <div className="gcard-exhaust">消耗</div>}
    </div>
  );
}
