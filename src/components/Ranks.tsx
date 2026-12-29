import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Clock, Eye, EyeOff, Flag, Gift, Hourglass, Medal, RefreshCw, Swords, Trophy } from 'lucide-react';
import { useGame, useGamePick } from '../store/useGame';
import { useRanks } from '../store/useRanks';
import type { BoardRow, BoardScope, Medals } from '../services/types';
import type { Lang } from '../types';
import { CHEST_PER_MATCH, RANKED, rankedPoints, WEEKLY_CHEST } from '../config/gameBalance';
import { getBanner } from '../data/banners';
import { grandConfetti } from '../utils/effects';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';
import { t } from '../utils/i18n';
import { useNeedsSignIn } from '../utils/auth';
import { SignInScreen } from './Account';
import { BannerBadge, BannerFlag } from './Banner';
import { JOKER_ICONS } from './jokerIcons';

const METAL = ['#f2c230', '#c3ccd4', '#cf8445'] as const; // altın, gümüş, bronz
type Rank = 1 | 2 | 3;
const rankTitle = (lang: Lang, r: number) => t(lang, `rank${r as Rank}`);

function timeLeft(lang: Lang, s: number) {
  const h = Math.floor(s / 3600);
  return h >= 24 ? t(lang, 'ranksDays', { d: Math.floor(h / 24), h: h % 24 }) : t(lang, 'ranksHours', { h, m: Math.floor((s % 3600) / 60) });
}

/** Kazanılmış haftalık madalyalar. */
function Medals({ medals }: { medals: Medals }) {
  return (
    <>
      {medals.map((n, i) => n > 0 && (
        <span key={i} className="flex items-center text-[11px] font-extrabold tabular-nums"><Medal size={13} fill={METAL[i]} color="#3a2414" strokeWidth={1.6} />{n > 1 && n}</span>
      ))}
    </>
  );
}

function Podium({ rows, lang }: { rows: Pick<BoardRow, 'rank' | 'name' | 'banner' | 'points' | 'me'>[]; lang: Lang }) {
  return (
    <ol className="flex items-end justify-center gap-2 pt-1">
      {[2, 1, 3].map((r) => {
        const row = rows.find((x) => x.rank === r);
        return (
          <li key={r} className="flex min-w-0 flex-1 flex-col items-center" aria-label={row && `${r}. ${row.name ?? t(lang, 'ranksHidden')}, ${t(lang, 'pts', { n: row.points })}`}>
            {row && (
              <motion.div initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', damping: 12, delay: 0.15 * (4 - r) }} className="flex w-full flex-col items-center">
                <BannerFlag bannerId={row.banner} width={r === 1 ? 70 : 52} />
                <span className={`w-full truncate text-center text-xs font-extrabold ${row.me ? 'text-red-800' : ''}`}>{row.name ?? t(lang, 'ranksHidden')}</span>
                <span className="text-[11px] font-bold tabular-nums">{t(lang, 'pts', { n: row.points })}</span>
              </motion.div>
            )}
            <motion.div initial={{ height: 0 }} animate={{ height: [0, 64, 46, 34][r] }} transition={{ duration: 0.45, delay: 0.1 * (3 - r) }}
              className="mt-1 flex w-full items-start justify-center overflow-hidden rounded-t-lg border-2 border-b-0 border-amber-950/60 pt-1 text-lg font-extrabold text-amber-950"
              style={{ background: `linear-gradient(180deg, ${METAL[r - 1]}, ${METAL[r - 1]}88)`, opacity: row ? 1 : 0.35 }}>{r}</motion.div>
          </li>
        );
      })}
    </ol>
  );
}

/** Haftalık ve genel puan tablosu. */
export function RanksScreen() {
  const lang = useGame((s) => s.lang);
  return useNeedsSignIn() ? <SignInScreen title={t(lang, 'ranks')} /> : <RanksPage />;
}

