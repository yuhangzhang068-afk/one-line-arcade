import { useEffect, useRef, useState } from 'react';
import type { GameConfig, GameKind, Difficulty, PerkId } from '../../core/schema';
import { parseIdea, type ParseOverrides, type ParseResult } from '../../core/generator/parser';
import { PRESET_IDEAS } from '../../core/generator/presets';
import { THEMES } from '../../core/content';
import { aiParseIdea, loadAiSettings, saveAiSettings, type AiSettings } from '../../core/ai/aiClient';
import { loadLibrary } from '../../state/library';
import { decodeShare, shareUrlFor, compactShareUrl } from '../../core/share';
import { Btn, KindBadge, Modal } from '../shared';
import { Cartridge } from '../cartridge';
import { PixelIcon } from '../pixelIcons';
import { playSfx } from '../audio';
import { animateCartOut } from '../adapters/motionFx';

export interface LobbyLaunch {
  config: GameConfig;
  libraryId?: string;
}

interface Props {
  onLaunch: (launch: LobbyLaunch) => void;
}

/** 压带动画时长：与 CSS 中 ram-stroke / press-blank 扫描保持一致。 */
const PRESS_MS = 860;
/** 首屏默认摆在压带舱里的样带（真实解析结果，不是占位图）。 */
const SAMPLE_PRESET = PRESET_IDEAS[0];
const SAMPLE_RESULT: ParseResult = parseIdea(SAMPLE_PRESET.idea, SAMPLE_PRESET.overrides, SAMPLE_PRESET.seed);

