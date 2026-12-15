/** 配置库：localStorage 持久化 + 导入导出。核心功能无服务器依赖。 */
import type { GameConfig } from '../core/schema';
import { validateGameConfig } from '../core/schema';

export interface LibraryEntry {
  id: string;
  savedAt: number;
  playedAt?: number;
  lastResult?: 'win' | 'lose' | null;
  config: GameConfig;
}

const KEY = 'ola.library.v2';

export function loadLibrary(): LibraryEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as LibraryEntry[];
    if (!Array.isArray(arr)) return [];
    return arr.filter((e) => e && e.config && typeof e.id === 'string');
  } catch {
    return [];
  }
}

function persist(entries: LibraryEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* 配额满则忽略 */
  }
}

export function saveToLibrary(cfg: GameConfig): LibraryEntry[] {
  const entries = loadLibrary();
  // 相同 seed+kind+title 视为同一作品，覆盖更新
  const fingerprint = `${cfg.kind}:${cfg.seed}:${cfg.title}`;
  const existing = entries.find((e) => `${e.config.kind}:${e.config.seed}:${e.config.title}` === fingerprint);
  const entry: LibraryEntry = {
    id: existing?.id ?? `cfg_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    savedAt: existing?.savedAt ?? Date.now(),
    playedAt: existing?.playedAt,
    lastResult: existing?.lastResult ?? null,
    config: cfg,
  };
  const next = existing ? entries.map((e) => (e.id === existing.id ? entry : e)) : [entry, ...entries];
  persist(next.slice(0, 60));
  return next;
}

export function updateEntryResult(id: string, result: 'win' | 'lose'): LibraryEntry[] {
  const entries = loadLibrary();
  const next = entries.map((e) => (e.id === id ? { ...e, lastResult: result, playedAt: Date.now() } : e));
  persist(next);
  return next;
}

export function removeFromLibrary(id: string): LibraryEntry[] {
  const next = loadLibrary().filter((e) => e.id !== id);
  persist(next);
  return next;
}

export function exportConfig(cfg: GameConfig) {
  const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cfg.kind}-${cfg.seed}-${cfg.title}.json`.replace(/\s+/g, '_');
  a.click();
  URL.revokeObjectURL(url);
}

export interface ImportOutcome {
  ok: boolean;
  config?: GameConfig;
  errors: string[];
}

/** 导入的 JSON 必须通过完整 Schema + 语义校验，不合法直接拒绝 */
export function validateImported(raw: unknown): ImportOutcome {
  const result = validateGameConfig(raw);
  if (!result.ok) return { ok: false, errors: result.errors };
  return { ok: true, config: result.config, errors: [] };
}
