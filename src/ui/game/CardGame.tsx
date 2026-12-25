import { bar } from '../../core/resultArt';
import { useMemo, useRef, useState } from 'react';
import type { CardConfig } from '../../core/schema';
import { variantOf } from '../../core/variants';
import {
  CardEngine,
  enemyIntent,
  vulnerableByTurn,
  type CardInstance,
  type CombatEnemy,
} from '../../core/engines/card/engine';
import type { CardRun } from '../../core/engines/card/engine';
import { THEME_MAP } from '../../core/content';
import { Btn, LogFeed, Meter, Panel, EndOverlay } from '../shared';
import { PixelIcon, toIconName, type IconName } from '../pixelIcons';
import { playSfx } from '../audio';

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
    playSfx('card');
    fn();
    setSelected(null);
    rerender();
  };

  const playSelected = (enemy?: CombatEnemy) => {
    if (!selected) return;
    act(() => engine.playCard(selected.uid, enemy?.uid));
  };

  const themeHue = useMemo(() => THEME_MAP.get(cfg.theme)?.hue ?? '#c27a3a', [cfg.theme]);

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
          <div className="overlay-title">
            <PixelIcon name="fire" size={18} /> 篝火 —— 稍作休整
          </div>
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
        <EndOverlay
          win={win}
          seed={cfg.seed}
          art={bar(win ? cfg.floors : run.floor, cfg.floors, '🟥')}
          title={win ? '通关胜利' : '挑战失败'}
          lines={[
            win
              ? `登顶 ${cfg.floors} 层${cfg.sacrificePerFloor ? '，每一步都付出了代价' : ''}`
              : `倒在第 ${run.floor + 1} 层`,
            `出牌 ${run.cardsPlayed} 次`,
            `击倒 ${run.enemyKills} 名敌人`,
            `终局牌组 ${run.deck.length} 张`,
          ]}
          onRestart={onRestart}
          onExit={onExit}
        />
      );
    }
    return null;
  })();

  /* ---------- 战斗视图 ---------- */
  const patterns = (combat?.enemies ?? []).map(
    (e) => cfg.encounters[run.floor].enemies.find((x) => x.id === e.id)!.pattern
  );
  const vulnerable = combat ? vulnerableByTurn(combat.enemies, patterns, combat.player.vulnerable) : [];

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
            {combat!.enemies.map((e, i) => (
              <EnemyCard
                key={e.uid}
                enemy={e}
                pattern={patterns[i]}
                playerVulnerable={vulnerable[i]}
                selected={selected != null && cardDef(selected.id).target === 'enemy'}
                onClick={() => playSelected(e)}
              />
            ))}
          </div>

          {/* 玩家状态 */}
          <div className="player-row">
            <div className="player-art">
              <PixelIcon name={toIconName(THEME_MAP.get(cfg.theme)?.cardSkin.playerArt, 'swrd')} size={34} />
            </div>
            <div className="player-stats">
              <Meter value={combat!.player.hp} max={cfg.player.maxHp} color="#e05c5c" label="生命" />
              <div className="stat-chips">
                <span className="chip chip-block">
                  <PixelIcon name="shld" size={12} /> 格挡 {combat!.player.block}
                </span>
                <span className="chip chip-energy" title="能量：每回合出牌费用上限">
                  <PixelIcon name="bolt" size={12} /> 能量 {combat!.player.energy}
                  {cfg.variant !== 'bank' && `/${cfg.player.energy}`}
                </span>
                {combat!.player.strength !== 0 && (
                  <span className="chip">
                    <PixelIcon name="fist" size={12} /> 力量 {combat!.player.strength > 0 ? '+' : ''}
                    {combat!.player.strength}
                  </span>
                )}
                {combat!.player.dexterity !== 0 && (
                  <span className="chip">
                    <PixelIcon name="swrl" size={12} /> 敏捷 {combat!.player.dexterity > 0 ? '+' : ''}
                    {combat!.player.dexterity}
                  </span>
                )}
                {combat!.player.weak > 0 && (
                  <span className="chip chip-bad">
                    <PixelIcon name="warn" size={12} /> 虚弱 {combat!.player.weak}
                  </span>
                )}
                {combat!.player.vulnerable > 0 && (
                  <span className="chip chip-bad">
                    <PixelIcon name="eye" size={12} /> 易伤 {combat!.player.vulnerable}
                  </span>
                )}
                {cfg.perks.map((p) => (
                  <span key={p} className="chip chip-perk">
                    <PixelIcon name={perkMeta(p).icon} size={12} /> {perkMeta(p).label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 手牌 */}
          <div className="hand-head">
            <span>手牌 {combat!.hand.length} 张 · 点击出牌</span>
            <span className="dim">目标牌选中后再点敌人</span>
          </div>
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
                  <span className="deck-art">
                    <PixelIcon name={toIconName(cardDef(id).art, 'card')} size={14} />
                  </span>
                  <span className={up ? 'deck-up' : ''}>
                    {cardDef(id).name}
                    {up ? '+' : ''}
                  </span>
                  <span className="dim">×{n}</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="cardgame-info">
            <div className="panel-title">本层情报</div>
            <div className="card-info-list">
              <span>
                层数{' '}
                <b>
                  {run.floor + 1}/{cfg.floors}
                </b>
              </span>
              <span>
                敌人 <b>{combat?.enemies.map((e) => e.name).join('、') || '—'}</b>
              </span>
              <span>
                已出牌 <b>{run.cardsPlayed}</b> 次 · 击倒 <b>{run.enemyKills}</b> 名
              </span>
            </div>
          </Panel>
          <Panel className="cardgame-log">
            <div className="panel-title">战斗记录</div>
            {run.log.length <= 1 && (
              <div className="log-empty-hint">打出手牌或结束回合后，这里会逐条记下攻防、格挡与敌人行动。</div>
            )}
            <LogFeed log={run.log} height={220} />
          </Panel>
          <Panel className="cardgame-guide-panel">
            <div className="panel-title">战斗须知</div>
            <div className="guide-lines">
              <span>
                {cfg.variant === 'bank' ? '每回合回能量，剩下的最多带 3 点' : '每回合能量回满'}
                ；出牌消耗能量，选目标牌后再点敌人。
              </span>
              {cfg.variant === 'combo' && (
                <span>
                  {variantOf(cfg).rule}；现在每次攻击另加 {combat!.chain}。
                </span>
              )}
              <span>回合结束时，格挡会抵挡敌人本回合的伤害。</span>
              <span>击败当前层的敌人后，可继续前往下一层。</span>
            </div>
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

function perkMeta(p: string): { icon: IconName; label: string } {
  return (
    (
      {
        lifesteal: { icon: 'heart', label: '饮血' },
        regen: { icon: 'leaf', label: '回息' },
        thorns: { icon: 'brst', label: '荆棘' },
        berserk: { icon: 'fire', label: '狂战' },
        fortify: { icon: 'cast', label: '堡垒' },
        insight: { icon: 'scrl', label: '洞察' },
      } as Record<string, { icon: IconName; label: string }>
    )[p] ?? { icon: 'star', label: p }
  );
}

function EnemyCard({
  enemy: e,
  pattern,
  selected,
  playerVulnerable,
  onClick,
}: {
  playerVulnerable: number;
  enemy: CombatEnemy;
  pattern: any[];
  selected: boolean;
  onClick: () => void;
}) {
  const dead = e.hp <= 0;
  const intent = enemyIntent(e, pattern, playerVulnerable);
  return (
    <div
      className={`enemy-card ${dead ? 'dead' : ''} ${selected ? 'targetable' : ''}`}
      onClick={dead ? undefined : onClick}
    >
      <div className="enemy-intent">
        <PixelIcon name={dead ? 'skull' : toIconName(intent.icon, 'swrd')} size={12} /> {dead ? '已倒下' : intent.text}
      </div>
      <div className="enemy-art">
        <PixelIcon name={toIconName(e.art, 'devl')} size={38} />
      </div>
      <div className="enemy-name">{e.name}</div>
      <div className="enemy-hp-row">
        <Meter value={Math.max(0, e.hp)} max={e.maxHp} color="#b83a24" compact />
        <span className="enemy-hp-num">
          {Math.max(0, e.hp)}/{e.maxHp}
        </span>
      </div>
      <div className="enemy-status">
        {e.block > 0 && (
          <span className="chip">
            <PixelIcon name="shld" size={11} />
            {e.block}
          </span>
        )}
        {e.strength > 0 && (
          <span className="chip">
            <PixelIcon name="fist" size={11} />+{e.strength}
          </span>
        )}
        {e.poison > 0 && (
          <span className="chip chip-poison">
            <PixelIcon name="venm" size={11} />
            {e.poison}
          </span>
        )}
        {e.weak > 0 && (
          <span className="chip chip-bad">
            <PixelIcon name="warn" size={11} />
            {e.weak}
          </span>
        )}
        {e.vulnerable > 0 && (
          <span className="chip chip-bad">
            <PixelIcon name="eye" size={11} />
            {e.vulnerable}
          </span>
        )}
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
      <div className="gcard-art">
        <PixelIcon
          name={toIconName(def.art, def.type === 'attack' ? 'swrd' : def.type === 'skill' ? 'shld' : 'fire')}
          size={30}
        />
      </div>
      <div className="gcard-name">
        {def.name}
        {upgraded ? <span className="plus">+</span> : ''}
      </div>
      <div className="gcard-text">
        {def.text.split(/(格挡|能量|伤害|抽\d*张|中毒|虚弱|易伤|力量|敏捷)/g).map((p, i) =>
          i % 2 ? (
            <span key={i} className="nb">
              {p}
            </span>
          ) : (
            p
          )
        )}
      </div>
      {def.exhaust && <div className="gcard-exhaust">消耗</div>}
    </div>
  );
}
