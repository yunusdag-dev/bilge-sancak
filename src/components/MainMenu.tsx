import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { Play, Swords, Languages, Map as MapIcon, Trophy, UserRound, Users } from 'lucide-react';
import { keptGame, useGame } from '../store/useGame';
import { BANNERS, getBanner } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { statePerks } from './Council';
import { BannerFlag } from './Banner';
import { AudioSettingsButton } from './AudioSettings';
import { AccountButton } from './Account';
import { PrivacyButton } from './Privacy';
import { ChestDialog } from './Ranks';
import { KindPicker } from './KindPicker';
import { Seg } from './Seg';
import { useFriends } from '../multiplayer/friends';
import { useRanks } from '../store/useRanks';
import type { Difficulty, Exam, GameLength, GameMode } from '../types';
import { DIFFICULTY_NAMES, t } from '../utils/i18n';
import { ROUNDS } from '../config/gameBalance';
import { CHAPTER_MAP } from '../data/journey';
import { vassalCount } from '../utils/engine';
import { sfx } from '../utils/sound';
import { useBack } from '../utils/native';

const spring = { type: 'spring', stiffness: 400, damping: 15 } as const;

export function MainMenu() {
  const s = useGame();
  const { lang, setLang, resumeGame, startGame, openLobby, openJourney, openRanks, openFriends } = s;
  const requests = useFriends((f) => f.view?.incoming.length ?? 0);
  const online = useFriends((f) => f.view?.friends.filter((x) => x.status !== 'off').length ?? 0);
  useEffect(() => { void useRanks.getState().checkRewards(); }, []); // haftalık ödül; yalnızca çevrimiçi oynamış oyuncuda istek atar
  const [setup, setSetup] = useState(false);
  useBack(setup, () => setSetup(false));
  const [mode, setMode] = useState<GameMode>('1v1');
  const [bannerId, setBannerId] = useState(BANNERS[0].id);
  const [level, setLevel] = useState<Difficulty>('medium');
  const [length, setLength] = useState<GameLength>('normal');
  const lastExam = useGame((g) => g.lastExam);
  const [examPick, setExamPick] = useState<Exam | null>(lastExam);
  const exam = examPick ?? undefined;
  const state = getBanner(bannerId);
  const keptDuel = keptGame(s, 'duel');
  const keptJourney = keptGame(s, 'journey');
  const last = [keptDuel, keptJourney].find((g) => g && g === s.game) ?? keptDuel ?? keptJourney; // son oynanan
  const canContinue = !!last;
  const lastName = last && (last.chapter ? CHAPTER_MAP[last.chapter]!.name[lang] : t(lang, 'duelMode'));

  // fare/dokunma ile hafif paralaks derinlik
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 });
  const sy = useSpring(my, { stiffness: 60, damping: 20 });
  const farX = useTransform(sx, (v) => v * -14);
  const farY = useTransform(sy, (v) => v * -14);
  const nearX = useTransform(sx, (v) => v * 26);
  const nearY = useTransform(sy, (v) => v * 26);

  const onMove = (e: React.PointerEvent) => {
    mx.set(e.clientX / window.innerWidth - 0.5);
    my.set(e.clientY / window.innerHeight - 0.5);
  };

  const flag = (b: (typeof BANNERS)[number], i: number) => (
    <motion.div key={b.id} initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', delay: i * 0.1, damping: 9 }}>
      <motion.div animate={{ rotate: [-2, 2, -2] }} transition={{ repeat: Infinity, duration: 3 + i * 0.4, ease: 'easeInOut' }} style={{ transformOrigin: 'top center' }}>
        <BannerFlag bannerId={b.id} width={28} />
      </motion.div>
    </motion.div>
  );

  return (
    <div className="sea relative h-full overflow-hidden" onPointerMove={onMove}>
      <motion.div className="pointer-events-none absolute -inset-10 opacity-40" style={{ x: farX, y: farY, backgroundImage: 'radial-gradient(circle, #8fd0e0 1.4px, transparent 1.8px)', backgroundSize: '50px 50px' }} />
      <motion.div className="pointer-events-none absolute -inset-10 opacity-30" style={{ x: nearX, y: nearY, backgroundImage: 'radial-gradient(circle, #fff 2px, transparent 2.4px)', backgroundSize: '140px 140px' }} />

      <div className={`absolute left-3 top-[max(env(safe-area-inset-top),0.75rem)] z-10 flex gap-2 wide:has-[.fixed]:z-40 wide:left-[max(env(safe-area-inset-left),0.75rem)] ${setup ? 'wide:hidden' : ''}`}>
        <PrivacyButton />
        <AccountButton />
      </div>
      <div className={`absolute right-3 top-[max(env(safe-area-inset-top),0.75rem)] z-10 flex gap-2 wide:right-[max(env(safe-area-inset-right),0.75rem)] ${setup ? 'wide:hidden' : ''}`}>
        <button onClick={() => { sfx.click(); setLang(lang === 'tr' ? 'en' : 'tr'); }} className="flex items-center gap-1 rounded-full bg-black/50 px-3 py-2 text-xs font-bold text-amber-100 active:scale-90" aria-label={t(lang, 'language')}>
          <Languages size={14} /> {lang.toUpperCase()}
        </button>
        <AudioSettingsButton />
      </div>

      <div className={`relative z-[1] flex h-full flex-col items-center justify-center-safe gap-5 overflow-y-auto wide-safe px-5 pb-10 ${setup ? 'pt-[calc(max(env(safe-area-inset-top),0.75rem)+3.5rem)] wide:pb-3 wide:pt-3' : 'pt-10 wide:flex-row wide:items-center wide:justify-center wide:gap-[clamp(1.25rem,4vw,2.5rem)] wide:pb-4 wide:pt-12'}`}>
        {/* arma ve sancaklar (hazırlık ekranında sancaklar zaten listelenir) */}
        {!setup && <div className="flex flex-col items-center gap-5 wide:shrink-0 wide:gap-2.5 wide:max-[720px]:[zoom:0.8]">
        <div className="flex items-center justify-center gap-1.5">
          {BANNERS.slice(0, 3).map((b, i) => flag(b, i))}
          <motion.img src="/logo.webp" alt="" width={330} height={450} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
            className="h-36 w-auto shrink-0 [@media(max-height:700px)]:h-28 drop-shadow-[0_6px_12px_rgba(0,0,0,.6)]" />
          {BANNERS.slice(3).map((b, i) => flag(b, i + 3))}
        </div>

        <div className="text-center">
          <motion.h1 initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
            className="font-display bg-gradient-to-b from-yellow-200 to-amber-500 bg-clip-text text-5xl font-extrabold tracking-wider text-transparent [@media(max-height:700px)]:text-4xl drop-shadow-[0_3px_0_rgba(0,0,0,.6)]">
            {t(lang, 'title')}
          </motion.h1>
          <p className="mt-1 text-sm text-amber-100/80">{t(lang, 'tagline')}</p>
        </div>
        </div>}

        {!setup ? (
          <div className="flex w-full max-w-xs flex-col gap-3 wide:grid wide:min-w-0 wide:max-w-sm wide:grid-cols-2 wide:gap-x-2.5">
            <motion.button whileTap={{ scale: 0.94 }} whileHover={{ scale: 1.03 }} disabled={!canContinue}
              onClick={() => { sfx.conquer(); resumeGame(); }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-yellow-300 bg-gradient-to-b from-amber-400 to-amber-600 py-4 wide:col-span-2 wide:py-2 text-lg font-extrabold text-black shadow-[0_6px_0_#7a4a05] disabled:border-stone-600 disabled:from-stone-600 disabled:to-stone-700 disabled:text-stone-400 disabled:shadow-[0_6px_0_#2b2b2b]">
              <Play size={20} fill="currentColor" /> {t(lang, 'continue')}
            </motion.button>
            <div className="-mt-1 text-center text-[11px] wide:col-span-2 wide:-my-0.5 text-amber-100/60">{last ? t(lang, 'continueSub', { a: lastName!, n: last.round, m: last.maxRounds }) : t(lang, 'noSave')}</div>
            <motion.button whileTap={{ scale: 0.94 }} whileHover={{ scale: 1.03 }} onClick={() => { sfx.click(); setSetup(true); }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-red-300/60 bg-gradient-to-b from-red-700 to-red-900 py-4 wide:py-3 text-lg font-extrabold shadow-[0_6px_0_#4d0d19]">
              <Swords size={20} /> {t(lang, 'duelMode')}
            </motion.button>
            <motion.button whileTap={{ scale: 0.94 }} whileHover={{ scale: 1.03 }} onClick={() => { sfx.click(); openJourney(); }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-emerald-300/60 bg-gradient-to-b from-emerald-700 to-emerald-900 py-4 text-lg wide:py-3 wide:text-base font-extrabold shadow-[0_6px_0_#06342a]">
              <MapIcon size={20} /> {t(lang, 'journey')}
            </motion.button>
            <motion.button whileTap={{ scale: 0.94 }} whileHover={{ scale: 1.03 }} onClick={() => { sfx.click(); openLobby(); }}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-sky-300/60 bg-gradient-to-b from-sky-800 to-sky-950 py-2.5 wide:col-span-2 wide:py-1.5 font-extrabold shadow-[0_6px_0_#082032]">
              <span className="flex items-center gap-2 text-lg"><Users size={20} /> {t(lang, 'multiplayer')}</span>
              <span className="text-[11px] font-semibold text-sky-100/80">{t(lang, 'mpSub')}</span>
            </motion.button>
            <div className="mt-1 grid grid-cols-2 gap-2 wide:col-span-2">
              <button onClick={() => { sfx.click(); openFriends(); }}
                className="relative flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-200/40 bg-black/40 py-3 font-bold text-amber-100 active:scale-95">
                <UserRound size={18} className="text-emerald-300" /> {t(lang, 'friends')}
                {online > 0 && <span className="flex items-center gap-1 text-xs"><span className="size-2 rounded-full bg-emerald-400" aria-hidden />{online}</span>}
                {requests > 0 && <span aria-label={t(lang, 'frIncoming')} className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-extrabold text-white">{requests}</span>}
              </button>
              <button onClick={() => { sfx.click(); openRanks(); }}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-200/40 bg-black/40 py-3 font-bold text-amber-100 active:scale-95">
                <Trophy size={18} className="text-yellow-300" /> {t(lang, 'ranks')}
              </button>
            </div>
          </div>
        ) : (
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="parchment w-full max-w-sm space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl wide:grid wide:max-w-3xl wide:grid-cols-2 wide:gap-x-4 wide:gap-y-2 wide:space-y-0 wide:p-3">
            <h2 className="font-display text-center text-xl font-extrabold wide:col-span-2 wide:text-lg">{t(lang, 'setupTitle')}</h2>
            {keptDuel && (
              <button onClick={() => { sfx.conquer(); resumeGame('duel'); }} className="wide:col-span-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-black active:scale-95">
                <Play size={15} fill="currentColor" /> {t(lang, 'resumeRound', { n: keptDuel.round, m: keptDuel.maxRounds })}
              </button>
            )}
            <div className="space-y-3 wide:space-y-2">
            <KindPicker value={examPick} onChange={setExamPick} />
            <Seg label={t(lang, 'mode')} value={mode} onChange={(v) => setMode(v as GameMode)}
              items={(['1v1', '1v2', '1v3', '1v4', '1v5'] as GameMode[]).map((m) => [m, t(lang, `mode${m}`)])} />
            <Seg label={t(lang, 'length')} value={length} onChange={(v) => setLength(v as GameLength)}
              items={(['short', 'normal', 'long'] as const).map((k) => [k, t(lang, 'lenRounds', { n: ROUNDS[k] })])} />
            <Seg label={t(lang, 'botLevel')} value={level} onChange={(v) => setLevel(v as Difficulty)}
              items={(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => [d, DIFFICULTY_NAMES[d][lang]])} />
            </div>
            <div>
              <div className="mb-1 text-xs font-bold uppercase tracking-wide opacity-70">{t(lang, 'banner')}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {BANNERS.map((b) => (
                  <button key={b.id} onClick={() => { sfx.click(); setBannerId(b.id); }} aria-pressed={bannerId === b.id}
                    className={`flex flex-col items-center rounded-xl border-2 p-1.5 transition active:scale-95 ${bannerId === b.id ? 'scale-105 border-amber-900 bg-amber-200 shadow-lg' : 'border-transparent opacity-70'}`}>
                    <BannerFlag bannerId={b.id} width={72} />
                    <span className="mt-1 text-center text-[11px] font-bold leading-tight">{b.name[lang]}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 min-h-[5.25rem] rounded-lg bg-amber-900/10 px-3 py-2 text-xs leading-snug">
                <div className="flex justify-between gap-2 text-sm font-extrabold"><span>{state.perk.name[lang]}</span><span className="tabular-nums opacity-70">{state.years}</span></div>
                {statePerks(lang, state, vassalCount(state.perk, Number(mode[2]) + 1), exam).map((line) => <div key={line} className="font-semibold">{line}</div>)}
                <div className="opacity-80">{t(lang, state.lands.length ? 'historicLands' : 'historicCapital', { r: REGION_MAP[state.home].name[lang], n: state.lands.length + 1 })}</div>
              </div>
            </div>
            <div className="flex gap-2 pt-1 wide-foot wide:col-span-2">
              <button onClick={() => { sfx.click(); setSetup(false); }} className="flex-1 rounded-xl bg-stone-600 py-3 font-bold text-white active:scale-95">{t(lang, 'back')}</button>
              <button onClick={() => { sfx.conquer(); startGame({ mode, bannerId, botLevel: level, length, exam }); }} className="flex-[2] rounded-xl bg-red-800 py-3 font-extrabold text-white shadow active:scale-95">
                {t(lang, 'start')}
              </button>
            </div>
          </motion.div>
        )}
        <div className="text-[11px] text-amber-100/50 wide:hidden">{t(lang, 'rules')}</div>
      </div>
      <ChestDialog />
    </div>
  );
}