const KIND_NAMES: Record<GameKind | 'auto', string> = {
  auto: '自动',
  card: '卡牌',
  build: '经营',
  grid: '潜行',
  dice: '骰子',
  rhythm: '节奏',
  puzzle: '解谜',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function Lobby({ onLaunch }: Props) {
  const [idea, setIdea] = useState(() => {
    try {
      return sessionStorage.getItem('ola.remix') ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem('ola.remix');
    } catch {
      /* 忽略 */
    }
  }, []);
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
  const [pressedIdea, setPressedIdea] = useState('');
  const [pressing, setPressing] = useState(false);
  const [pressCount, setPressCount] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => loadAiSettings());
  const [library, setLibrary] = useState(() => loadLibrary());
  const [toast, setToast] = useState<string | null>(null);
  const [share, setShare] = useState<{ url: string; title: string; seed: number } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  // 新卡带压出时用 Motion 做落地动效（首屏样带不做入场动画，避免截图/首屏闪烁）
  useEffect(() => {
    if (pressCount > 0) animateCartOut(cartRef.current);
  }, [pressCount]);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  };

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
    const code = m[1];
    // 读过就清掉，否则回大厅或刷新又会被拉回这一局
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    void decodeShare(code).then((cfg) => {
      if (!cfg) return showToast('分享链接已损坏或来自旧版本，已回到大厅');
      return import('../../state/library').then((lib) => {
        // 架子满了就不自动收藏，别让别人的链接挤掉自己的卡带
        if (lib.loadLibrary().length < lib.LIBRARY_LIMIT) lib.saveToLibrary(cfg);
        onLaunch({ config: cfg });
      });
    });
    // 仅在首次挂载时读取分享链接
  }, []);

  const [shortUrl, setShortUrl] = useState<{ cfg: unknown; url: string } | null>(null);
  useEffect(() => {
    if (!parsed) return;
    const cfg = parsed.config;
    void compactShareUrl(cfg, window.location.origin, window.location.pathname).then((url) =>
      setShortUrl({ cfg, url })
    );
  }, [parsed]);

  // 今日卡带：日期当种子，同一版本下所有人拿到同一局
  const playToday = () => {
    const now = new Date();
    const day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const preset = PRESET_IDEAS[day % PRESET_IDEAS.length];
    onLaunch({ config: parseIdea(preset.idea, {}, day).config });
  };

  const shareCfg = () => {
    if (!parsed) return;
    // 本地单文件没有网址：链接打不开还会带出本机路径，改为复制句子和种子
    if (window.location.protocol === 'file:') {
      const { title, seed, parsedFrom } = parsed.config;
      const text = `一句话游戏机：输入「${parsedFrom ?? title}」，种子 ${seed}，就是同一局。`;
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      return showToast(text);
    }
    const url =
      shortUrl?.cfg === parsed.config
        ? shortUrl.url
        : shareUrlFor(parsed.config, window.location.origin, window.location.pathname);
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(url).catch(() => undefined);
    setShare({ url, title: parsed.config.title, seed: parsed.config.seed });
  };

  const doParse = async (text: string, seed?: number) => {
    const input = text.trim();
    if (!input || pressing) return;
    setPressing(true);
    setAiError(null);
    playSfx('coin');
    const thump = window.setTimeout(() => playSfx('cart'), 420);
    const started = performance.now();
    try {
      const s = seed ?? seedFromText(seedText) ?? Math.floor(Math.random() * 2147483647);
      let result: ParseResult;
      if (aiSettings.enabled) {
        // 机台设置里手动选的项优先于模型
        const r = await aiParseIdea(input, aiSettings, s, undefined, effectiveOverrides());
        setAiUsed(!!r.aiUsed);
        if (r.error) setAiError(r.error);
        if (r.config) {
          result = fakeParseResult(r.config, input);
        } else {
          result = parseIdea(input, effectiveOverrides(), s);
          setAiUsed(false);
        }
      } else {
        result = parseIdea(input, effectiveOverrides(), s);
        setAiUsed(false);
      }
      // 让「压带」动效至少完整走一遍，再把新卡带吐出来
      const rest = PRESS_MS - (performance.now() - started);
      if (rest > 0) await sleep(rest);
      setParsed(result);
      setPressedIdea(input);
      setPressCount((c) => c + 1);
    } finally {
      window.clearTimeout(thump);
      setPressing(false);
    }
  };

  const reroll = () => {
    if (!idea.trim() || pressing) return;
    const next = Math.floor(Math.random() * 2147483647);
    setSeedText(String(next));
    void doParse(idea, next);
  };

  const launch = () => {
    if (!parsed) return;
    playSfx('coin');
    onLaunch({ config: parsed.config });
  };

  const saveCfg = () => {
    if (!parsed) return;
    import('../../state/library').then((lib) => {
      const before = lib.loadLibrary();
      const after = lib.saveToLibrary(parsed.config);
      setLibrary(lib.loadLibrary());
      const dropped = before.some((b) => !after.some((a) => a.id === b.id));
      showToast(dropped ? '已放上卡带架；架子满 60 盒，最旧的一盒被换下' : '已放上卡带架');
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
        showToast(`导入被拒绝：该文件不是合法的游戏配置（${outcome.errors[0] ?? '格式不符'}）`);
        return;
      }
      const before = lib.loadLibrary();
      const after = lib.saveToLibrary(outcome.config);
      setLibrary(lib.loadLibrary());
      if (before.some((b) => !after.some((a) => a.id === b.id))) showToast('架子满 60 盒，最旧的一盒被换下');
      onLaunch({ config: outcome.config });
    } catch {
      showToast('导入失败：不是合法的 JSON 文件');
    }
  };

  const shown = parsed ?? SAMPLE_RESULT;
  const isSample = !parsed;
  const theme = THEMES.find((t) => t.id === shown.config.theme) ?? null;
  const canCoin = idea.trim().length > 0;
  // 投币口状态跟着流程走：待投币 → 可投币 → 已压印（改了句子又回到可投币）
  const coinState = pressing
    ? '投币中'
    : !canCoin
      ? '待投币'
      : parsed && idea.trim() === pressedIdea
        ? '已压印'
        : '可投币';

  return (
    <div className="lobby">
      <header className="arcade-marquee">
        <div className="marquee-badge">
          <PixelIcon name="slot" size={32} />
        </div>
        <div className="marquee-copy">
          <h1>
            一句话游戏机 <span className="en">ONE-LINE ARCADE</span>
          </h1>
          <p className="lobby-sub">
            投进一句话，机器给你压出一盒独一无二的卡带：
            <span className="nb">卡牌构筑</span> / <span className="nb">经营策略</span> /{' '}
            <span className="nb">潜行探索</span> / <span className="nb">骰子对决</span> /{' '}
            <span className="nb">节奏打击</span> / <span className="nb">点灯解谜</span>
          </p>
        </div>
        <div className="marquee-lamps" aria-hidden="true">
          {Array.from({ length: 9 }).map((_, i) => (
            <span key={i} className={i % 2 === 0 ? 'lamp lamp-on' : 'lamp'} />
          ))}
        </div>
      </header>

      <section
        className={`arcade-machine ${pressing ? 'is-pressing' : ''} ${parsed ? 'has-result' : ''}`}
        aria-label="一句话游戏机机身"
      >
        <span className="machine-screw s-tl" aria-hidden="true" />
        <span className="machine-screw s-tr" aria-hidden="true" />
        <span className="machine-screw s-bl" aria-hidden="true" />
        <span className="machine-screw s-br" aria-hidden="true" />
        <div className="machine-body">
          <aside className="coin-tower" aria-label="投币口">
            <div className="coin-tower-title">
              <span>投币口</span>
              <span className="en">INSERT</span>
            </div>
            <div className={`coin-plate ${canCoin ? 'coin-ready' : ''}`}>
              <span className="coin-drop" aria-hidden="true">
                <PixelIcon name="coin" size={16} />
              </span>
              <span className="coin-slit" aria-hidden="true" />
            </div>
            <div className="coin-led-row">
              <span className={`coin-led ${canCoin ? 'on' : ''}`} aria-hidden="true" />
              <span className="coin-led-text">{coinState}</span>
            </div>
            <ol className="machine-steps">
              <li>写一句点子</li>
              <li>投币压带</li>
              <li>取出卡带</li>
              <li>插带开玩</li>
            </ol>
            <div className="cab-stick" aria-hidden="true">
              <i />
            </div>
          </aside>

          <div className="machine-main">
            <div className="press-bay">
              <div className="press-rig" data-sample={isSample}>
                <div className="press-label">
                  <span>压带机</span>
                  <span className="en">{isSample ? 'SAMPLE' : 'PRESS'}</span>
                </div>
                <div className="press-beam" aria-hidden="true" />
                <div className="press-head" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="press-stage">
                  {pressing ? (
                    <div className="press-blank" aria-hidden="true">
                      <span className="press-blank-text">PRESSING</span>
                    </div>
                  ) : (
                    <div className="press-cart" ref={cartRef} key={`cart-${shown.config.seed}-${pressCount}`}>
                      <Cartridge
                        seed={shown.config.seed}
                        title={shown.config.title}
                        kind={shown.config.kind}
                        size={1}
                      />
                    </div>
                  )}
                </div>
                <div className="press-status">
                  {pressing ? (
                    <span className="status-press">压带中…</span>
                  ) : isSample ? (
                    <span>样带 · 写下你的句子再压一盒</span>
                  ) : (
                    <span>已压印 · 种子 #{String(shown.config.seed).slice(-6)}</span>
                  )}
                </div>
              </div>

              <div className="press-info panel">
                {pressing ? (
                  <div className="press-wait">
                    <PixelIcon name="cartridge" size={24} />
                    <div>
                      <div className="press-wait-title">正在压带…</div>
                      <div className="dim">
                        压板落下，新卡带的像素标签与规则参数都由种子决定——同一句话换个种子，压出来的是另一盒。
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="preview-head" style={{ borderColor: theme?.hue }}>
                      <div>
                        <div className="preview-title">{shown.config.title}</div>
                        <div className="preview-tagline">{shown.config.tagline}</div>
                      </div>
                      <div className="preview-badges">
                        <KindBadge kind={shown.config.kind} />
                        <span className="badge">{diffLabel(shown.config.difficulty)}</span>
                        {aiUsed && !isSample && <span className="badge badge-ai">AI 增强</span>}
                        <span className="dim">
                          种子 {shown.config.seed} · 置信度 {Math.round(shown.confidence * 100)}%
                        </span>
                      </div>
                    </div>
                    <div className="preview-desc">{shown.config.description}</div>
                    <div className="preview-detail">
                      <ConfigDetail config={shown.config} />
                    </div>
                    {isSample ? (
                      <div className="sample-hint">
                        <PixelIcon name="info" size={12} />
                        <span>
                          这是本机的样带。写下你的句子，按「投币压带 ·
                          生成游戏」压出属于你的卡带；同句换种子，标签与规则都会变。
                        </span>
                      </div>
                    ) : (
                      <>
                        {shown.notes.length > 0 && (
                          <div className="parse-notes">
                            {shown.notes.map((n, i) => (
                              <div key={i}>{n}</div>
                            ))}
                          </div>
                        )}
                        {shown.unsupported.length > 0 && (
                          <div className="parse-unsupported">
                            {shown.unsupported.map((n, i) => (
                              <div key={i}>{n}</div>
                            ))}
                          </div>
                        )}
                        <div className="preview-actions">
                          <Btn variant="primary" big onClick={launch}>
                            <PixelIcon name="slot" size={15} /> 开始游戏
                          </Btn>
                          <Btn onClick={saveCfg}>
                            <PixelIcon name="cartridge" size={13} /> 保存到卡带架
                          </Btn>
                          <Btn onClick={exportCfg}>
                            <PixelIcon name="scrl" size={13} /> 导出配置
                          </Btn>
                          <Btn onClick={shareCfg}>
                            <PixelIcon name="share" size={13} /> 复制分享链接
                          </Btn>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="machine-console">
              <div className="console-screen">
                <div className="console-head">
                  <label className="console-prompt" htmlFor="idea-input">
                    <PixelIcon name="spark" size={10} /> 输入一句点子
                  </label>
                  <span className="console-count">{idea.trim().length} 字</span>
                </div>
                <textarea
                  id="idea-input"
                  className="idea-input"
                  value={idea}
                  placeholder="例：一座地下城只有七层，每下降一层必须永久失去一项能力，但可以获得一件武器。"
                  maxLength={500}
                  onChange={(e) => setIdea(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void doParse(idea);
                  }}
                  rows={3}
                />
                <span className="console-scan" aria-hidden="true" />
              </div>
              <div className="console-side">
                <Btn variant="primary" big disabled={!canCoin || pressing} onClick={() => void doParse(idea)}>
                  <PixelIcon name="coin" size={16} /> {pressing ? '压带中…' : '投币压带 · 生成游戏'}
                </Btn>
                <div className="console-seed">
                  <label className="opt-label" htmlFor="seed-input">
                    种子
                  </label>
                  <input
                    id="seed-input"
                    className="seed-input"
                    value={seedText}
                    placeholder="留空随机"
                    onChange={(e) => setSeedText(e.target.value)}
                  />
                  <button
                    className="mini-key"
                    disabled={!canCoin || pressing}
                    onClick={reroll}
                    title="同一句话换一个种子，压出另一盒卡带"
                  >
                    <PixelIcon name="restart" size={10} /> 换种子
                  </button>
                </div>
              </div>
              <div className="console-keys">
                <span className="keys-label">试机点子</span>
                {PRESET_IDEAS.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    className="idea-chip"
                    onClick={() => {
                      setIdea(p.idea);
                      void doParse(p.idea, p.seed);
                    }}
                  >
                    {p.tag}
                  </button>
                ))}
                <button className="idea-chip idea-chip-alt" onClick={playToday}>
                  <PixelIcon name="star" size={10} /> 今日卡带
                </button>
                <button
                  className="idea-chip idea-chip-alt"
                  onClick={() => setIdea(PRESET_IDEAS[Math.floor(Math.random() * PRESET_IDEAS.length)].idea)}
                >
                  <PixelIcon name="spark" size={10} /> 随机灵感
                </button>
              </div>
            </div>

            {aiError && <div className="ai-error">{aiError}</div>}

            <details className="machine-dip">
              <summary>
                机台设置 · DIP 开关
                <span className="dip-current">
                  玩法 {KIND_NAMES[kindOverride]} · 难度 {difficulty === 'auto' ? '自动' : diffLabel(difficulty)}
                </span>
              </summary>
              <div className="dip-body">
                <div className="opt-row">
                  <span className="opt-label">玩法</span>
                  <Segmented
                    options={[
                      ['auto', '自动'],
                      ['card', '卡牌'],
                      ['build', '经营'],
                      ['grid', '潜行'],
                      ['dice', '骰子'],
                      ['rhythm', '节奏'],
                      ['puzzle', '解谜'],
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
                  <span className="opt-label">题材</span>
                  <select
                    value={themeOverride}
                    onChange={(e) => setThemeOverride(e.target.value)}
                    className="opt-select"
                  >
                    <option value="auto">自动识别</option>
                    {THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="opt-row">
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
                      <select
                        className="opt-select"
                        value={perk}
                        onChange={(e) => setPerk(e.target.value as PerkId | 'auto')}
                      >
                        <option value="auto">自动</option>
                        <option value="lifesteal">饮血</option>
                        <option value="thorns">荆棘</option>
                        <option value="berserk">狂战</option>
                        <option value="regen">回息</option>
                        <option value="fortify">堡垒</option>
                        <option value="insight">洞察</option>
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
                      <select
                        className="opt-select"
                        value={treasures}
                        onChange={(e) => setTreasures(Number(e.target.value))}
                      >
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
                <div className="dim small-note">
                  改完设置后点「投币压带 · 生成游戏」重新解析即可应用。玩法说明：卡牌=回合制构筑战斗 ·
                  经营=建造交易达成目标 · 潜行=网格地图躲避守卫收集宝物 · 骰子=掷骰攻守对决 · 节奏=跟拍接音符 ·
                  解谜=点灯翻转机关。射击/塔防/多人等玩法不受支持，会自动转化为最接近的方案并说明。
                </div>
              </div>
            </details>
          </div>
        </div>
      </section>

      <section className="cart-shelf" aria-label="卡带架">
        <div className="shelf-head">
          <h2>
            卡带架 <span className="shelf-sub">我的作品库 · {library.length} 盒</span>
          </h2>
          <Btn onClick={() => importRef.current?.click()}>
            <PixelIcon name="arrow" size={13} /> 导入配置
          </Btn>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportFile(f);
              e.currentTarget.value = '';
            }}
          />
        </div>
        <div className="shelf-unit">
          <div className="shelf-deck">
            {library.length === 0 ? (
              <div className="shelf-empty">
                <div className="shelf-ghosts" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="shelf-ghost">
                      <PixelIcon name="cartridge" size={24} />
                    </span>
                  ))}
                </div>
                <p className="shelf-empty-note">
                  架子上还没有卡带。压出一盒后点「保存到卡带架」收藏到这里；也可以导入朋友分享的配置。
                </p>
              </div>
            ) : (
              <div className="shelf-items">
                {library.map((e) => (
                  <div key={e.id} className="shelf-item">
                    <div className="shelf-cart">
                      <Cartridge seed={e.config.seed} title={e.config.title} kind={e.config.kind} size={1} />
                    </div>
                    <div className="shelf-item-title" title={e.config.title}>
                      {e.config.title}
                    </div>
                    <div className="shelf-item-meta">
                      <KindBadge kind={e.config.kind} />
                      <span>#{String(e.config.seed).slice(-5)}</span>
                      {e.lastResult && (
                        <span className={`badge ${e.lastResult === 'win' ? 'badge-win' : 'badge-lose'}`}>
                          {e.lastResult === 'win' ? '已通关' : '曾失败'}
                        </span>
                      )}
                    </div>
                    <div className="shelf-item-actions">
                      <Btn variant="primary" onClick={() => onLaunch({ config: e.config, libraryId: e.id })}>
                        <PixelIcon name="slot" size={11} /> 玩
                      </Btn>
                      <Btn
                        onClick={() => import('../../state/library').then((lib) => lib.exportConfig(e.config))}
                        title="导出配置"
                      >
                        <PixelIcon name="scrl" size={11} />
                      </Btn>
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
            )}
          </div>
          <div className="shelf-plank" aria-hidden="true" />
        </div>
      </section>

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

      <Modal open={!!share} onClose={() => setShare(null)}>
        {share && (
          <ShareCard
            url={share.url}
            title={share.title}
            seed={share.seed}
            onClose={() => setShare(null)}
            onToast={showToast}
          />
        )}
      </Modal>

      {toast && (
        <div className="toast" role="status">
          <PixelIcon name="spark" size={12} /> {toast}
        </div>
      )}

      <footer className="lobby-foot dim">
        全部生成与游玩在浏览器本地离线完成 · 配置带版本号与随机种子，可导出分享 · 同种子可复现同一局游戏
      </footer>
    </div>
  );
}

/** 按内核列出关键规则数值的一行摘要。 */
function ConfigDetail({ config }: { config: GameConfig }) {
  if (config.kind === 'card') {
    return (
      <>
        ▸ {config.floors} 层 · 初始牌组 {config.startDeck.reduce((s, r) => s + r.count, 0)} 张 · HP{' '}
        {config.player.maxHp}
        {config.sacrificePerFloor ? ' · 献祭模式：每层拿新牌必须弃一张' : ''}
        {config.perks.length ? ` · 特性:${config.perks.join('/')}` : ''}
      </>
    );
  }
  if (config.kind === 'build') {
    return (
      <>
        ▸ 3×3 地块 · {config.turns} 天 · 目标人气 {config.goal.target}
      </>
    );
  }
  if (config.kind === 'grid') {
    return (
      <>
        ▸ {config.width}×{config.height} 地图 · {config.guards.length} 名守卫 · 需 {config.requireTreasures} 件宝物 ·
        体力 {config.stamina}
      </>
    );
  }
  if (config.kind === 'dice') {
    return (
      <>
        ▸ {config.rounds} 轮 · 你的骰子 {config.player.dice}d{config.sides} · 对手 {config.enemy.name}(
        {config.enemy.dice}d{config.sides}, HP {config.enemy.hp})
      </>
    );
  }
  if (config.kind === 'rhythm') {
    return (
      <>
        ▸ {config.bpm} BPM · {config.lanes} 轨 · {config.notes.length} 个音符 · 判定窗{' '}
        {Math.round(config.hitWindow * 1000)}ms · 需命中率 {Math.round(config.targetAccuracy * 100)}%
      </>
    );
  }
  return (
    <>
      ▸ {config.size}×{config.size} 灯阵 · {config.moves} 次点击 · 基准解 {config.par} 步
    </>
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
  return h & 0x7fffffff;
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

function ShareCard({
  url,
  title,
  seed,
  onClose,
  onToast,
}: {
  url: string;
  title: string;
  seed: number;
  onClose: () => void;
  onToast: (m: string) => void;
}) {
  const [qr, setQr] = useState<string>('');
  const [qrFail, setQrFail] = useState(false);
  useEffect(() => {
    let alive = true;
    setQrFail(false);
    import('qrcode')
      .then((m) =>
        m.default.toDataURL(url, {
          width: 420,
          margin: 2,
          color: { dark: '#17130fff', light: '#f4ead6ff' },
          errorCorrectionLevel: 'L',
        })
      )
      .then((d) => {
        if (alive) setQr(d);
      })
      .catch(() => {
        if (alive) setQrFail(true);
      });
    return () => {
      alive = false;
    };
  }, [url]);
  return (
    <div className="share-card">
      <h3>
        <PixelIcon name="trophy" size={20} /> 这一盒卡带已经压好
      </h3>
      <div className="share-summary">
        <b>{title}</b>
        <span className="badge">种子 {seed}</span>
      </div>
      <p className="dim">
        把链接或二维码递给朋友：同一句话 + 同一种子，打开就是同一局。二维码较密时，直接复制链接更稳。
      </p>
      <div className="share-body">
        <div className="share-qr">
          {qr ? (
            <img src={qr} alt="分享链接二维码" width={200} height={200} />
          ) : qrFail ? (
            <span className="dim share-qr-fail">这盒卡带内容较长，二维码装不下；请直接复制下方链接。</span>
          ) : (
            <span className="dim">正在压印二维码…</span>
          )}
        </div>
        <div className="share-side">
          <code className="share-url">{url}</code>
        </div>
      </div>
      <div className="overlay-row share-actions">
        <Btn
          variant="primary"
          onClick={() => {
            if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(url).catch(() => undefined);
            onToast('链接已复制到剪贴板');
          }}
        >
          <PixelIcon name="share" size={12} /> 复制链接
        </Btn>
        <Btn onClick={onClose}>关闭</Btn>
      </div>
    </div>
  );
}
