import { Bird, Leaf, Sun, Wheat } from 'lucide-react';
import type { EmblemKind } from '../types';
import { getBanner } from '../data/banners';

const ICONS = { sun: Sun, bird: Bird, leaf: Leaf, wheat: Wheat } as const;

export function Emblem({ kind, size = 20, color }: { kind: EmblemKind; size?: number; color?: string }) {
  const I = ICONS[kind];
  return <I size={size} color={color} strokeWidth={2.2} />;
}

/** Küçük sancak rozeti (yuvarlak). */
export function BannerBadge({ bannerId, size = 28 }: { bannerId: string; size?: number }) {
  const b = getBanner(bannerId);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border-2 shadow"
      style={{ width: size, height: size, background: b.color, borderColor: b.accent }}
    >
      <Emblem kind={b.emblem} size={size * 0.58} color={b.accent} />
    </span>
  );
}

/** Dalgalanan sancak bayrağı çizimi (menü ve maç sonu için). */
export function BannerFlag({ bannerId, className = '', width = 64 }: { bannerId: string; className?: string; width?: number }) {
  const b = getBanner(bannerId);
  const h = width * 1.45;
  return (
    <div className={`relative ${className}`} style={{ width, height: h }}>
      <svg viewBox="0 0 64 93" width={width} height={h}>
        <rect x="2" y="0" width="4" height="93" fill="#5b4326" />
        <path d="M6 4 H62 V70 L34 84 L6 70 Z" fill={b.color} stroke={b.accent} strokeWidth="2.5" />
        <path d="M12 10 H56 V66 L34 77 L12 66 Z" fill="none" stroke={b.accent} strokeOpacity="0.5" strokeWidth="1" />
      </svg>
      <div className="absolute inset-0 flex items-start justify-center" style={{ paddingTop: h * 0.2, paddingLeft: width * 0.08 }}>
        <Emblem kind={b.emblem} size={width * 0.5} color={b.accent} />
      </div>
    </div>
  );
}
