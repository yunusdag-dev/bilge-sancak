import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Swords, Languages, Map as MapIcon, Trophy, UserRound, Users } from 'lucide-react';
import { keptGame, useGame, useGamePick } from '../store/useGame';
import { landsFor, BANNERS, getBanner } from '../data/banners';
import { REGION_MAP } from '../data/regions';
import { statePerks } from './Council';
import { BannerFlag } from './Banner';
import { MenuScene } from './MenuScene';
import type { Hall } from '../map3d/hall';
import { AudioSettingsButton } from './AudioSettings';
import { AccountButton } from './Account';
import { PrivacyButton } from './Privacy';
import { ChestDialog } from './Ranks';
import { KindPicker } from './KindPicker';
import { Seg } from './Seg';
import { useFriends } from '../multiplayer/friends';
import { useRanks } from '../store/useRanks';
import type { Difficulty, GameLength, GameMode, Kind } from '../types';
import { DIFFICULTY_NAMES, t } from '../utils/i18n';
import { ROUNDS } from '../config/gameBalance';
import { CHAPTER_MAP } from '../data/journey';
import { vassalCount } from '../utils/engine';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';

const spring = { type: 'spring', stiffness: 400, damping: 15 } as const;

/** `hold`: açılış filmi üstte oynarken arkadaki canlı sahne beklesin. */
export function MainMenu({ hold = false }: { hold?: boolean }) {
  const s = useGamePick('lang', 'setLang', 'resumeGame', 'startGame', 'openLobby', 'openJourney', 'openRanks', 'openFriends', 'game', 'duel', 'parked');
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
  const [examPick, setExamPick] = useState<Kind | null>(lastExam);
  const exam = examPick ?? undefined;
  const state = getBanner(bannerId);
  const keptDuel = keptGame(s, 'duel');
  const keptJourney = keptGame(s, 'journey');
  const last = [keptDuel, keptJourney].find((g) => g && g === s.game) ?? keptDuel ?? keptJourney; // son oynanan
  const canContinue = !!last;
  const lastName = last && (last.chapter ? CHAPTER_MAP[last.chapter]!.name[lang] : t(lang, 'duelMode'));

  // Dokunulan komutan aydınlanır; o devlet hazırlık ekranında seçili gelir
  const table = useRef<Hall | null>(null);
  const onTouch = (e: React.PointerEvent) => {
    if (setup || (e.target as HTMLElement).closest('button,[role=dialog],a,input')) return;
    const id = table.current?.pick(e.clientX, e.clientY);
    if (!id) return;
    table.current!.cheer(id);
    sfx.salute();
    haptic('pick');
    setBannerId(id);
  };

  return (
    <div className="relative h-full overflow-hidden bg-[#0b0706]" onPointerUp={onTouch}>
      <MenuScene hold={hold} paused={setup} api={table} />

      <div className={`menu-pills absolute left-3 top-[max(env(safe-area-inset-top),0.75rem)] z-10 flex gap-2 wide:has-[.fixed]:z-40 wide:left-[max(env(safe-area-inset-left),0.75rem)] ${setup ? 'wide:hidden' : ''}`}>
        <PrivacyButton />
        <AccountButton />
      </div>
      <div className={`menu-pills absolute right-3 top-[max(env(safe-area-inset-top),0.75rem)] z-10 flex gap-2 wide:right-[max(env(safe-area-inset-right),0.75rem)] ${setup ? 'wide:hidden' : ''}`}>
        <button onClick={() => { sfx.click(); setLang(lang === 'tr' ? 'en' : 'tr'); }} className="flex items-center gap-1 rounded-full bg-black/50 px-3 py-2 text-xs font-bold text-amber-100 active:scale-90" aria-label={t(lang, 'language')}>
          <Languages size={14} /> {lang.toUpperCase()}
        </button>
        <AudioSettingsButton />
      </div>

      <div className={`relative z-[1] flex h-full flex-col items-center justify-center-safe gap-5 overflow-y-auto wide-safe px-5 pb-10 ${setup ? 'pt-[calc(max(env(safe-area-inset-top),0.75rem)+3.5rem)] wide:pb-3 wide:pt-3' : 'pt-[calc(max(env(safe-area-inset-top),0.75rem)+2.5rem)] wide:flex-row wide:items-center wide:justify-center wide:gap-[clamp(1.25rem,4vw,2.5rem)] wide:pb-4 wide:pt-12'}`}>
        {/* arma ve ad (hazırlık ekranında yer karta kalsın) */}
        {!setup && (
          <div className="pointer-events-none flex flex-col items-center text-center wide:min-w-0 wide:flex-1 wide:flex-row wide:justify-center wide:gap-3 wide:self-start wide:text-left">
            <motion.img src="/logo.webp" alt="" width={464} height={560} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
              className="crest w-auto shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,.7)] wide:h-14" />
            <div>
            <motion.h1 initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}
              className="gilt-title font-display mt-1 text-[2.15rem] font-extrabold leading-tight tracking-wide wide:mt-0 wide:text-[1.7rem]">
              {t(lang, 'title')}
            </motion.h1>
            <p className="text-[13px] font-semibold text-amber-50 [text-shadow:0_1px_5px_#000,0_0_12px_#000]">{t(lang, 'tagline')}</p>
            </div>
          </div>
        )}

        {!setup ? (
          <div className="mt-auto flex w-full max-w-[21rem] flex-col gap-3 wide:mt-0 wide:grid wide:w-[43vw] wide:max-w-sm wide:shrink-0 wide:grid-cols-2 wide:gap-x-2.5">
            <button disabled={!canContinue} onClick={() => { sfx.conquer(); resumeGame(); }}
              className="forge forge-main flex min-h-14 items-center justify-center gap-3 text-lg font-extrabold wide:col-span-2 wide:min-h-12">
              <span className="stamp [--s:#a8650f]"><Play size={17} fill="currentColor" /></span>
              <span className="flex flex-col leading-tight">{t(lang, 'continue')}<small className="text-[11px] font-semibold opacity-85">{last ? t(lang, 'continueSub', { a: lastName!, n: last.round, m: last.maxRounds }) : t(lang, 'noSave')}</small></span>
            </button>
            <div className="grid grid-cols-2 gap-3 wide:col-span-2 wide:gap-2.5">
              <button onClick={() => { sfx.click(); setSetup(true); }} className="forge flex min-h-14 items-center justify-center gap-2 text-base font-extrabold wide:min-h-12">
                <span className="stamp [--s:#8c1f28]"><Swords size={17} /></span> {t(lang, 'duelMode')}
              </button>
              <button onClick={() => { sfx.click(); openJourney(); }} className="forge flex min-h-14 items-center justify-center gap-2 px-1.5 text-left text-[15px] font-extrabold leading-tight wide:min-h-12">
                <span className="stamp [--s:#1f6a43]"><MapIcon size={17} /></span> {t(lang, 'journey')}
              </button>
            </div>
            <button onClick={() => { sfx.click(); openLobby(); }} className="forge flex min-h-14 items-center justify-center gap-3 text-lg font-extrabold wide:col-span-2 wide:min-h-12">
              <span className="stamp [--s:#24528a]"><Users size={18} /></span>
              <span className="flex flex-col leading-tight">{t(lang, 'multiplayer')}<small className="text-[11px] font-semibold opacity-85">{t(lang, 'mpSub')}</small></span>
            </button>
            <div className="grid grid-cols-2 gap-3 wide:col-span-2 wide:gap-2.5">
              <button onClick={() => { sfx.click(); openFriends(); }} className="forge flex min-h-12 items-center justify-center gap-2 text-sm font-bold wide:min-h-11">
                <UserRound size={18} className="text-emerald-400" /> {t(lang, 'friends')}
                {online > 0 && <span className="flex items-center gap-1 text-xs"><span className="size-2 rounded-full bg-emerald-400" aria-hidden />{online}</span>}
                {requests > 0 && <span aria-label={t(lang, 'frIncoming')} className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-extrabold text-white">{requests}</span>}
              </button>
              <button onClick={() => { sfx.click(); openRanks(); }} className="forge flex min-h-12 items-center justify-center gap-2 text-sm font-bold wide:min-h-11">
                <Trophy size={18} className="text-amber-400" /> {t(lang, 'ranks')}
              </button>
            </div>
          </div>
        ) : (
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sheet framed w-full max-w-sm space-y-3 p-3 shadow-2xl wide:grid wide:max-w-3xl wide:grid-cols-2 wide:gap-x-4 wide:gap-y-2 wide:space-y-0 wide:p-3">
            <h2 className="font-display text-center text-xl font-extrabold wide:col-span-2 wide:text-lg">{t(lang, 'setupTitle')}</h2>
            {keptDuel && (
              <button onClick={() => { sfx.conquer(); resumeGame('duel'); }} className="gilt gilt-s gilt-gold wide:col-span-2 flex w-full items-center justify-center gap-2 py-2.5 text-sm font-extrabold">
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
                    className={`flex flex-col items-center rounded-xl border-2 p-1.5 transition active:scale-95 ${bannerId === b.id ? 'chosen scale-105' : 'border-transparent opacity-70'}`}>
                    <BannerFlag bannerId={b.id} width={72} />
                    <span className="mt-1 text-center text-[11px] font-bold leading-tight">{b.name[lang]}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 min-h-[5.25rem] rounded-lg bg-amber-900/10 px-3 py-2 text-xs leading-snug">
                <div className="flex justify-between gap-2 text-sm font-extrabold"><span>{state.perk.name[lang]}</span><span className="tabular-nums opacity-70">{state.years}</span></div>
                {statePerks(lang, state, vassalCount(state.perk, Number(mode[2]) + 1), exam).map((line) => <div key={line} className="font-semibold">{line}</div>)}
                <div className="opacity-80">{t(lang, landsFor(state, Number(mode[2]) + 1).length ? 'historicLands' : 'historicCapital', { r: REGION_MAP[state.home].name[lang], n: landsFor(state, Number(mode[2]) + 1).length + 1 })}</div>
              </div>
            </div>
            <div className="flex gap-2 pt-1 wide-foot wide:col-span-2">
              <button onClick={() => { sfx.click(); setSetup(false); }} className="gilt flex-1 py-3 font-bold">{t(lang, 'back')}</button>
              <button onClick={() => { sfx.conquer(); startGame({ mode, bannerId, botLevel: level, length, exam }); }} className="gilt gilt-red flex-[2] py-3 font-extrabold">
                {t(lang, 'start')}
              </button>
            </div>
          </motion.div>
        )}
      </div>
      <ChestDialog />
    </div>
  );
}
