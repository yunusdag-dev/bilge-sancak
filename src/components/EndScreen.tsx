import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Coins, Crown, Map as MapIcon, RotateCcw, Trophy, Skull } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { matchEnded, maybeInterstitial } from '../ads';
import { regionCount, scoreOf } from '../utils/engine';
import { getBanner } from '../data/banners';
import { BannerFlag } from './Banner';
import { grandConfetti } from '../utils/effects';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

export function EndScreen() {
  const { game, lang, goMenu, myId } = useBoard();
  const humanWon = !!game && game.winnerId === myId;

  useEffect(() => {
    if (!game) return;
    if (humanWon) {
      sfx.fanfare();
      grandConfetti(['#ffd24a', '#ffffff', getBanner(game.players.find((p) => p.id === myId)!.bannerId).color]);
    } else sfx.defeat();
    matchEnded((game.adJokers ?? 0) > 0);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!game) return null;
  const winner = game.players.find((p) => p.id === game.winnerId);
  const human = game.players.find((p) => p.id === myId)!;
  const sub = humanWon ? t(lang, 'victorySub') : !human.alive ? t(lang, 'defeatSub') : t(lang, 'timeEndSub');
  const ranked = [...game.players].sort((a, b) => scoreOf(game, b) - scoreOf(game, a));

  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto px-5 py-8 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>
        {humanWon ? <Trophy size={64} className="text-yellow-300 drop-shadow-[0_0_20px_rgba(255,210,74,.8)]" /> : <Skull size={64} className="text-stone-300" />}
      </motion.div>
      <motion.h1 initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}
        className={`font-display text-5xl font-extrabold tracking-widest ${humanWon ? 'text-yellow-300' : 'text-stone-300'}`}>
        {humanWon ? t(lang, 'victory') : t(lang, 'defeat')}
      </motion.h1>
      {winner && (
        <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', delay: 0.4, damping: 10 }} className="flex flex-col items-center gap-1">
          <BannerFlag bannerId={winner.bannerId} width={130} />
          <div className="font-display text-lg text-amber-100">{getBanner(winner.bannerId).name[lang]}</div>
        </motion.div>
      )}
      <p className="max-w-xs text-sm text-amber-100/80">{sub}</p>

      <div className="w-full max-w-sm space-y-1.5">
        {ranked.map((p, i) => {
          const b = getBanner(p.bannerId);
          return (
            <motion.div key={p.id} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.12 }}
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm" style={{ borderColor: b.accent, background: b.dark }}>
              <span className="flex items-center gap-1.5 font-bold">{i === 0 && <Crown size={14} className="text-yellow-300" />}{p.id === myId ? `${t(lang, 'you')} · ${b.name[lang]}` : b.name[lang]}</span>
              <span className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1"><MapIcon size={12} />{regionCount(game, p.id)}</span>
                <span className="flex items-center gap-1 text-yellow-200"><Coins size={12} />{p.gold}</span>
                <span className="font-extrabold">{scoreOf(game, p)} {t(lang, 'score')}</span>
              </span>
            </motion.div>
          );
        })}
      </div>

      <div className="flex w-full max-w-sm gap-2">
        <button onClick={() => { sfx.click(); void maybeInterstitial().finally(goMenu); }} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 font-bold text-black shadow active:scale-95">
          <RotateCcw size={18} /> {t(lang, 'mainMenu')}
        </button>
      </div>
    </div>
  );
}
