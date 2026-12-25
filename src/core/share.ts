/**
 * 配置分享码：把 GameConfig 编码为 URL 安全的 base64 片段，并在解码时完整校验。
 * 浏览器支持时先做 deflate 压缩（前缀 `z.`），链接短得多；旧的未压缩链接照常能开。
 */
import type { GameConfig } from './schema';
import { validateGameConfig } from './schema';

export function encodeConfig(cfg: GameConfig): string {
  const json = JSON.stringify(cfg);
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeConfig(code: string): GameConfig | null {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(escape(atob(padded)));
    const result = validateGameConfig(JSON.parse(json));
    return result.ok && result.config ? result.config : null;
  } catch {
    return null;
  }
}

export function shareUrlFor(cfg: GameConfig, origin = 'https://example.invalid', path = '/'): string {
  return `${origin}${path}#g=${encodeConfig(cfg)}`;
}

/** 解压后超过这个长度的链接直接拒绝（防恶意链接撑爆内存）。 */
const MAX_UNPACKED = 200_000;

async function pipe(bytes: Uint8Array, stream: GenericTransformStream): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UNPACKED) {
      void reader.cancel();
      throw new Error('too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

const toUrl = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function compactShareUrl(cfg: GameConfig, origin?: string, path?: string): Promise<string> {
  const full = shareUrlFor(cfg, origin, path);
  if (typeof CompressionStream === 'undefined') return full;
  try {
    const packed = await pipe(new TextEncoder().encode(JSON.stringify(cfg)), new CompressionStream('deflate-raw'));
    const code = toUrl(btoa(Array.from(packed, (b) => String.fromCharCode(b)).join('')));
    const short = `${full.split('#g=')[0]}#g=z.${code}`;
    return short.length < full.length ? short : full;
  } catch {
    return full;
  }
}

/** 解开任一种分享码；损坏、过大或校验不过都返回 null。 */
export async function decodeShare(code: string): Promise<GameConfig | null> {
  if (!code.startsWith('z.')) return decodeConfig(code);
  try {
    const raw = atob(code.slice(2).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')));
    const result = validateGameConfig(JSON.parse(json));
    return result.ok && result.config ? result.config : null;
  } catch {
    return null;
  }
}
