/**
 * 可复现随机数适配层：底层采用成熟库 seedrandom（ARC4，MIT）做底层 PRNG，
 * 对外保留项目原有的 Rng 接口（int/chance/pick/shuffle/fork/snapshot/restore）。
 * 快照与恢复走 seedrandom 的 state 选项，快照为纯 JSON，可放进 boardgame.io 的 G 里撤销重放。
 */
import seedrandom from 'seedrandom';

/** 可序列化的随机数状态（便于把 RNG 放进 boardgame.io 的 G 里存档/撤销）。 */
export interface RngSnapshot {
  state: seedrandom.State.Arc4;
  uses: number;
}

export class Rng {
  private prng: seedrandom.StatefulPRNG<seedrandom.State.Arc4>;
  private uses = 0;
  private key: string;

  constructor(seed: string | number) {
    this.key = String(seed);
    this.prng = seedrandom(this.key, { state: true });
  }

  /** [0,1) */
  next(): number {
    this.uses++;
    return this.prng();
  }

  /** [min,max] 含两端 */
  int(min: number, max: number): number {
    if (max < min) [min, max] = [max, min];
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  shuffle<T>(arr: readonly T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** 派生独立子流（互不干扰） */
  fork(tag: string): Rng {
    return new Rng(`${this.key}:${tag}:${this.uses}`);
  }

  get callCount(): number {
    return this.uses;
  }

  /** 导出内部状态（放进 boardgame.io 的 G 里，撤销/重放可复现） */
  snapshot(): RngSnapshot {
    return { state: this.prng.state(), uses: this.uses };
  }

  /** 从快照恢复（与 snapshot 配对使用） */
  static restore(s: RngSnapshot): Rng {
    const r = new Rng(0);
    r.prng = seedrandom('', { state: s.state });
    r.uses = s.uses;
    return r;
  }
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