function RanksPage() {
  const { lang, goMenu, openLobby } = useGamePick('lang', 'goMenu', 'openLobby');
  const { boards, busy, error, load, setListed, report, checkRewards } = useRanks();
  const [scope, setScope] = useState<BoardScope>('week');
  const [picked, setPicked] = useState<string | null>(null);
  const [reported, setReported] = useState(false);
  const back = () => { sfx.click(); goMenu(); };
  useBack(true, back);
  useEffect(() => { void load(scope); }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void checkRewards(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const saved = boards[scope];
  const view = saved?.view;
  const row = (r: BoardRow) => (
    <li key={r.tag} className={`rounded-lg ${r.me ? 'bg-amber-900 text-amber-50' : 'bg-black/8'}`}>
      <button disabled={r.me || !r.name} onClick={() => { sfx.click(); setReported(false); setPicked(picked === r.tag ? null : r.tag); }} className="flex min-h-11 w-full items-center gap-2 px-2 text-left text-sm">
        <span className="w-7 shrink-0 text-center font-extrabold tabular-nums">{r.rank}</span>
        <BannerBadge bannerId={r.banner} size={26} />
        <span className={`min-w-0 truncate font-bold ${r.name ? '' : 'italic opacity-70'}`}>{r.name ?? t(lang, 'ranksHidden')}</span>
        <Medals medals={r.medals} />
        <span className="ml-auto shrink-0 text-right leading-tight">
          <span className="block font-extrabold tabular-nums">{r.points}</span>
          <span className="block text-[11px] opacity-75">{t(lang, 'ranksWins', { n: r.wins })}</span>
        </span>
      </button>
      {picked === r.tag && (
        <div className="px-2 pb-2">
          <button disabled={reported} onClick={() => { sfx.click(); void report(r.tag).then(setReported); }}
            className="flex items-center gap-1.5 rounded-lg border border-red-900/50 px-3 py-2 text-xs font-bold text-red-900 active:scale-95">
            <Flag size={13} /> {t(lang, reported ? 'ranksReported' : 'ranksReport')}
          </button>
        </div>
      )}
    </li>
  );

  return (
    <div className="sea flex h-full flex-col items-center wide-safe px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)]">
      <div className="parchment flex min-h-0 w-full max-w-md wide:max-w-3xl flex-1 flex-col rounded-2xl border-4 border-amber-900 shadow-2xl">
        <div className="wide:flex wide:items-center wide:pr-3">
        <div className="flex items-center gap-2 p-3 pb-2 wide:flex-1">
          <button onClick={back} aria-label={t(lang, 'back')} className="rounded-full bg-amber-900/15 p-2.5 active:scale-90"><ArrowLeft size={16} /></button>
          <h1 className="font-display min-w-0 flex-1 text-xl font-extrabold">{t(lang, 'ranks')}</h1>
          <button onClick={() => { sfx.click(); void load(scope, true); }} disabled={busy} aria-label={t(lang, 'ranksRetry')} className="rounded-full bg-amber-900/15 p-2.5 active:scale-90 disabled:opacity-50">
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          </button>
        </div>
        <div role="tablist" className="mx-3 wide:mx-0 wide:w-80 flex gap-1.5 rounded-xl bg-black/15 p-1">
          {(['week', 'all'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={scope === k} onClick={() => { sfx.click(); setScope(k); setPicked(null); }}
              className={`flex-1 rounded-lg py-2 text-sm font-bold active:scale-95 ${scope === k ? 'bg-amber-900 text-amber-50 shadow' : ''}`}>{t(lang, k === 'week' ? 'ranksWeek' : 'ranksAll')}</button>
          ))}
        </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {error && (
            <div role="alert" className="rounded-lg bg-red-900/10 p-3 text-center text-sm font-bold text-red-900">
              {t(lang, error === 'rateLimited' ? 'ranksBusy' : 'ranksError')}
              {!view && <button onClick={() => void load(scope, true)} className="mx-auto mt-2 block rounded-lg bg-red-800 px-4 py-2 text-white active:scale-95">{t(lang, 'ranksRetry')}</button>}
            </div>
          )}
          {!view && !error && <div className="flex justify-center py-16"><Hourglass size={28} className="animate-spin text-amber-900" /></div>}
          {view && (
            <motion.div key={scope} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
              {scope === 'week' && <p className="flex items-center justify-center gap-1.5 text-xs font-bold"><Clock size={13} /> {t(lang, 'ranksEnds', { d: timeLeft(lang, Math.max(0, view.endsIn - (Date.now() - saved.at) / 1000)) })}</p>}
              {view.rows.length ? (
                <>
                  <Podium rows={view.rows} lang={lang} />
                  <ol className="space-y-1.5">{view.rows.map(row)}</ol>
                </>
              ) : <p className="rounded-lg bg-black/8 px-3 py-8 text-center text-sm font-bold">{t(lang, scope === 'week' ? 'ranksEmptyWeek' : 'ranksEmptyAll')}</p>}

              {view.listed === null && view.me && (
                <section className="rounded-xl border-2 border-amber-900 bg-amber-50/70 p-3">
                  <p className="text-sm font-extrabold">{t(lang, 'ranksAsk')}</p>
                  <p className="mt-0.5 text-xs">{t(lang, 'ranksAskInfo')}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {[true, false].map((on) => (
                      <button key={String(on)} onClick={() => { sfx.click(); void setListed(on).then(() => load(scope, true)); }}
                        className="rounded-xl border-2 border-amber-900 bg-amber-50 py-2.5 text-sm font-bold active:scale-95">{t(lang, on ? 'ranksShow' : 'ranksHide')}</button>
                    ))}
                  </div>
                </section>
              )}

              {scope === 'week' && view.lastWeek.length > 0 && (
                <section>
                  <h2 className="mb-1 text-xs font-bold uppercase opacity-70">{t(lang, 'ranksLast')}</h2>
                  <ul className="space-y-1">
                    {view.lastWeek.map((w) => (
                      <li key={w.rank} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm" style={{ background: `${METAL[w.rank - 1]}55` }}>
                        <Trophy size={16} fill={METAL[w.rank - 1]} color="#3a2414" className="shrink-0" />
                        <BannerBadge bannerId={w.banner} size={22} />
                        <span className="min-w-0 flex-1 leading-tight"><b className="block truncate">{w.name ?? t(lang, 'ranksHidden')}</b><span className="text-[11px]">{rankTitle(lang, w.rank)}</span></span>
                        <b className="tabular-nums">{w.points}</b>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {scope === 'week' && (
                <section className="rounded-xl bg-black/8 p-3">
                  <h2 className="flex items-center gap-1.5 text-sm font-extrabold"><Gift size={15} /> {t(lang, 'ranksPrize')}</h2>
                  <ul className="my-1.5 space-y-1 text-xs font-semibold">
                    {([1, 2, 3] as const).map((r) => (
                      <li key={r} className="flex items-center gap-1.5"><Medal size={15} fill={METAL[r - 1]} color="#3a2414" strokeWidth={1.6} /><b>{rankTitle(lang, r)}</b><span className="ml-auto">{t(lang, 'ranksPrizeRow', { n: WEEKLY_CHEST[r - 1] })}</span></li>
                    ))}
                  </ul>
                  <p className="text-xs">{t(lang, 'ranksPrizeInfo')}</p>
                </section>
              )}
              <section className="rounded-xl bg-black/8 p-3">
                <h2 className="text-sm font-extrabold">{t(lang, 'ranksHow')}</h2>
                <p className="mt-1 text-xs">{t(lang, 'ranksHowInfo', { a: rankedPoints('short', 2, true), b: rankedPoints('short', 2, false), c: RANKED.sameRivalPerDay, s: RANKED.minMinutes.short, n: RANKED.minMinutes.normal, l: RANKED.minMinutes.long })}</p>
              </section>
              {view.listed !== null && (
                <button onClick={() => { sfx.click(); void setListed(!view.listed).then(() => load(scope, true)); }} aria-pressed={view.listed}
                  className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold underline active:scale-95">
                  {view.listed ? <Eye size={14} /> : <EyeOff size={14} />} {t(lang, view.listed ? 'ranksShown' : 'ranksNotShown')} · {t(lang, view.listed ? 'ranksHide' : 'ranksShow')}
                </button>
              )}
              {view.nameHidden && <p className="text-center text-xs font-bold text-red-800">{t(lang, 'ranksNameHidden')}</p>}
            </motion.div>
          )}
        </div>

        {view && (
          <div className="flex items-center gap-3 rounded-b-xl border-t-2 border-amber-900/40 bg-amber-900 px-3 py-2.5 text-amber-50">
            {view.me ? (
              <>
                <span className="text-2xl font-extrabold tabular-nums">{view.me.rank}.</span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-xs opacity-80">{t(lang, 'ranksMine')}</span>
                  <span className="flex items-center gap-1.5 text-sm font-bold">{t(lang, 'pts', { n: view.me.points })} <Medals medals={view.medals} /></span>
                </span>
              </>
            ) : <span className="min-w-0 flex-1 text-xs font-semibold">{t(lang, 'ranksNone')}</span>}
            <button onClick={() => { sfx.click(); openLobby(); }} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2.5 text-sm font-extrabold text-black active:scale-95"><Swords size={15} /> {t(lang, 'ranksPlay')}</button>
          </div>
        )}
      </div>
      <ChestDialog />
    </div>
  );
}

/** Haftalık ödül: kapağı açılan sandık ve içinden çıkan jokerler. Ana menüde ve sıralamada gösterilir. */
export function ChestDialog() {
  const lang = useGame((s) => s.lang);
  const reward = useRanks((s) => s.rewards[0]);
  const openChest = useRanks((s) => s.openChest);
  const [got, setGot] = useState<Rank | null>(null);
  const close = () => { sfx.click(); setGot(null); };
  useBack(got !== null, close);
  const rank = got ?? reward?.rank;
  if (!rank) return null;
  const metal = METAL[rank - 1];
  const open = () => {
    setGot(rank);
    openChest();
    sfx.fanfare();
    haptic('heavy');
    grandConfetti([metal, '#ffffff', getBanner('ottoman').color]);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4">
      <motion.div role="dialog" aria-label={t(lang, 'chestTitle', { r: rank })} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="parchment w-full max-w-sm space-y-3 rounded-2xl border-4 border-amber-900 p-5 text-center shadow-2xl wide:space-y-1.5 wide:p-3">
        <div className="flex items-center justify-center gap-2">
          <Medal size={26} fill={metal} color="#3a2414" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-extrabold">{rankTitle(lang, rank)}</h2>
        </div>
        <p className="text-base font-bold">{t(lang, 'chestTitle', { r: rank })}</p>
        <svg viewBox="0 0 120 92" className="mx-auto mt-7 w-44 overflow-visible wide:mt-4 wide:w-24" aria-hidden="true">
          <AnimatePresence>{got && <motion.ellipse cx="60" cy="44" rx="46" ry="26" fill={metal} initial={{ opacity: 0 }} animate={{ opacity: 0.55 }} />}</AnimatePresence>
          <motion.g animate={got ? { rotate: -26, y: -3, x: -5 } : { rotate: [0, -2.5, 2, 0] }} transition={got ? { type: 'spring', damping: 9 } : { repeat: Infinity, duration: 1.6, repeatDelay: 0.8 }} style={{ transformOrigin: '20px 44px' }}>
            <path d="M18 44 V34 Q18 16 38 16 H82 Q102 16 102 34 V44 Z" fill="#7a4a21" stroke="#2e1a0b" strokeWidth="3" />
            <path d="M34 16.500 V44 M86 16.500 V44" stroke={metal} strokeWidth="6" />
          </motion.g>
          <rect x="18" y="44" width="84" height="40" rx="3" fill="#8a5528" stroke="#2e1a0b" strokeWidth="3" />
          <path d="M34 45.500 V82.500 M86 45.500 V82.500" stroke={metal} strokeWidth="6" />
          <rect x="52" y="40" width="16" height="18" rx="3" fill={metal} stroke="#2e1a0b" strokeWidth="2.500" />
          <circle cx="60" cy="48" r="2.600" fill="#2e1a0b" />
        </svg>
        {got ? (
          <>
            <ul className="flex justify-center gap-3">
              {(['fifty', 'time', 'swap', 'double'] as const).map((k, i) => {
                const Icon = JOKER_ICONS[k];
                return (
                  <motion.li key={k} initial={{ y: -50, scale: 0, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', delay: 0.25 + i * 0.13, damping: 11 }}
                    className="flex flex-col items-center text-xs font-extrabold" aria-label={`${t(lang, `joker_${k}`)} ×${WEEKLY_CHEST[got - 1]}`}>
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-900 text-white"><Icon size={20} /></span>×{WEEKLY_CHEST[got - 1]}
                  </motion.li>
                );
              })}
            </ul>
            <p className="text-xs">{t(lang, 'chestGot', { n: CHEST_PER_MATCH })}</p>
            <button onClick={close} className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95">{t(lang, 'great')}</button>
          </>
        ) : (
          <>
            <p className="text-sm">{t(lang, 'chestInfo', { p: reward!.points })}</p>
            <button onClick={open} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95"><Gift size={18} /> {t(lang, 'chestOpen')}</button>
          </>
        )}
      </motion.div>
    </div>
  );
}
