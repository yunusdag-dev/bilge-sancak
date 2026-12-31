import { examOf } from '../data/questions/exam';
import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Coins, Crown, Home, Hourglass, List, Map as MapIcon, RotateCcw, Trophy, Skull } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { useNet } from '../multiplayer/net';
import { matchEnded, maybeInterstitial } from '../ads';
import { regionCount, scoreOf } from '../utils/engine';
import { getBanner } from '../data/banners';
import { BannerFlag } from './Banner';
import { Stars } from './JourneyScreen';
import { useGame, useGamePick } from '../store/useGame';
import { CHAPTER_MAP } from '../data/journey';
import { nextChapter, starsOf } from '../utils/journey';
import { grandConfetti } from '../utils/effects';
import { sfx } from '../utils/sound';
import { EndOffer } from './AdOffer';
import { useBack } from '../utils/native';
import { ExamReport } from './ExamReport';
import { t } from '../utils/i18n';

export function EndScreen() {
  const { game, lang, goMenu, myId, online } = useBoard();
  const { startChapter, openJourney } = useGamePick('startChapter', 'openJourney');
  const earned = useNet((s) => s.earned);
  const openRanks = useGame((s) => s.openRanks);
  const humanWon = !!game && game.winnerId === myId;
  const leaving = useRef(false);

  // Reklam sıklığı kuralı hangi düğmeyle çıkılırsa çıkılsın aynıdır
  const leave = (go: () => void) => {
    if (leaving.current) return; // reklam beklenirken ikinci dokunuş iki kez çıkmasın
    leaving.current = true;
    sfx.click();
    void maybeInterstitial().catch(() => {}).then(go).finally(() => { leaving.current = false; });
  };

  useEffect(() => {
    if (!game) return;
    if (humanWon) {
      sfx.fanfare();
      grandConfetti(['#ffd24a', '#ffffff', getBanner(game.players.find((p) => p.id === myId)!.bannerId).color]);
    } else sfx.defeat();
    matchEnded((game.adJokers ?? 0) > 0);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useBack(true, () => leave(goMenu)); // geri tuşu oyundan çıkarmaz, ana menüye döner
  if (!game) return null;
  const winner = game.players.find((p) => p.id === game.winnerId);
  const human = game.players.find((p) => p.id === myId)!;
  const chapter = CHAPTER_MAP[game.chapter ?? ''];
  const next = chapter && humanWon ? nextChapter(chapter.id) : undefined;
  const sub = chapter ? t(lang, !humanWon ? 'chapterLost' : next ? 'chapterWon' : 'journeyDone', { c: chapter.name[lang], n: next?.name[lang] ?? '' }) : humanWon ? t(lang, 'victorySub') : !human.alive ? t(lang, 'defeatSub') : t(lang, 'timeEndSub');
  const ranked = [...game.players].sort((a, b) => scoreOf(game, b) - scoreOf(game, a));

  return (
    <div className="hall-end flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto wide-safe px-5 py-8 text-center wide:flex-row wide:items-center wide:justify-center wide:gap-8 wide:overflow-hidden wide:py-3">
      <div className="flex flex-col items-center gap-4 wide:min-w-0 wide:flex-1 wide:gap-2">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>
        {humanWon ? <span className="medal flex h-28 w-28 items-center justify-center drop-shadow-[0_0_22px_rgba(255,190,80,.55)] wide:h-20 wide:w-20"><Trophy size={46} /></span> : <span className="medal flex h-28 w-28 items-center justify-center grayscale-[.6] wide:h-20 wide:w-20"><Skull size={46} /></span>}
      </motion.div>
      <motion.h1 initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}
        className={`font-display text-5xl font-extrabold tracking-widest wide:text-4xl ${humanWon ? 'gilt-title' : 'text-stone-300'}`}>
        {humanWon ? t(lang, 'victory') : t(lang, 'defeat')}
      </motion.h1>
      {winner && (
        <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', delay: 0.4, damping: 10 }} className="flex flex-col items-center gap-1">
          <BannerFlag bannerId={winner.bannerId} width={130} />
          <div className="font-display text-lg text-amber-100">{getBanner(winner.bannerId).name[lang]}</div>
        </motion.div>
      )}
      {chapter && humanWon && <Stars n={starsOf(game)} size={34} label={t(lang, 'starsOf', { n: starsOf(game) })} />}
      <p className="max-w-xs text-sm text-amber-100/80">{sub}</p>
      </div>

      <div className="flex w-full flex-col items-center gap-4 wide:max-h-full wide:flex-1 wide:gap-2.5 wide:overflow-y-auto">
      {examOf(game.exam) && <ExamReport exam={examOf(game.exam)!} report={game.report ?? {}} />}

      {earned && (
        <div role="status" className="w-full max-w-sm plate [--c:#3a2214] [--d:#1d1009] px-3 py-2.5 text-amber-100">
          {earned === 'wait' ? <span className="flex items-center justify-center gap-2 text-sm font-bold"><Hourglass size={15} className="animate-spin" /> {t(lang, 'earnedWait')}</span>
            : earned.points > 0 ? (
              <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 10 }}>
                <div className="text-2xl font-extrabold text-yellow-300">{t(lang, 'earned', { n: earned.points })}</div>
                {earned.rank && <div className="text-xs font-semibold">{t(lang, 'earnedRank', { n: earned.rank, p: earned.week })}</div>}
              </motion.div>
            ) : <span className="text-xs font-semibold">{t(lang, 'earnedNone')}</span>}
        </div>
      )}

      <div className="w-full max-w-sm space-y-1.5">
        {ranked.map((p, i) => {
          const b = getBanner(p.bannerId);
          return (
            <motion.div key={p.id} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.12 }}
              className="flex items-center justify-between plate px-3 py-2 text-sm" style={{ '--d': b.dark, '--c': `color-mix(in srgb, ${b.color} 55%, ${b.dark})` } as React.CSSProperties}>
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

      {!online && <EndOffer game={game} lang={lang} retry={() => leave(() => { startChapter(game.chapter!, true); })} />}

      <div className="flex w-full max-w-sm gap-2">
        {chapter ? (
          <>
            <button onClick={() => leave(openJourney)} className="flex flex-1 items-center justify-center gap-2 gilt gilt-iron py-2.5 font-bold">
              <List size={18} /> {t(lang, 'chapters')}
            </button>
            <button onClick={() => leave(() => { startChapter(next?.id ?? chapter.id); })} className="flex flex-[1.4] items-center justify-center gap-2 gilt gilt-gold py-2.5 font-bold">
              {next ? <><ArrowRight size={18} /> {t(lang, 'nextChapter')}</> : <><RotateCcw size={18} /> {t(lang, 'replay')}</>}
            </button>
          </>
        ) : (
          <>
          {earned && (
            <button onClick={() => leave(() => { goMenu(); openRanks(); })} className="flex flex-1 items-center justify-center gap-2 gilt gilt-blue py-2.5 font-bold">
              <Trophy size={18} /> {t(lang, 'ranks')}
            </button>
          )}
          <button onClick={() => leave(goMenu)} className="flex flex-1 items-center justify-center gap-2 gilt gilt-gold py-2.5 font-bold">
            <Home size={18} /> {t(lang, 'mainMenu')}
          </button>
          </>
        )}
      </div>
      {chapter && (
        <button onClick={() => leave(goMenu)} className="flex w-full max-w-sm items-center justify-center gap-2 gilt gilt-iron py-2.5 font-bold">
          <Home size={18} /> {t(lang, 'mainMenu')}
        </button>
      )}
      </div>
    </div>
  );
}
