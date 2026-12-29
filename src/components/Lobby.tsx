import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Bot, Check, ChevronRight, Copy, Crown, DoorOpen, Globe, GraduationCap, Hourglass, Lock, Plus, Send, Shuffle, Swords, Wrench } from 'lucide-react';
import { useGame, useGamePick } from '../store/useGame';
import { savedMatch, useNet } from '../multiplayer/net';
import { readMe, saveMe, sendInvite, useInvite } from '../multiplayer/invite';
import { backend } from '../services';
import { BANNERS } from '../data/banners';
import type { GameLength } from '../types';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';
import { useNeedsSignIn } from '../utils/auth';
import { SignInScreen } from './Account';
import { EXAM_NAMES, t } from '../utils/i18n';
import { ROUNDS } from '../config/gameBalance';
import { BannerFlag } from './Banner';
import { CallFriends } from './Friends';
import { KindPicker } from './KindPicker';
import { Seg } from './Seg';

/** Tek başına bu kadar bekleyene bot maçı önerilir (sn). */
const LONELY = 40;

/** `at` anına kalan tam saniye; `at` yoksa null. */
function useCountdown(at: number | null): number | null {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!at) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [at]);
  return at ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null;
}

/** Çok oyunculu: rastgele oda ara, oda kurup davet et ya da kodla katıl. */
export function Lobby() {
  const lang = useGame((s) => s.lang);
  const inRoom = useNet((s) => !!s.room);
  return useNeedsSignIn() && !inRoom ? <SignInScreen title={t(lang, 'multiplayer')} /> : <Rooms />;
}

