/** 节奏打击模拟 bot：按时间轴演奏，用抖动模拟人类手感；抖动超出判定窗即漏拍。 */
import { RhythmEngine, rhythmAccuracy, rhythmBeatMs, rhythmNoteTimeMs } from './engine';
import type { RhythmConfig } from '../../schema';
import { Rng } from '../../rng';

const BOT_JITTER: Record<RhythmConfig['difficulty'], number> = { easy: 1.28, normal: 1.4, hard: 1.42 };

export function simulateRhythmRun(cfg: RhythmConfig, maxActions = 120) {
  const engine = new RhythmEngine(cfg);
  const rng = new Rng(`rhythmBot:${cfg.seed}`);
  const windowMs = cfg.hitWindow * 1000;
  const spread = BOT_JITTER[cfg.difficulty];
  const ordered = [...cfg.notes].sort((a, b) => a.beat - b.beat || a.lane - b.lane);
  let actions = 0;
  for (const n of ordered) {
    if (engine.run.outcome || actions >= maxActions) break;
    if (n.bomb) continue;
    const target = rhythmNoteTimeMs(cfg, n.beat);
    const jitter = (rng.next() * 2 - 1) * windowMs * spread;
    const pressAt = Math.max(engine.run.elapsedMs, target + jitter);
    if (pressAt > engine.run.elapsedMs) engine.advance(pressAt - engine.run.elapsedMs);
    if (engine.run.outcome) break;
    if (Math.abs(engine.run.elapsedMs - target) <= windowMs) {
      engine.hit(n.lane, engine.run.elapsedMs);
      actions++;
    }
  }
  if (!engine.run.outcome) {
    const tail = engine.run.durationMs + windowMs + rhythmBeatMs(cfg) - engine.run.elapsedMs;
    if (tail > 0) engine.advance(tail);
  }
  const invalid =
    !Number.isFinite(engine.run.score) ||
    engine.run.score < 0 ||
    engine.run.lives < 0 ||
    engine.run.notes.some((n) => n.lane >= cfg.lanes || n.beat >= cfg.beats);
  return {
    finished: engine.run.outcome !== null,
    outcome: engine.run.outcome,
    actions,
    accuracy: rhythmAccuracy(engine.run),
    maxCombo: engine.run.maxCombo,
    invalidState: invalid,
    engine,
  };
}
