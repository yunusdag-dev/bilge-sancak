import { useState } from 'react';
import { CircleCheck, Coins, Flame, Home, ScrollText } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { incomeOf, inPlay, regionCount } from '../utils/engine';
import { Council } from './Council';
import { Bubble } from './Words';
import { askLeave } from './LeaveDialog';
import { BannerBadge } from './Banner';
import { AudioSettingsButton } from './AudioSettings';
import { getBanner } from '../data/banners';
import { REGIONS } from '../data/regions';
import { realmRank } from '../utils/rules';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

export function TopBar() {
  const { game, lang, goMenu, myId, planning, ready, online } = useBoard();
  const [council, setCouncil] = useState(false);
  if (!game) return null;
  const totalRegions = REGIONS.filter((r) => inPlay(game, r.id)).length;
  const me = game.players.find((p) => p.id === myId)!;

  return (
    <header className="relative z-20 wood brass-b px-2 pb-3 pt-[max(env(safe-area-inset-top),0.5rem)] wide:col-start-2 wide:row-start-1 wide:pr-[max(env(safe-area-inset-right),0.5rem)] wide:has-[.fixed]:z-40">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <button onClick={() => askLeave(online ? 'online' : 'match', goMenu)} aria-label={t(lang, 'quit')} className="medal flex h-9 w-9 items-center justify-center rounded-full active:scale-90">
          <Home size={16} />
        </button>

        <div className="flex items-center gap-2 wide:flex-wrap wide:justify-center wide:gap-x-1.5 wide:gap-y-0.5">
          <span className="font-display text-sm font-bold tracking-wider text-[#ffdf9a] [text-shadow:0_1px_2px_#000]">
            {t(lang, 'round')} {Math.min(game.round, game.maxRounds)}/{game.maxRounds}
          </span>
          <span className="groove rounded-full px-2 py-0.5 text-[10px] font-bold text-amber-200">
            {realmRank(regionCount(game, me.id), lang)}
          </span>
          {(me.streak ?? 0) >= 2 && (
            <span className="flex items-center gap-0.5 rounded-full bg-orange-600/90 px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
              <Flame size={11} /> {me.streak}x
            </span>
          )}
        </div>

        <div className="flex gap-1.5">
          <button onClick={() => { sfx.click(); setCouncil(true); }} className="flex items-center gap-1.5 gilt gilt-gold gilt-s px-3 py-1.5 font-extrabold">
            <ScrollText size={15} /> {t(lang, 'council')}
          </button>
          <AudioSettingsButton melody />
        </div>
      </div>

      {/* Oyuncu kartları */}
      <div className={game.players.length > 4 ? 'grid grid-cols-3 gap-1 wide:grid-cols-2' : game.players.length > 2 ? 'flex gap-1.5 wide:grid wide:grid-cols-2 wide:gap-1' : 'flex gap-1.5'}>
        {game.players.map((p, i) => {
          const b = getBanner(p.bannerId);
          const cols = game.players.length > 4 ? 3 : game.players.length;
          const active = planning && p.id === myId;
          const done = ready.has(p.id) || (p.isBot && p.alive && ready.size > 0); // botlar kimseyi bekletmez
          return (
            <div
              key={p.id}
              className={`relative flex min-w-0 flex-1 items-center gap-1.5 px-1.5 py-1 wide:py-0.5 ${active ? 'plate plate-on' : 'plate'} ${p.alive ? '' : 'grayscale line-through opacity-40'}`}
              style={{ '--d': b.dark, '--c': `color-mix(in srgb, ${b.color} 62%, ${b.dark})` } as React.CSSProperties}
            >
              {online && <Bubble playerId={p.id} lang={lang} right={(i % cols) + 0.5 > cols / 2} />}
              <BannerBadge bannerId={p.bannerId} size={22} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex justify-between gap-1 text-[11px] font-bold text-amber-50">
                  <span className={game.players.length === 4 && p.id !== myId ? 'hidden truncate sm:inline' : 'truncate'}>{p.id === myId ? t(lang, 'you') : b.short[lang]}</span>
                  <span className="flex shrink-0 items-center gap-0.5">{done && <CircleCheck size={12} aria-label={t(lang, 'ready')} className="text-emerald-300" />}⛨{regionCount(game, p.id)}</span>
                </div>
                <div className="text-[11px]">
                  <span className="flex items-center gap-0.5 text-yellow-300"><Coins size={11} />{p.gold}<span className="text-[10px] text-emerald-300">+{incomeOf(game, p.id)}</span></span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Canlı Harita Hakimiyet Çubuğu */}
      <div className="groove mt-2 flex h-2 w-full overflow-hidden rounded-full p-px">
        {game.players.map((p) => {
          const b = getBanner(p.bannerId);
          const pct = (regionCount(game, p.id) / totalRegions) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={p.id}
              style={{ width: `${pct}%`, background: b.color }}
              className="h-full transition-all duration-500"
            />
          );
        })}
      </div>
      {council && <Council onClose={() => setCouncil(false)} />}
    </header>
  );
}
