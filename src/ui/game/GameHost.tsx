import { variantOf } from '../../core/variants';
import { useCallback, useEffect, useState, type PointerEvent } from 'react';
import { ShareContext } from '../shared';
import { burst } from '../adapters/motionFx';
import { playSfx } from '../audio';
import type { GameConfig } from '../../core/schema';
import { validateGameConfig } from '../../core/schema';
import {
  buildCardConfig,
  buildBuildConfig,
  buildGridConfig,
  buildDiceConfig,
  buildRhythmConfig,
  buildPuzzleConfig,
} from '../../core/generator/builders';
import { CardGame } from './CardGame';
import { BuildGame } from './BuildGame';
import { GridGame } from './GridGame';
import { DiceGame } from './DiceGame';
import { RhythmGame } from './RhythmGame';
import { PuzzleGame } from './PuzzleGame';
import type { LobbyLaunch } from '../lobby/Lobby';

interface Props {
  launch: LobbyLaunch;
  onExit: () => void;
  onFinish: (result: 'win' | 'lose', libraryId?: string) => void;
}

/** 用同样的题材/难度/玩法重新掷一个种子(重开一局) */
export function rerollConfig(cfg: GameConfig, newSeed?: number): GameConfig {
  const seed = newSeed ?? Math.floor(Math.random() * 2147483647);
  const opts = {
    variant: cfg.variant,
    seed,
    themeId: cfg.theme,
    difficulty: cfg.difficulty,
    parsedFrom: cfg.parsedFrom,
  };
  let next: GameConfig;
  if (cfg.kind === 'card')
    next = buildCardConfig({
      ...opts,
      floors: cfg.floors,
      sacrificePerFloor: cfg.sacrificePerFloor,
      perk: cfg.perks[0],
    });
  else if (cfg.kind === 'build') next = buildBuildConfig(opts);
  else if (cfg.kind === 'grid') next = buildGridConfig({ ...opts, treasures: cfg.requireTreasures });
  else if (cfg.kind === 'dice') next = buildDiceConfig(opts);
  else if (cfg.kind === 'rhythm') next = buildRhythmConfig(opts);
  else next = buildPuzzleConfig(opts);
  const v = validateGameConfig(next);
  return v.ok ? v.config! : cfg;
}

/** 一行“这局干什么”，让第一次玩的人不用读规则。 */
function howTo(cfg: GameConfig): string {
  if (cfg.kind === 'card') return '点手牌打怪，能量用完点“结束回合”';
  if (cfg.kind === 'build') return `选建筑、点空地，9 天人气到 ${cfg.goal.target}`;
  if (cfg.kind === 'grid') return `避开黄色视野，拿 ${cfg.requireTreasures} 件宝物走到出口`;
  if (cfg.kind === 'dice') return '每轮三选一，按钮上写着后果；先打空对手';
  if (cfg.kind === 'rhythm') return '音符压到橙线时点那一列';
  return `${variantOf(cfg).rule}，把灯全点亮`;
}

export function GameHost({ launch, onExit, onFinish }: Props) {
  const [config, setConfig] = useState<GameConfig>(launch.config);
  const [runKey, setRunKey] = useState(0);

  const restart = useCallback(() => {
    setConfig(rerollConfig(config));
    setRunKey((k) => k + 1);
  }, [config]);

  useEffect(() => {
    playSfx(config.kind);
    // 从大厅进来时页面可能停在预览位置，开局先回到顶部，避免顶栏盖住内容
    window.scrollTo(0, 0);
  }, [config.kind, runKey]);

  const common = {
    cfg: config,
    onExit,
    onRestart: restart,
    onFinish: (r: 'win' | 'lose') => {
      playSfx(r === 'win' ? 'win' : 'lose');
      // 重开换了种子就是另一局，战绩不记到原卡带上
      onFinish(r, runKey === 0 ? launch.libraryId : undefined);
    },
  };

  return (
    <div className="game-host" onPointerDown={(e: PointerEvent) => burst(e.clientX, e.clientY)}>
      <div className="coach">
        {config.parsedFrom && <span className="coach-idea">「{config.parsedFrom}」</span>}
        <b>{howTo(config)}</b>
        {config.variant && config.variant !== 'classic' && (
          <span className="coach-rule">
            本局规则「{variantOf(config).label}」：{variantOf(config).rule}
          </span>
        )}
      </div>
      <ShareContext.Provider value={config}>
        {config.kind === 'card' && <CardGame key={`card-${runKey}`} {...common} cfg={config as any} />}
        {config.kind === 'build' && <BuildGame key={`build-${runKey}`} {...common} cfg={config as any} />}
        {config.kind === 'grid' && <GridGame key={`grid-${runKey}`} {...common} cfg={config as any} />}
        {config.kind === 'dice' && <DiceGame key={`dice-${runKey}`} {...common} cfg={config as any} />}
        {config.kind === 'rhythm' && <RhythmGame key={`rhythm-${runKey}`} {...common} cfg={config as any} />}
        {config.kind === 'puzzle' && <PuzzleGame key={`puzzle-${runKey}`} {...common} cfg={config as any} />}
      </ShareContext.Provider>
    </div>
  );
}
