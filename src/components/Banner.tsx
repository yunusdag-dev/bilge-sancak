import type { EmblemKind } from '../types';
import { getBanner } from '../data/banners';
import emblems from '../data/emblems.json';

/** Sancak sembolü. Çizimler src/data/emblems.json içindedir: .d koyu ayrıntı, .o kenar çizgili gövde. */
export function Emblem({ kind, size = 20, color, detail }: { kind: EmblemKind; size?: number; color: string; detail: string }) {
  const e = emblems[kind];
  return (
    <svg viewBox={e.viewBox} width={size} height={size} fill={color} aria-hidden className="emblem"
      style={{ '--detail': detail } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: e.body }} />
  );
}

/** Küçük sancak rozeti (yuvarlak). */
export function BannerBadge({ bannerId, size = 28 }: { bannerId: string; size?: number }) {
  const b = getBanner(bannerId);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 shadow"
      style={{ width: size, height: size, background: b.color, borderColor: b.accent }}
    >
      <Emblem kind={b.emblem} size={size * 0.72} color={b.ink ?? b.accent} detail={b.color} />
    </span>
  );
}

/** Dalgalanan sancak bayrağı çizimi (menü ve maç sonu için). */
export function BannerFlag({ bannerId, className = '', width = 64 }: { bannerId: string; className?: string; width?: number }) {
  const b = getBanner(bannerId);
  const h = width * 1.45;
  const icon = (size: number, left: number, top: number) => (
    <span key={`${left}-${top}`} className="absolute" style={{ left: `${left}%`, top: `${top}%`, transform: 'translate(-50%, -50%)' }}>
      <Emblem kind={b.emblem} size={width * size} color={b.ink ?? b.accent} detail={b.color} />
    </span>
  );
  return (
    <div className={`relative ${className}`} style={{ width, height: h }}>
      <svg viewBox="0 0 64 93" width={width} height={h}>
        <rect x="2" y="0" width="4" height="93" fill="#5b4326" />
        <path d="M6 4 H62 V70 L34 84 L6 70 Z" fill={b.color} stroke={b.accent} strokeWidth="2.5" />
        <path d="M12 10 H56 V66 L34 77 L12 66 Z" fill="none" stroke={b.accent} strokeOpacity="0.5" strokeWidth="1" />
      </svg>
      {/* Fransa sancağında üç zambak vardır */}
      {b.emblem === 'lilies' ? [icon(0.29, 37, 28), icon(0.29, 69, 28), icon(0.29, 53, 55)] : icon(0.68, 53, 42)}
    </div>
  );
}
