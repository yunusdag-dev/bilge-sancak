import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Hammer, SkipForward, Swords } from 'lucide-react';
import { getBanner } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { REVEAL } from '../config/gameBalance';
import { t } from '../utils/i18n';
import { sfx } from '../utils/sound';
import type { GameState, Lang, Revealed } from '../types';
import { BannerBadge } from './Banner';

const ICON = { attack: Swords, build: Hammer, pass: SkipForward } as const;

/** Bütün emirler aynı anda açılır: kim nereye gitti? Haritadaki oklar da bu kartla birlikte görünür. */
export function RevealCard({ game, orders, lang, myId, thinkMs, onOpen, onDone }: {
  game: GameState; orders: Revealed[]; lang: Lang; myId: string; thinkMs: number; onOpen: () => void; onDone: () => void;
}) {
  const [open, setOpen] = useState(thinkMs <= 0);
  useEffect(() => {
    if (open) { sfx.attackCharge(); onOpen(); }
    const id = setTimeout(open ? onDone : () => setOpen(true), open ? Math.min(REVEAL.maxMs, REVEAL.baseMs + REVEAL.perPlayerMs * orders.length) : thinkMs);
    return () => clearTimeout(id);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Birden çok ordunun gittiği yerler. */
  const shared = useMemo(() => {
    const to = orders.flatMap((o) => (o.order.type === 'attack' ? [o.order.regionId] : []));
    return new Set(to.filter((id, i) => to.indexOf(id) !== i));
  }, [orders]);
  const list = [...orders].sort((a, b) => Number(b.id === myId) - Number(a.id === myId));

  if (!open) {
    return (
      <div role="status" className="parchment absolute inset-x-6 bottom-3 z-10 mx-auto flex max-w-xs items-center justify-center gap-2 rounded-xl border-2 border-amber-900 px-3 py-2.5 text-sm font-extrabold shadow-2xl">
        {t(lang, 'revealThinking')}
        <span className="flex gap-1" aria-hidden>{[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-900" style={{ animationDelay: `${d * 250}ms` }} />)}</span>
      </div>
    );
  }
  return (
    <motion.button type="button" onClick={onDone} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      className="parchment absolute inset-x-2 bottom-2 z-10 mx-auto block max-w-md rounded-2xl border-2 border-amber-900 p-3 text-left shadow-2xl wide:fixed wide:inset-x-auto wide:bottom-[max(env(safe-area-inset-bottom),0.5rem)] wide:right-[max(env(safe-area-inset-right),0.5rem)] wide:z-30 wide:max-h-[calc(100dvh_-_3.5rem)] wide:w-[calc(var(--side)_-_1rem)] wide:overflow-y-auto">
      <span className="font-display mb-1.5 block text-center text-base font-extrabold">{t(lang, 'revealTitle')}</span>
      <span className="grid gap-1 wide:grid-cols-1">
        {list.map(({ id, order }, i) => {
          const Icon = ICON[order.type];
          const clash = order.type === 'attack' && shared.has(order.regionId);
          const name = order.type === 'pass' ? '' : REGION_MAP[order.regionId].name[lang];
          const bannerId = game.players.find((p) => p.id === id)!.bannerId;
          return (
            <motion.span key={id} initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.08 * i }}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold wide:gap-1.5 wide:px-1.5 wide:text-[11px] ${clash ? 'bg-red-800 text-white' : 'bg-black/8'}`}>
              <BannerBadge bannerId={bannerId} size={20} />
              <span className="w-[5.5rem] shrink-0 truncate wide:w-14">{id === myId ? t(lang, 'you') : getBanner(bannerId).short[lang]}</span>
              <Icon size={13} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{clash ? name : t(lang, `order_${order.type}`, { r: name })}</span>
              {clash && <span className="shrink-0">{t(lang, 'raceTitle')}</span>}
            </motion.span>
          );
        })}
      </span>
    </motion.button>
  );
}
