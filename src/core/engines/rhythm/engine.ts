/** 内核E：节奏打击（四轨下落式音游）引擎与判定。 */
import type { RhythmConfig } from '../../schema';

export interface RhythmLogEntry {
  text: string;
  kind: 'info' | 'good' | 'bad';
}

export interface RhythmNote {
  id: number;
  beat: number;
  lane: number;
  bomb?: boolean;
  state: 'pending' | 'hit' | 'miss';
}

export interface RhythmRun {
  elapsedMs: number;
  durationMs: number;
  notes: RhythmNote[];
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  misses: number;
  stray: number;
  lives: number;
  maxLives: number;
  log: RhythmLogEntry[];
  outcome: null | 'win' | 'lose';
  loseReason: string | null;
}

export function rhythmBeatMs(cfg: Pick<RhythmConfig, 'bpm'>): number {
  return 60000 / cfg.bpm;
}

export function rhythmNoteTimeMs(cfg: Pick<RhythmConfig, 'bpm' | 'leadInBeats'>, beat: number): number {
  return (cfg.leadInBeats + beat) * rhythmBeatMs(cfg);
}

export function rhythmAccuracy(run: RhythmRun): number {
  const denom = run.hits + run.misses + run.stray;
  return denom === 0 ? 0 : run.hits / denom;
}

export class RhythmEngine {
  cfg: RhythmConfig;
  run: RhythmRun;

  constructor(cfg: RhythmConfig) {
    this.cfg = cfg;
    const notes: RhythmNote[] = [...cfg.notes]
      .sort((a, b) => a.beat - b.beat || a.lane - b.lane)
      .map((n, i) => ({ id: i, beat: n.beat, lane: n.lane, bomb: n.bomb, state: 'pending' }));
    this.run = {
      elapsedMs: 0,
      durationMs: rhythmNoteTimeMs(cfg, cfg.beats),
      notes,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      misses: 0,
      stray: 0,
      lives: cfg.lives,
      maxLives: cfg.lives,
      log: [
        {
          text: `「${cfg.title}」${cfg.bpm} BPM · 命中率需达 ${Math.round(cfg.targetAccuracy * 100)}%`,
          kind: 'info',
        },
      ],
      outcome: null,
      loseReason: null,
    };
  }

  /** 推进时间（毫秒）。超时未按下的音符计为失误并扣生命。 */
  advance(deltaMs: number): void {
    if (this.run.outcome) return;
    this.run.elapsedMs += Math.max(0, deltaMs);
    const windowMs = this.cfg.hitWindow * 1000;
    for (const n of this.run.notes) {
      if (n.state !== 'pending') continue;
      if (this.run.elapsedMs > rhythmNoteTimeMs(this.cfg, n.beat) + windowMs) {
        // 炸弹放过去就是躲开了
        if (n.bomb) {
          n.state = 'hit';
          continue;
        }
        n.state = 'miss';
        this.run.misses += 1;
        this.run.lives -= 1;
        this.run.combo = 0;
        this.run.log.push({ text: `漏拍：轨道 ${n.lane + 1} 音符错过`, kind: 'bad' });
        if (this.run.lives <= 0) {
          this.run.lives = 0;
          this.end(false, '生命耗尽');
          return;
        }
      }
    }
    if (this.run.notes.every((n) => n.state !== 'pending')) this.endFromAccuracy();
  }

  /** 在轨道上按下一次。命中返回 true；空击记失误并返回 false。 */
  hit(lane: number, atMs = this.run.elapsedMs): boolean {
    if (this.run.outcome) return false;
    if (!Number.isInteger(lane) || lane < 0 || lane >= this.cfg.lanes) return false;
    const windowMs = this.cfg.hitWindow * 1000;
    let best: RhythmNote | null = null;
    let bestDist = Infinity;
    for (const n of this.run.notes) {
      if (n.state !== 'pending' || n.lane !== lane) continue;
      const dist = Math.abs(atMs - rhythmNoteTimeMs(this.cfg, n.beat));
      if (dist <= windowMs && dist < bestDist) {
        best = n;
        bestDist = dist;
      }
    }
    if (best?.bomb) {
      best.state = 'miss';
      this.run.misses += 1;
      this.run.combo = 0;
      this.run.lives = Math.max(0, this.run.lives - 1);
      this.run.log.push({ text: `踩到炸弹：轨道 ${lane + 1}`, kind: 'bad' });
      if (this.run.lives === 0) this.end(false, '生命耗尽');
      else if (this.run.notes.every((n) => n.state !== 'pending')) this.endFromAccuracy();
      return false;
    }
    if (best) {
      best.state = 'hit';
      this.run.hits += 1;
      this.run.combo += 1;
      this.run.maxCombo = Math.max(this.run.maxCombo, this.run.combo);
      if (this.cfg.variant === 'heal' && this.run.combo % 5 === 0 && this.run.lives < this.run.maxLives)
        this.run.lives++;
      this.run.score += 100 + Math.min(100, this.run.combo * 5);
      if (bestDist <= windowMs * 0.35) this.run.score += 30;
      this.run.log.push({ text: `命中轨道 ${lane + 1} · 连击 ${this.run.combo}`, kind: 'good' });
      if (this.run.notes.every((n) => n.state !== 'pending')) this.endFromAccuracy();
      return true;
    }
    this.run.stray += 1;
    this.run.combo = 0;
    this.run.score = Math.max(0, this.run.score - 10);
    return false;
  }

  private endFromAccuracy(): void {
    const acc = rhythmAccuracy(this.run);
    if (acc >= this.cfg.targetAccuracy) this.end(true, null);
    else this.end(false, `命中率 ${Math.round(acc * 100)}%，未达 ${Math.round(this.cfg.targetAccuracy * 100)}%`);
  }

  private end(win: boolean, reason: string | null): void {
    this.run.outcome = win ? 'win' : 'lose';
    this.run.loseReason = reason;
    this.run.log.push({
      text: win ? `演出完成！最终得分 ${this.run.score}` : `演出中断：${reason ?? '失误过多'}`,
      kind: win ? 'good' : 'bad',
    });
  }
}
