import { useCallback, useState } from 'react';
import type { GameConfig } from '../../core/schema';
import { validateGameConfig } from '../../core/schema';
import { buildCardConfig, buildBuildConfig, buildGridConfig, buildDiceConfig } from '../../core/generator/builders';
import { CardGame } from './CardGame';
import { BuildGame } from './BuildGame';
import { GridGame } from './GridGame';
import { DiceGame } from './DiceGame';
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
    seed,
    themeId: cfg.theme,
    difficulty: cfg.difficulty,
    parsedFrom: cfg.parsedFrom,
  };
  let next: GameConfig;
  if (cfg.kind === 'card')
    next = buildCardConfig({ ...opts, sacrificePerFloor: cfg.sacrificePerFloor, perk: cfg.perks[0] });
  else if (cfg.kind === 'build') next = buildBuildConfig(opts);
  else if (cfg.kind === 'grid') next = buildGridConfig({ ...opts, treasures: cfg.requireTreasures });
  else next = buildDiceConfig(opts);
  const v = validateGameConfig(next);
  return v.ok ? v.config! : cfg;
}

export function GameHost({ launch, onExit, onFinish }: Props) {
  const [config, setConfig] = useState<GameConfig>(launch.config);
  const [runKey, setRunKey] = useState(0);

  const restart = useCallback(() => {
    setConfig(rerollConfig(config));
    setRunKey((k) => k + 1);
  }, [config]);

  const common = {
    cfg: config,
    onExit,
    onRestart: restart,
    onFinish: (r: 'win' | 'lose') => onFinish(r, launch.libraryId),
  };

  return (
    <div className="game-host">
      {config.kind === 'card' && <CardGame key={`card-${runKey}`} {...common} cfg={config as any} />}
      {config.kind === 'build' && <BuildGame key={`build-${runKey}`} {...common} cfg={config as any} />}
      {config.kind === 'grid' && <GridGame key={`grid-${runKey}`} {...common} cfg={config as any} />}
      {config.kind === 'dice' && <DiceGame key={`dice-${runKey}`} {...common} cfg={config as any} />}
    </div>
  );
}
