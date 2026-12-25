/** 内核E：节奏打击生成器（确定性音符谱面）。 */
import type { RhythmConfig } from '../schema';
import { Rng } from '../rng';
import { themeOf, type GenOptions } from './options';
import { genText } from './textGen';

export function buildRhythmConfig(opts: GenOptions): RhythmConfig {
  const rng = new Rng(`rhythmgongen:${opts.seed}`);
  const theme = themeOf(opts.themeId);
  const easy = opts.difficulty === 'easy';
  const hard = opts.difficulty === 'hard';
  const lanes = easy ? 3 : 4;
  const bpm = (easy ? 88 : hard ? 128 : 108) + rng.int(-4, 4);
  const beats = easy ? 14 : hard ? 24 : 18;
  const hitWindow = easy ? 0.18 : hard ? 0.11 : 0.14;
  const lives = easy ? 8 : hard ? 10 : 8;
  const targetAccuracy = easy ? 0.7 : hard ? 0.75 : 0.7;
  const noteCount = easy ? 10 : hard ? 26 : 18;
  const notes: { beat: number; lane: number }[] = [];
  const used = new Set<string>();
  let prevLane = rng.int(0, lanes - 1);
  const add = (beat: number, lane: number) => {
    if (beat < 1 || beat >= beats) return;
    const key = `${beat}:${lane}`;
    if (used.has(key)) return;
    used.add(key);
    notes.push({ beat, lane });
  };
  const span = easy ? 10 : hard ? 22 : 16;
  for (let i = 0; i < noteCount; i++) {
    const beat = 1 + Math.floor((i * span) / noteCount) + (hard && i % 3 === 2 ? 1 : 0);
    let lane = rng.int(0, lanes - 1);
    if (lane === prevLane) lane = (lane + 1) % lanes;
    add(beat, lane);
    prevLane = lane;
  }
  // 中后段加入双押，让副歌更紧张
  const extra = easy ? 0 : hard ? 4 : 2;
  for (let i = 0; i < extra; i++) {
    const beat = Math.max(2, Math.min(beats - 1, 5 + i * (hard ? 5 : 6)));
    const lane = rng.int(0, lanes - 1);
    add(beat, lane);
    add(beat, (lane + 1) % lanes);
  }
  notes.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
  // 炸弹版：每第 4 个音符换成炸弹（命中率只算普通音符）
  const chart = opts.variant === 'bomb' ? notes.map((n, i) => (i % 4 === 3 ? { ...n, bomb: true } : n)) : notes;
  const text = genText('rhythm', opts.seed, theme, {
    bpm: String(bpm),
    lanes: String(lanes),
    notes: String(notes.length),
    target: String(Math.round(targetAccuracy * 100)),
  });
  return {
    version: 1,
    seed: opts.seed,
    variant: opts.variant,
    kind: 'rhythm',
    title: opts.title ?? text.title,
    theme: theme.id,
    difficulty: opts.difficulty,
    tagline: text.tagline,
    description: text.description,
    parsedFrom: opts.parsedFrom,
    lanes,
    bpm,
    beats,
    leadInBeats: 3,
    hitWindow,
    // 续命版起手只有 4 条命，靠连击挣回来
    lives: opts.variant === 'heal' ? 5 : lives,
    targetAccuracy,
    notes: chart,
  };
}
