import { getBanner } from '../data/banners';

/** Sancak görselleri public/flags içindedir; rozetler ortadaki sembole yakınlaştırılmış karelerdir. */
export const flagSrc = (id: string) => `/flags/${id}.${id === 'russia' ? 'png' : 'svg'}`;
const badgeSrc = (id: string) => (id === 'russia' ? flagSrc(id) : `/flags/${id}-badge.svg`);

/** Küçük sancak rozeti (yuvarlak). */
export function BannerBadge({ bannerId, size = 28 }: { bannerId: string; size?: number }) {
  const b = getBanner(bannerId);
  return (
    <img src={badgeSrc(b.id)} alt="" width={size} height={size} draggable={false}
      className="shrink-0 rounded-full border object-cover shadow"
      style={{ width: size, height: size, borderColor: b.dark }} />
  );
}

/** Direğe çekilmiş sancak (menü, oda ve maç sonu için). Büyükse kumaşı ve kıvrımıyla, küçükse seçilsin diye düz çizilir. */
export function BannerFlag({ bannerId, className = '', width = 64 }: { bannerId: string; className?: string; width?: number }) {
  const b = getBanner(bannerId);
  if (width >= 50) return (
    <img src={`/flags/${b.id}-bez.webp`} alt="" draggable={false} className={`shrink-0 object-cover object-top drop-shadow-lg ${className}`} style={{ width, height: width }} />
  );
  const pole = Math.max(2, width * 0.05);
  const h = ((width - pole) * 2) / 3;
  return (
    <div className={`flex shrink-0 items-start drop-shadow ${className}`} style={{ width, height: h * 1.3 }}>
      <span className="h-full shrink-0 rounded-full bg-gradient-to-b from-[#e8c47c] to-[#6b431a]" style={{ width: pole }} />
      <img src={flagSrc(b.id)} alt="" draggable={false} style={{ width: width - pole, height: h, marginTop: h * 0.06 }} />
    </div>
  );
}