function Rooms() {
  const { lang, goMenu } = useGamePick('lang', 'goMenu');
  const { room, busy, error, setup, hostExam, startsAt, create, quick, join, setBanner, setExam, start, resume, leave, suspend } = useNet();
  const invited = useInvite((s) => s.code);
  const [name, setName] = useState(() => readMe()?.name ?? '');
  const [code, setCode] = useState('');
  const [bannerId, setBannerId] = useState(() => readMe()?.banner ?? BANNERS[0].id);
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState('invite');
  const [note, setNote] = useState<'copied' | 'inviteCopied' | 'inviteFailed' | null>(null);
  const [lonely, setLonely] = useState(false);
  const saved = !room && savedMatch();
  const left = useCountdown(startsAt);

  const profile = (banner = bannerId) => {
    saveMe({ name: name.trim(), banner });
    return { name: name.trim() || t(lang, 'mpDefaultName'), banner };
  };
  const back = () => {
    sfx.click();
    if (room) { leave(); setMaking(false); }
    else if (busy) suspend(); // oda aranırken vazgeçti: ekran açılır, yarım kalan katılma geri alınır
    else if (making) setMaking(false);
    else goMenu();
  };
  useBack(true, back);

  // Davetle gelen oyuncu: adını daha önce yazdıysa doğrudan odaya girer
  useEffect(() => {
    if (!invited || room || busy) return;
    useInvite.setState({ code: null });
    setCode(invited);
    if (readMe()?.name) void join(profile(), invited);
  }, [invited, !room, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const crowd = room?.players.length ?? 0;
  const before = useRef(0);
  useEffect(() => {
    if (before.current && crowd > before.current) { sfx.joker(); haptic('correct'); }
    before.current = crowd;
    setLonely(false);
    if (crowd !== 1) return;
    const id = setTimeout(() => setLonely(true), LONELY * 1000);
    return () => clearTimeout(id);
  }, [crowd]);

  const flash = (n: NonNullable<typeof note>) => { setNote(n); setTimeout(() => setNote(null), 2200); };
  const self = room?.players.find((p) => p.me);
  const maxBots = room ? BANNERS.length - room.players.length : 0;
  const bots = Math.min(setup.bots, maxBots);

  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe overflow-y-auto wide-safe px-5 py-10 wide:py-3">
      <div className="parchment w-full max-w-sm wide:max-w-3xl space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <div className="flex items-center gap-2">
          <button onClick={back} aria-label={t(lang, room ? 'mpLeave' : 'back')} className="rounded-full bg-amber-900/15 p-2.5 active:scale-90">
            <ArrowLeft size={16} />
          </button>
          <h2 className="font-display min-w-0 flex-1 text-xl font-extrabold">{room ? t(lang, room.open ? 'mpOpenRoom' : 'mpClosedRoom') : t(lang, 'multiplayer')}</h2>
          {room && (room.open ? <Globe size={18} className="text-amber-900" /> : <Lock size={18} className="text-amber-900" />)}
        </div>

        {!room || !self ? (
          <>
            {saved && (
              <button onClick={() => { sfx.conquer(); void resume(); }} disabled={busy} className="w-full rounded-xl bg-amber-500 py-3 font-extrabold text-black shadow active:scale-95">
                {t(lang, 'mpResume')} · {saved.code}
              </button>
            )}
            <label className="block text-xs font-bold">
              {t(lang, 'mpName')}
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder={t(lang, 'mpDefaultName')}
                className="mt-1 w-full select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-base font-semibold outline-none focus:border-amber-900" />
            </label>

            {making ? (
              <>
                <Seg label={t(lang, 'mpWho')} value={open} onChange={setOpen} items={[['invite', t(lang, 'mpWhoInvited')], ['all', t(lang, 'mpWhoAll')]]} />
                {open === 'all' && <p className="text-xs">{t(lang, 'mpWhoAllInfo')}</p>}
                <button onClick={() => { sfx.conquer(); void create(profile(), open === 'all'); }} disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-800 py-3 font-extrabold text-white shadow active:scale-95 disabled:opacity-50">
                  {busy ? <Hourglass size={18} className="animate-spin" /> : <Plus size={18} />} {t(lang, 'mpCreate')}
                </button>
              </>
            ) : (
              <>
                <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-3 wide:space-y-0">
                {([['mpRandom', Shuffle, 'bg-red-800 text-white', () => { sfx.conquer(); void quick(profile()); }],
                  ['mpCreate', Plus, 'bg-emerald-800 text-white', () => { sfx.click(); setMaking(true); }]] as const).map(([key, Icon, style, go]) => (
                  <button key={key} onClick={go} disabled={busy} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left shadow active:scale-95 disabled:opacity-50 ${style}`}>
                    {busy && key === 'mpRandom' ? <Hourglass size={24} className="shrink-0 animate-spin" /> : <Icon size={24} className="shrink-0" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-extrabold leading-tight">{t(lang, key)}</span>
                      <span className="block text-xs opacity-90">{t(lang, `${key}Sub`)}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 opacity-70" />
                  </button>
                ))}
                </div>
                <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !busy) { sfx.click(); void join(profile(), code); } }}>
                  <div className="mb-1 text-xs font-bold">{t(lang, 'mpHaveCode')}</div>
                  <div className="flex gap-2">
                    <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                      placeholder={t(lang, 'mpCode')} aria-label={t(lang, 'mpCode')} autoCapitalize="characters" autoComplete="off"
                      className="min-w-0 flex-1 select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-center text-base font-extrabold tracking-[0.25em] outline-none placeholder:text-sm placeholder:tracking-normal focus:border-amber-900" />
                    <button disabled={code.length !== 6 || busy} className="flex items-center gap-2 rounded-xl bg-amber-900 px-4 font-bold text-amber-50 disabled:opacity-40 active:scale-95">
                      <DoorOpen size={16} /> {t(lang, 'mpJoin')}
                    </button>
                  </div>
                </form>
              </>
            )}
            {backend().online && <p className="text-xs opacity-80">{t(lang, 'pvLobby')}</p>}
          </>
        ) : (
          <div className="space-y-3 wide:grid wide:grid-cols-2 wide:gap-4 wide:space-y-0">
            <div className="space-y-3 wide:min-w-0">
            <div className="flex gap-2">
              <button onClick={() => navigator.clipboard?.writeText(room.code).then(() => flash('copied'), () => {})}
                className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-900/50 bg-amber-50/60 py-2 active:scale-95">
                <span className="text-xl font-extrabold tracking-[0.2em]">{room.code}</span>
                {note === 'copied' ? <Check size={18} className="text-emerald-700" /> : <Copy size={18} aria-label={t(lang, 'mpCopy')} />}
              </button>
            </div>
            <button onClick={() => { sfx.click(); void sendInvite(lang, room.code).then((r) => { if (r === 'copied') flash('inviteCopied'); else if (r === 'failed') flash('inviteFailed'); }); }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 font-extrabold text-white shadow active:scale-95">
              {note === 'inviteCopied' ? <><Check size={18} /> {t(lang, 'inviteCopied')}</> : <><Send size={18} /> {t(lang, 'invite')}</>}
            </button>
            <CallFriends roomId={room.id} />
            {note === 'inviteFailed' && <p role="alert" className="text-center text-xs font-bold text-red-800">{t(lang, 'inviteFailed')}</p>}

            <ul className="space-y-1.5">
              <AnimatePresence initial={false}>
                {room.players.map((p) => (
                  <motion.li key={p.name + p.me + p.seat} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
                    className="flex h-12 items-center gap-2 rounded-lg bg-black/10 px-2 text-sm">
                    <BannerFlag bannerId={p.banner} width={34} />
                    <span className="min-w-0 flex-1 truncate font-bold">{p.name}{p.me && ` (${t(lang, 'you')})`}</span>
                    {p.host && <Crown size={16} className="text-amber-700" />}
                  </motion.li>
                ))}
              </AnimatePresence>
              {crowd < 2 && (
                <li role="status" className="flex h-12 items-center gap-3 rounded-lg border-2 border-dashed border-amber-900/30 px-3 text-sm font-bold text-amber-900">
                  <Hourglass size={16} className="animate-pulse" /> {t(lang, 'mpSearching')}
                </li>
              )}
            </ul>
            {room.open && crowd < 2 && <p className="text-xs">{t(lang, 'mpSearchingInfo')}</p>}
            </div>

            <div className="space-y-3 wide:min-w-0">
            <div className="grid grid-cols-6 gap-1">
              {BANNERS.map((b) => {
                const taken = room.players.some((p) => p.banner === b.id && !p.me);
                return (
                  <button key={b.id} disabled={taken} aria-label={b.name[lang]} onClick={() => { sfx.click(); setBannerId(b.id); void setBanner(profile(b.id)); }}
                    className={`flex justify-center rounded-xl border-2 p-1.5 active:scale-95 disabled:opacity-25 ${self.banner === b.id ? 'border-amber-900 bg-amber-200' : 'border-transparent'}`}>
                    <BannerFlag bannerId={b.id} width={40} />
                  </button>
                );
              })}
            </div>

            {left !== null && (
              <div role="timer" className="flex items-center justify-center gap-2 rounded-lg bg-red-800 py-2.5 text-sm font-extrabold text-white">
                <Swords size={16} /> {left > 0 ? t(lang, 'mpStartsIn', { n: left }) : t(lang, 'mpStarting')}
              </div>
            )}
            {self.host ? (
              <>
                <KindPicker value={setup.exam} onChange={setExam} />
                <Seg label={t(lang, 'length')} value={setup.length} onChange={(v) => useNet.setState({ setup: { ...setup, length: v as GameLength } })}
                  items={(['short', 'normal', 'long'] as const).map((k) => [k, t(lang, 'lenRounds', { n: ROUNDS[k] })])} />
                <Seg label={t(lang, 'mpBots')} value={String(bots)} onChange={(v) => useNet.setState({ setup: { ...setup, bots: Number(v) } })}
                  items={Array.from({ length: maxBots + 1 }, (_, i) => [String(i), String(i)] as [string, string])} />
                <div className="wide-foot">
                  <button disabled={busy || crowd < 2} onClick={() => { sfx.conquer(); void start(); }}
                    className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95 disabled:opacity-40">{t(lang, left !== null ? 'mpStartNow' : 'start')}</button>
                </div>
                {crowd < 2 && !room.open && <p className="text-center text-xs font-semibold opacity-75">{t(lang, 'mpNeedTwo')}</p>}
              </>
            ) : (
              <>
                <p role="status" className="flex items-center justify-center gap-2 rounded-lg bg-amber-900/15 px-2 py-2 text-center text-sm font-bold">
                  <GraduationCap size={16} className="shrink-0" /> {t(lang, 'mpKind', { k: hostExam ? `${t(lang, 'kindExam')} · ${EXAM_NAMES[hostExam]}` : t(lang, 'kindGeneral') })}
                </p>
                {left === null && <p className="py-2 text-center text-sm font-bold">{t(lang, 'mpForHost')}</p>}
              </>
            )}
            {lonely && (
              <button onClick={() => { sfx.click(); leave(); goMenu(); }} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-900 bg-amber-50/70 py-2.5 text-sm font-bold active:scale-95">
                <Bot size={16} /> {t(lang, 'mpPlayBots')}
              </button>
            )}
            </div>
          </div>
        )}

        {error && <p role="alert" className="text-center text-sm font-bold text-red-800">{t(lang, `mpErr_${error}`)}</p>}
        {!backend().online && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-900/10 p-2 text-xs">
            <Wrench size={14} className="mt-0.5 shrink-0" /> {t(lang, 'mpNote')}
          </p>
        )}
      </div>
    </div>
  );
}
