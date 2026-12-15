import type { ReactNode, CSSProperties } from 'react';
import type { GameKind } from '../core/schema';
import { THEME_MAP } from '../core/content';

export function KindBadge({ kind }: { kind: GameKind }) {
  const map = {
    card: { label: '卡牌构筑', cls: 'badge-card' },
    build: { label: '经营策略', cls: 'badge-build' },
    grid: { label: '潜行探索', cls: 'badge-grid' },
    dice: { label: '骰子对决', cls: 'badge-dice' },
  } as const;
  const m = map[kind];
  return <span className={`badge ${m.cls}`}>{m.label}</span>;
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
