/** 配置分享码：把 GameConfig 编码为 URL 安全的 base64 片段，并在解码时完整校验。 */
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
