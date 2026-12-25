import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import type { GameConfig, GameKind } from '../core/schema';
import { shareUrlFor, compactShareUrl } from '../core/share';
import { THEME_MAP } from '../core/content';
import { PixelIcon, type IconName } from './pixelIcons';
import { animateEndCard } from './adapters/motionFx';

export function KindBadge({ kind }: { kind: GameKind }) {
  const map: Record<GameKind, { label: string; cls: string; icon: IconName }> = {
    card: { label: '卡牌构筑', cls: 'badge-card', icon: 'card' },
    build: { label: '经营策略', cls: 'badge-build', icon: 'build' },
    grid: { label: '潜行探索', cls: 'badge-grid', icon: 'stealth' },
    dice: { label: '骰子对决', cls: 'badge-dice', icon: 'dice' },
    rhythm: { label: '节奏打击', cls: 'badge-rhythm', icon: 'music' },
    puzzle: { label: '点灯解谜', cls: 'badge-puzzle', icon: 'spark' },
  };
  const m = map[kind];
  return (
    <span className={`badge ${m.cls}`}>
      <PixelIcon name={m.icon} size={12} /> {m.label}
    </span>
  );
}

export function ThemeDot({ themeId }: { themeId: string }) {
  const t = THEME_MAP.get(themeId);
  return <span className="theme-dot" style={{ background: t?.hue ?? '#888' }} title={t?.label ?? themeId} />;
}

export function Meter({
  value,
  max,
  color,
  label,
  compact,
}: {
  value: number;
  max: number;
  color: string;
  label?: string;
  compact?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className={`meter ${compact ? 'meter-compact' : ''}`}>
      {label && <span className="meter-label">{label}</span>}
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      {label && (
        <span className="meter-num">
          {Math.round(value)}/{max}
        </span>
      )}
    </div>
  );
}

export function Btn({
  children,
  onClick,
  variant = 'default',
  disabled,
  style,
  title,
  big,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: CSSProperties;
  title?: string;
  big?: boolean;
}) {
  return (
    <button
      className={`btn btn-${variant} ${big ? 'big' : ''}`}
      onClick={onClick}
      disabled={disabled}
      style={style}
      title={title}
    >
      {children}
    </button>
  );
}

export function Panel({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`panel ${className ?? ''}`} style={style}>
      {children}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  width,
}: {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  width?: number;
}) {
  if (!open) return null;
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" style={{ maxWidth: width ?? 560 }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function LogFeed({ log, height }: { log: { text: string; kind: string }[]; height?: number }) {
  const kindCls: Record<string, string> = { info: '', good: 'log-good', bad: 'log-bad', warn: 'log-warn' };
  return (
    <div className="log-feed" style={{ maxHeight: height ?? 150 }}>
      {log.slice(-40).map((l, i) => (
        <div key={i} className={`log-line ${kindCls[l.kind] ?? ''}`}>
          {l.text}
        </div>
      ))}
    </div>
  );
}

/** 当前这一局的配置，供结算面板生成“同一局”的分享链接。 */
export const ShareContext = createContext<GameConfig | null>(null);

function ChallengeButton({ title, art }: { title: string; art?: string }) {
  const cfg = useContext(ShareContext);
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [short, setShort] = useState<string | null>(null);
  // 先压好链接：点击后再等异步结果，部分浏览器会拒绝写剪贴板
  useEffect(() => {
    if (cfg) void compactShareUrl(cfg, window.location.origin, window.location.pathname).then(setShort);
  }, [cfg]);
  if (!cfg) return null;
  const url = short ?? shareUrlFor(cfg, window.location.origin, window.location.pathname);
  const text = `我刚玩了「${cfg.title}」：${title}。${art ? `\n${art}\n` : ''}同一局，你来试试？`;
  const local = window.location.protocol === 'file:';
  const sentence = `句子「${cfg.parsedFrom ?? cfg.title}」种子 ${cfg.seed}`;
  const send = async () => {
    try {
      if (local) {
        // 本地单文件没有可点开的网址，发句子和种子，对方能开出同一局
        await navigator.clipboard.writeText(`${text} ${sentence}`);
      } else if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: cfg.title, text, url });
        return;
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
      }
      setState('copied');
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setState('manual');
    }
  };
  return (
    <>
      <Btn onClick={send}>{state === 'copied' ? '已复制，去发给朋友' : '发给朋友挑战'}</Btn>
      {state === 'manual' && (
        <input
          className="share-manual"
          readOnly
          value={local ? sentence : url}
          onFocus={(e) => e.target.select()}
          aria-label="分享链接"
        />
      )}
    </>
  );
}

/** 六个内核共用的结算面板：徽章 + 标题 + 得分明细 + 两个出口。 */
export function EndOverlay({
  win,
  title,
  lines,
  onRestart,
  onExit,
  restartLabel = '再来一局（新种子）',
  seed,
  art,
}: {
  art?: string;
  win: boolean;
  title: string;
  lines: string[];
  onRestart: () => void;
  onExit: () => void;
  restartLabel?: string;
  seed?: number;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    animateEndCard(cardRef.current);
  }, []);
  const cfg = useContext(ShareContext);
  // 带着上一句回大厅，改几个字就能开下一盒
  const remix = () => {
    try {
      if (cfg?.parsedFrom) sessionStorage.setItem('ola.remix', cfg.parsedFrom);
    } catch {
      /* 存不了就空着大厅 */
    }
    onExit();
  };
  return (
    <div className="overlay">
      <div ref={cardRef} className={`end-card ${win ? 'end-win' : 'end-lose'}`}>
        <div className="end-badge">
          <PixelIcon name={win ? 'trophy' : 'skull'} size={32} />
        </div>
        <div className="end-title">{title}</div>
        <div className="end-verdict">
          {win ? '漂亮的一局' : '再接再厉'}
          {typeof seed === 'number' ? ` · 种子 ${seed}` : ''}
        </div>
        <ul className="end-stats">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        {art && <pre className="result-art">{art}</pre>}
        <div className="end-actions">
          <Btn variant="primary" onClick={onRestart}>
            {restartLabel}
          </Btn>
          <ChallengeButton title={title} art={art} />
          <Btn onClick={remix}>改一句再玩</Btn>
        </div>
      </div>
    </div>
  );
}
