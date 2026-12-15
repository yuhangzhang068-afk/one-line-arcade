import { useEffect, useRef, useState } from 'react';
import type { GameConfig, GameKind, Difficulty, PerkId } from '../../core/schema';
import { parseIdea, type ParseOverrides, type ParseResult } from '../../core/generator/parser';
import { PRESET_IDEAS } from '../../core/generator/presets';
import { THEMES } from '../../core/content';
import { aiParseIdea, loadAiSettings, saveAiSettings, type AiSettings } from '../../core/ai/aiClient';
import { loadLibrary } from '../../state/library';
import { decodeConfig, shareUrlFor } from '../../core/share';
import { Btn, KindBadge, Modal, Panel } from '../shared';

export interface LobbyLaunch {
  config: GameConfig;
  libraryId?: string;
}

interface Props {
  onLaunch: (launch: LobbyLaunch) => void;
}

export function Lobby({ onLaunch }: Props) {
  const [idea, setIdea] = useState('');
  const [kindOverride, setKindOverride] = useState<GameKind | 'auto'>('auto');
  const [difficulty, setDifficulty] = useState<Difficulty | 'auto'>('auto');
  const [themeOverride, setThemeOverride] = useState<string>('auto');
  const [floors, setFloors] = useState<number | 0>(0); // 0 = 自动
  const [turns, setTurns] = useState<number | 0>(0);
  const [treasures, setTreasures] = useState<number | 0>(0);
  const [sacrifice, setSacrifice] = useState<boolean | null>(null);
  const [perk, setPerk] = useState<PerkId | 'auto'>('auto');
  const [seedText, setSeedText] = useState('');
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => loadAiSettings());
  const [library, setLibrary] = useState(() => loadLibrary());
  const importRef = useRef<HTMLInputElement>(null);

  const effectiveOverrides = (): ParseOverrides => ({
    kind: kindOverride === 'auto' ? undefined : kindOverride,
    difficulty: difficulty === 'auto' ? undefined : difficulty,
    themeId: themeOverride === 'auto' ? undefined : themeOverride,
    floors: floors || undefined,
    turns: turns || undefined,
    treasures: treasures || undefined,
    sacrificePerFloor: sacrifice ?? undefined,
    perk: perk === 'auto' ? undefined : perk,
  });

  useEffect(() => {
    const m = window.location.hash.match(/^#g=(.+)$/);
    if (!m) return;
    const cfg = decodeConfig(m[1]);
    if (cfg) {
      import('../../state/library').then((lib) => {
        lib.saveToLibrary(cfg);
        onLaunch({ config: cfg });
      });
    }
    // 仅在首次挂载时读取分享链接
  }, []);

  const shareCfg = () => {
    if (!parsed) return;
    const url = shareUrlFor(parsed.config, window.location.origin, window.location.pathname);
    window.location.hash = `g=${url.split('#g=')[1]}`;
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(url);
    alert('已生成分享链接并复制到剪贴板（同一句话 + 同一种子可复现同一局）。');
  };

  const doParse = async (text: string, seed?: number) => {
    const input = text.trim();
    if (!input) return;
    setBusy(true);
    setAiError(null);
    try {
      if (aiSettings.enabled) {
        const s = seed ?? seedFromText(seedText) ?? Math.floor(Math.random() * 2147483647);
        const r = await aiParseIdea(input, aiSettings, s);
        setAiUsed(!!r.aiUsed);
        if (r.error) setAiError(r.error);
        if (r.config) {
          // 把显式 UI 覆盖再应用一遍(用户调整的优先)
          const ov = effectiveOverrides();
          if (Object.values(ov).some((v) => v !== undefined)) {
            setParsed(parseIdea(input, ov, s));
          } else {
            setParsed(fakeParseResult(r.config, input));
          }
          return;
        }
      }
      const s = seed ?? seedFromText(seedText) ?? Math.floor(Math.random() * 2147483647);
      setParsed(parseIdea(input, effectiveOverrides(), s));
      setAiUsed(false);
    } finally {
      setBusy(false);
    }
  };

  const launch = () => {
    if (!parsed) return;
    onLaunch({ config: parsed.config });
  };

  const saveCfg = () => {
    if (!parsed) return;
    import('../../state/library').then((lib) => {
      lib.saveToLibrary(parsed.config);
      setLibrary(lib.loadLibrary());
    });
  };

  const exportCfg = () => {
    if (!parsed) return;
    import('../../state/library').then((lib) => lib.exportConfig(parsed.config));
  };

  const onImportFile = async (file: File) => {
    const text = await file.text();
    try {
      const lib = await import('../../state/library');
      const outcome = lib.validateImported(JSON.parse(text));
      if (!outcome.ok || !outcome.config) {
        alert(`导入被拒绝：该文件不是合法的游戏配置。\n${outcome.errors.join('\n')}`);
        return;
      }
      lib.saveToLibrary(outcome.config);
      setLibrary(lib.loadLibrary());
      onLaunch({ config: outcome.config });
    } catch {
      alert('导入失败：不是合法的 JSON 文件');
    }
  };

  const theme = parsed ? THEMES.find((t) => t.id === parsed.config.theme) : null;

  return (
    <div className="lobby">
      <header className="lobby-hero">
        <div className="lobby-logo">▞</div>
        <h1>
          一句话游戏机 <span className="en">One-Line Arcade</span>
        </h1>
        <p className="lobby-sub">输入一句创意，离线生成一款完整可玩的小游戏 —— 卡牌构筑 / 经营策略 / 网格潜行</p>
        <div className="ai-row">
          <label className="ai-toggle">
            <input
              type="checkbox"
              checked={aiSettings.enabled}
              onChange={(e) => {
                const s = { ...aiSettings, enabled: e.target.checked };
                setAiSettings(s);
                saveAiSettings(s);
              }}
            />
            AI 增强生成（可选，需自行提供模型接口；未开启也能完整游玩）
          </label>
          <Btn variant="ghost" onClick={() => setShowAi(true)}>
            设置…
          </Btn>
        </div>
      </header>

      <Panel className="lobby-input-panel">
        <textarea
          className="idea-input"
          value={idea}
          placeholder="例：一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。"
          onChange={(e) => setIdea(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) doParse(idea);
          }}
          rows={3}
        />
        <div className="idea-actions">
          <Btn variant="primary" big disabled={!idea.trim() || busy} onClick={() => doParse(idea)}>
            {busy ? '解析中…' : '🎲 生成游戏'}
          </Btn>
          <span className="dim">或试试点子：</span>
          <div className="idea-chips">
            {PRESET_IDEAS.slice(0, 6).map((p) => (
              <button
                key={p.id}
                className="idea-chip"
                onClick={() => {
                  setIdea(p.idea);
                  doParse(p.idea, p.seed);
                }}
              >
                {p.tag}
              </button>
            ))}
            <button
              className="idea-chip"
              onClick={() => setIdea(PRESET_IDEAS[Math.floor(Math.random() * PRESET_IDEAS.length)].idea)}
            >
              🎲 随机灵感
            </button>
          </div>
        </div>
        {aiError && <div className="ai-error">{aiError}</div>}
      </Panel>

      <Panel className="lobby-options">
        <div className="opt-row">
          <span className="opt-label">玩法</span>
          <Segmented
            options={[
              ['auto', '自动'],
              ['card', '🃏 卡牌'],
              ['build', '🏰 经营'],
              ['grid', '🕵️ 潜行'],
              ['dice', '🎲 骰子'],
            ]}
            value={kindOverride}
            onChange={(v) => setKindOverride(v as GameKind | 'auto')}
          />
          <span className="opt-label">难度</span>
          <Segmented
            options={[
              ['auto', '自动'],
              ['easy', '休闲'],
              ['normal', '标准'],
              ['hard', '困难'],
            ]}
            value={difficulty}
            onChange={(v) => setDifficulty(v as Difficulty | 'auto')}
          />
          <span className="opt-label">种子</span>
          <input
            className="seed-input"
            value={seedText}
            placeholder="留空随机"
            onChange={(e) => setSeedText(e.target.value)}
          />
        </div>
        <div className="opt-row">
          <span className="opt-label">题材</span>
          <select value={themeOverride} onChange={(e) => setThemeOverride(e.target.value)} className="opt-select">
            <option value="auto">自动识别</option>
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          {(kindOverride === 'card' || kindOverride === 'auto') && (
            <>
              <span className="opt-label">层数(卡牌)</span>
              <select className="opt-select" value={floors} onChange={(e) => setFloors(Number(e.target.value))}>
                <option value={0}>自动</option>
                {[3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <option key={n} value={n}>
                    {n} 层
                  </option>
                ))}
              </select>
            </>
          )}
          {(kindOverride === 'card' || kindOverride === 'auto') && (
            <>
              <span className="opt-label">献祭模式</span>
              <Segmented
                options={[
                  ['auto', '自动'],
                  ['yes', '开'],
                  ['no', '关'],
                ]}
                value={sacrifice === null ? 'auto' : sacrifice ? 'yes' : 'no'}
                onChange={(v) => setSacrifice(v === 'auto' ? null : v === 'yes')}
              />
              <span className="opt-label">特性</span>
              <select className="opt-select" value={perk} onChange={(e) => setPerk(e.target.value as PerkId | 'auto')}>
                <option value="auto">自动</option>
                <option value="lifesteal">🩸 饮血</option>
                <option value="thorns">🌵 荆棘</option>
                <option value="berserk">🔥 狂战</option>
                <option value="regen">🌿 回息</option>
                <option value="fortify">🏰 堡垒</option>
                <option value="insight">📜 洞察</option>
                <option value="">无</option>
              </select>
            </>
          )}
          {(kindOverride === 'build' || kindOverride === 'auto') && (
            <>
              <span className="opt-label">回合数(经营)</span>
              <select className="opt-select" value={turns} onChange={(e) => setTurns(Number(e.target.value))}>
                <option value={0}>自动</option>
                {[8, 10, 12, 14, 16, 18, 20, 24].map((n) => (
                  <option key={n} value={n}>
                    {n} 回合
                  </option>
                ))}
              </select>
            </>
          )}
          {(kindOverride === 'grid' || kindOverride === 'auto') && (
            <>
              <span className="opt-label">宝物数(潜行)</span>
              <select className="opt-select" value={treasures} onChange={(e) => setTreasures(Number(e.target.value))}>
                <option value={0}>自动</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} 件
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <div className="dim small-note">
          改完设置后点「生成游戏」重新解析即可应用。玩法说明：卡牌=回合制构筑战斗 · 经营=建造交易达成目标 ·
          潜行=网格地图躲避守卫收集宝物。射击/塔防/多人等玩法不受支持，会自动转化为最接近的方案并说明。
        </div>
      </Panel>

      {parsed && (
        <Panel className="lobby-preview">
          <div className="preview-head" style={{ borderColor: theme?.hue }}>
            <div>
              <div className="preview-title">{parsed.config.title}</div>
              <div className="preview-tagline">{parsed.config.tagline}</div>
            </div>
            <div className="preview-badges">
              <KindBadge kind={parsed.config.kind} />
              <span className="badge">{diffLabel(parsed.config.difficulty)}</span>
              {aiUsed && <span className="badge badge-ai">AI 增强</span>}
              <span className="dim">
                种子 {parsed.config.seed} · 识别置信度 {Math.round(parsed.confidence * 100)}%
              </span>
            </div>
          </div>
          <div className="preview-desc">{parsed.config.description}</div>
          <div className="preview-detail">
            {parsed.config.kind === 'card' && (
              <>
                ▶ {parsed.config.floors} 层 · 初始牌组 {parsed.config.startDeck.reduce((s, r) => s + r.count, 0)} 张 ·
                HP {parsed.config.player.maxHp}
                {parsed.config.sacrificePerFloor ? ' · 献祭模式：每层拿新牌必须弃一张' : ''}
                {parsed.config.perks.length ? ` · 特性:${parsed.config.perks.join('/')}` : ''}
              </>
            )}
            {parsed.config.kind === 'build' && (
              <>
                ▶ {parsed.config.turns} 回合 · 目标
                {parsed.config.goal.metric === 'prosperity'
                  ? `繁荣度 ${parsed.config.goal.target}`
                  : parsed.config.goal.metric === 'gold'
                    ? `金币 ${parsed.config.goal.target}`
                    : '存活'}{' '}
                · 初始资金 {parsed.config.start.gold}
              </>
            )}
            {parsed.config.kind === 'grid' && (
              <>
                ▶ {parsed.config.width}×{parsed.config.height} 地图 · {parsed.config.guards.length} 名守卫 · 需{' '}
                {parsed.config.requireTreasures} 件宝物 · 体力 {parsed.config.stamina}
              </>
            )}
            {parsed.config.kind === 'dice' && (
              <>
                ▶ {parsed.config.rounds} 轮 · 你的骰子 {parsed.config.player.dice}d{parsed.config.sides} · 对手{' '}
                {parsed.config.enemy.name}({parsed.config.enemy.dice}d{parsed.config.sides}, HP {parsed.config.enemy.hp}
                )
              </>
            )}
          </div>
          {parsed.notes.length > 0 && (
            <div className="parse-notes">
              {parsed.notes.map((n, i) => (
                <div key={i}>💡 {n}</div>
              ))}
            </div>
          )}
          {parsed.unsupported.length > 0 && (
            <div className="parse-unsupported">
              {parsed.unsupported.map((n, i) => (
                <div key={i}>⚠️ {n}</div>
              ))}
            </div>
          )}
          <div className="preview-actions">
            <Btn variant="primary" big onClick={launch}>
              ▶ 开始游戏
            </Btn>
            <Btn onClick={saveCfg}>💾 保存到作品库</Btn>
            <Btn onClick={exportCfg}>⬇ 导出配置</Btn>
            <Btn onClick={shareCfg}>🔗 复制分享链接</Btn>
          </div>
        </Panel>
      )}

      <div className="lobby-library">
        <div className="library-head">
          <h2>
            📚 我的作品库 <span className="dim">({library.length})</span>
          </h2>
          <div>
            <Btn onClick={() => importRef.current?.click()}>⬆ 导入配置</Btn>
            <input
              ref={importRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportFile(f);
                e.currentTarget.value = '';
              }}
            />
          </div>
        </div>
        {library.length === 0 && (
          <div className="dim">还没有保存的作品。生成一局游戏并「保存到作品库」，或导入他人分享的 JSON 配置。</div>
        )}
        <div className="library-grid">
          {library.map((e) => (
            <div key={e.id} className="library-card">
              <div className="library-card-head">
                <KindBadge kind={e.config.kind} />
                <span className="dim">种子 {e.config.seed}</span>
                {e.lastResult && (
                  <span className={`badge ${e.lastResult === 'win' ? 'badge-win' : 'badge-lose'}`}>
                    {e.lastResult === 'win' ? '已通关' : '曾失败'}
                  </span>
                )}
              </div>
              <div className="library-title">{e.config.title}</div>
              <div className="library-tagline dim">{e.config.tagline}</div>
              <div className="library-actions">
                <Btn variant="primary" onClick={() => onLaunch({ config: e.config, libraryId: e.id })}>
                  ▶ 玩
                </Btn>
                <Btn onClick={() => import('../../state/library').then((lib) => lib.exportConfig(e.config))}>⬇</Btn>
                <Btn
                  variant="danger"
                  onClick={() => {
                    import('../../state/library').then((lib) => setLibrary(lib.removeFromLibrary(e.id)));
                  }}
                >
                  删除
                </Btn>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={showAi} onClose={() => setShowAi(false)}>
        <div className="ai-settings">
          <h3>AI 增强生成设置</h3>
          <p className="dim">
            可选功能。提供 OpenAI 兼容接口后，AI 会帮你把创意转成更贴合的参数与文案。
            <b>安全机制</b>：模型只输出受限参数(类型/主题/难度/数值)，实际配置仍由本地确定性生成器产出并通过 Schema
            校验；任何模型代码都不会被执行，接口异常时自动回退离线解析。
          </p>
          <label>
            接口地址
            <input
              value={aiSettings.baseUrl}
              onChange={(e) => setAiSettings({ ...aiSettings, baseUrl: e.target.value })}
            />
          </label>
          <label>
            API Key
            <input
              type="password"
              value={aiSettings.apiKey}
              onChange={(e) => setAiSettings({ ...aiSettings, apiKey: e.target.value })}
            />
          </label>
          <label>
            模型名
            <input value={aiSettings.model} onChange={(e) => setAiSettings({ ...aiSettings, model: e.target.value })} />
          </label>
          <div className="overlay-row">
            <Btn
              variant="primary"
              onClick={() => {
                saveAiSettings(aiSettings);
                setShowAi(false);
              }}
            >
              保存
            </Btn>
            <Btn onClick={() => setShowAi(false)}>取消</Btn>
          </div>
        </div>
      </Modal>

      <footer className="lobby-foot dim">
        全部生成与游玩在浏览器本地离线完成 · 配置带版本号与随机种子，可导出分享 · 同种子可复现同一局游戏
      </footer>
    </div>
  );
}

function fakeParseResult(config: GameConfig, _from: string): ParseResult {
  void _from;
  return {
    config,
    notes: [],
    unsupported: [],
    confidence: 0.9,
    detectedKind: config.kind,
    detectedTheme: config.theme,
    detectedDifficulty: config.difficulty,
    detected: {},
  };
}

function seedFromText(t: string): number | undefined {
  const s = t.trim();
  if (!s) return undefined;
  if (/^\d+$/.test(s)) return parseInt(s, 10) % 2147483648;
  // 字符串种子哈希
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0;
  return h;
}

function diffLabel(d: Difficulty): string {
  return d === 'easy' ? '休闲' : d === 'hard' ? '困难' : '标准';
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: [string, string][];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="segmented">
      {options.map(([v, label]) => (
        <button key={v} className={`seg ${value === v ? 'seg-on' : ''}`} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}
