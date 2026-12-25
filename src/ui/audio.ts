/**
 * 音效播放适配层：成熟库 howler.js（MIT）负责解码/混音/自动解锁，
 * 采样文件来自 CC0 1.0 的 SFX Kit by Wyzowl（经 @fastmotion/sfx 0.7.0 分发），
 * 已转成 22.05kHz 单声道 WAV 放到 public/sfx/，许可证见 public/sfx/LICENSE.txt。
 */
import { Howl, Howler } from 'howler';

export type SfxName = 'coin' | 'cart' | 'win' | 'lose' | 'card' | 'build' | 'grid' | 'dice' | 'rhythm' | 'puzzle';

/** 每个音效对应的 CC0 采样（源文件名写在 public/sfx/LICENSE.txt）。 */
const SFX_FILES: Record<SfxName, string> = {
  coin: 'coin.wav',
  cart: 'cart.wav',
  win: 'win.wav',
  lose: 'lose.wav',
  card: 'card.wav',
  build: 'build.wav',
  grid: 'grid.wav',
  dice: 'dice.wav',
  rhythm: 'rhythm.wav',
  puzzle: 'puzzle.wav',
};

declare global {
  interface Window {
    __SFX__?: Partial<Record<string, string>>;
  }
}

const MUTE_KEY = 'ola-mute';
const pool: Partial<Record<SfxName, Howl>> = {};

function muted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/** 读/写静音偏好（存在浏览器本地，不上传）。 */
export function isMuted(): boolean {
  return muted();
}
export function setMuted(v: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, v ? '1' : '0');
  } catch {
    /* 本地存储不可用时仅本次会话有效 */
  }
  if (typeof Howler !== 'undefined') Howler.mute(v);
}

function getSound(name: SfxName): Howl | null {
  if (typeof window === 'undefined') return null;
  let h = pool[name];
  if (!h) {
    h = new Howl({
      // 单文件试玩包把采样内嵌为 data URI
      src: [window.__SFX__?.[name] ?? `${import.meta.env.BASE_URL}sfx/${SFX_FILES[name]}`],
      preload: true,
      volume: 0.55,
    });
    pool[name] = h;
  }
  return h;
}

/** 播放一个音效；在无音频/未获得手势权限/解码失败时静默失败，不阻塞游戏。 */
export function playSfx(name: SfxName): void {
  if (muted()) return;
  try {
    getSound(name)?.play();
  } catch {
    /* 音频不可用时忽略 */
  }
}
