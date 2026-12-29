import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, Copy, Eye, EyeOff, Hourglass, MoreVertical, Pencil, Swords, UserPlus, Users, X } from 'lucide-react';
import { useGame, useGamePick } from '../store/useGame';
import { byStatus, toHandle, useFriends, validHandle } from '../multiplayer/friends';
import { useNet } from '../multiplayer/net';
import type { Friend } from '../services/types';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';
import { t } from '../utils/i18n';
import { signInRequired, useNeedsSignIn } from '../utils/auth';
import { SignInScreen } from './Account';
import { BannerFlag } from './Banner';

const DOT: Record<Friend['status'], string> = { online: 'bg-emerald-600', game: 'bg-amber-600', off: 'bg-stone-500' };
const FIELD = 'min-w-0 flex-1 select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-base font-semibold outline-none focus:border-amber-900';

/** Çevrimiçi noktası ve yazısı; renk körü oyuncu yazıdan okur. */
function Status({ status }: { status: Friend['status'] }) {
  const lang = useGame((s) => s.lang);
  return <span className="flex items-center gap-1 text-xs font-semibold"><span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden /> {t(lang, `fr_${status}`)}</span>;
}

function HandleForm({ first, onDone }: { first: boolean; onDone: () => void }) {
  const lang = useGame((s) => s.lang);
  const { busy, setHandle, view } = useFriends();
  const [value, setValue] = useState(view?.handle ?? '');
  const ok = validHandle(value) && value !== view?.handle;
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (ok && !busy) { sfx.click(); void setHandle(value).then((done) => { if (done) { sfx.joker(); onDone(); } }); } }}>
      <label className="block text-xs font-bold">
        {t(lang, 'frHandle')}
        <span className="mt-1 flex items-center gap-1.5">
          <span className="text-lg font-extrabold" aria-hidden>@</span>
          <input value={value} onChange={(e) => setValue(toHandle(e.target.value))} maxLength={16} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="yavuz_1514" className={FIELD} />
        </span>
      </label>
      <p className="text-xs">{t(lang, 'frHandleRule')}</p>
      <div className="flex gap-2">
        {!first && <button type="button" onClick={onDone} className="flex-1 rounded-xl bg-amber-900/15 py-2.5 text-sm font-bold active:scale-95">{t(lang, 'back')}</button>}
        <button disabled={!ok || busy} className="flex flex-[2] items-center justify-center gap-2 rounded-xl bg-red-800 py-2.5 font-extrabold text-white shadow active:scale-95 disabled:opacity-40">
          {busy ? <Hourglass size={16} className="animate-spin" /> : <Check size={16} />} {t(lang, first ? 'frTake' : 'frSave')}
        </button>
      </div>
    </form>
  );
}

/** Arkadaşlar: kullanıcı adım, istekler, liste ve oyuna davet. */
export function FriendsScreen() {
  const lang = useGame((s) => s.lang);
  return useNeedsSignIn() ? <SignInScreen title={t(lang, 'friends')} /> : <FriendsPage />;
}

function FriendsPage() {
  const { lang, goMenu } = useGamePick('lang', 'goMenu');
  const { view, busy, error, note, refresh, add, remove, setVisible, call } = useFriends();
  const [who, setWho] = useState('');
  const [editing, setEditing] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tried, setTried] = useState(false);
  const back = () => { sfx.click(); if (menu) setMenu(null); else goMenu(); };
  useBack(true, back);
  useEffect(() => {
    useFriends.setState({ error: null, note: null });
    void refresh().finally(() => setTried(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handle = view?.handle;
  const friends = byStatus(view?.friends ?? []);
  const send = (h: string) => { sfx.click(); void add(h).then((ok) => { if (ok) { setWho(''); haptic('correct'); } }); };

  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe overflow-y-auto wide-safe px-5 py-10 wide:py-3">
      <div className="parchment w-full max-w-sm wide:max-w-xl space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <div className="flex items-center gap-2">
          <button onClick={back} aria-label={t(lang, 'back')} className="rounded-full bg-amber-900/15 p-2.5 active:scale-90"><ArrowLeft size={16} /></button>
          <h2 className="font-display min-w-0 flex-1 text-xl font-extrabold">{t(lang, 'friends')}</h2>
          <Users size={18} className="text-amber-900" />
        </div>

        {!view && !tried ? (
          <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm font-bold"><Hourglass size={16} className="animate-spin" /> {t(lang, 'frLoading')}</p>
        ) : !handle ? (
          <>
            <p className="text-sm">{t(lang, 'frWhy')}</p>
            <HandleForm first onDone={() => {}} />
            <p className="text-xs opacity-80">{t(lang, signInRequired ? 'frMember' : 'frGuest')}</p>
          </>
        ) : (
          <>
            {editing ? <HandleForm first={false} onDone={() => { useFriends.setState({ error: null }); setEditing(false); }} /> : (
              <div className="flex items-center gap-1.5 rounded-xl border-2 border-dashed border-amber-900/50 bg-amber-50/60 py-1.5 pl-3 pr-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold opacity-70">{t(lang, 'frHandle')}</span>
                  <span className="block truncate text-lg font-extrabold leading-tight">@{handle}</span>
                </span>
                <button aria-label={t(lang, 'frCopy')} onClick={() => navigator.clipboard?.writeText(handle).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}
                  className="rounded-lg p-3 active:scale-90">{copied ? <Check size={18} className="text-emerald-700" /> : <Copy size={18} />}</button>
                <button aria-label={t(lang, 'frEdit')} onClick={() => { sfx.click(); setEditing(true); }} className="rounded-lg p-3 active:scale-90"><Pencil size={17} /></button>
              </div>
            )}

            <form onSubmit={(e) => { e.preventDefault(); if (validHandle(who) && !busy) send(who); }}>
              <div className="mb-1 text-xs font-bold">{t(lang, 'frAdd')}</div>
              <div className="flex gap-2">
                <input value={who} onChange={(e) => { setWho(toHandle(e.target.value)); if (error || note) useFriends.setState({ error: null, note: null }); }} maxLength={17}
                  autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder={t(lang, 'frAddHint')} aria-label={t(lang, 'frAdd')} className={FIELD} />
                <button disabled={!validHandle(who) || busy} className="flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 font-bold text-white active:scale-95 disabled:opacity-40">
                  <UserPlus size={16} /> {t(lang, 'frAddGo')}
                </button>
              </div>
            </form>
            {note && <p role="status" className="text-center text-sm font-bold text-emerald-800">{t(lang, note === 'sent' ? 'frSent' : 'frNow')}</p>}

            {view.incoming.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold">{t(lang, 'frIncoming')}</h3>
                <ul className="space-y-1.5">
                  {view.incoming.map((p) => (
                    <li key={p.handle} className="flex items-center gap-2 rounded-lg bg-emerald-800/15 px-2 py-1.5">
                      <BannerFlag bannerId={p.banner} width={30} />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">@{p.handle}</span>
                      <button disabled={busy} onClick={() => send(p.handle)} aria-label={t(lang, 'frAccept', { a: p.handle })} className="rounded-lg bg-emerald-800 p-2.5 text-white active:scale-90 disabled:opacity-50"><Check size={17} /></button>
                      <button disabled={busy} onClick={() => { sfx.click(); void remove(p.handle); }} aria-label={t(lang, 'frReject', { a: p.handle })} className="rounded-lg bg-amber-900/20 p-2.5 active:scale-90 disabled:opacity-50"><X size={17} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h3 className="mb-1 text-xs font-bold">{t(lang, 'frList', { n: friends.length })}</h3>
              {!friends.length && <p className="rounded-lg border-2 border-dashed border-amber-900/30 p-3 text-center text-sm">{t(lang, 'frEmpty')}</p>}
              <ul className="space-y-1.5">
                {friends.map((f) => (
                  <li key={f.handle} className="rounded-lg bg-black/10 px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <BannerFlag bannerId={f.banner} width={32} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">@{f.handle}</span><Status status={f.status} /></span>
                      {f.status === 'online' && (
                        <button disabled={busy} onClick={() => { sfx.conquer(); void call(f.handle); }} className="flex items-center gap-1.5 rounded-xl bg-red-800 px-3 py-2.5 text-xs font-extrabold text-white shadow active:scale-95 disabled:opacity-50">
                          <Swords size={14} /> {t(lang, 'frInvite')}
                        </button>
                      )}
                      <button aria-label={t(lang, 'frMore', { a: f.handle })} aria-expanded={menu === f.handle} onClick={() => { sfx.click(); setMenu(menu === f.handle ? null : f.handle); }} className="rounded-lg p-2.5 active:scale-90"><MoreVertical size={16} /></button>
                    </div>
                    {menu === f.handle && (
                      <div className="mt-1.5 flex gap-2">
                        {([['frRemove', false], ['frBlock', true]] as const).map(([key, block]) => (
                          <button key={key} disabled={busy} onClick={() => { sfx.click(); setMenu(null); void remove(f.handle, block); }}
                            className="flex-1 rounded-lg border-2 border-red-800/60 py-2 text-xs font-bold text-red-900 active:scale-95">{t(lang, key)}</button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {view.outgoing.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold">{t(lang, 'frOutgoing')}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {view.outgoing.map((p) => (
                    <li key={p.handle} className="flex items-center rounded-full bg-black/10 pl-3 text-xs font-bold">
                      @{p.handle}
                      <button disabled={busy} onClick={() => { sfx.click(); void remove(p.handle); }} aria-label={t(lang, 'frCancel', { a: p.handle })} className="p-2.5 active:scale-90"><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <button disabled={busy} onClick={() => { sfx.click(); void setVisible(!view.visible); }} aria-pressed={view.visible}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-900/15 py-2.5 text-xs font-bold active:scale-95">
              {view.visible ? <Eye size={15} /> : <EyeOff size={15} />} {t(lang, view.visible ? 'frVisible' : 'frHidden')}
            </button>
          </>
        )}
        {error && <p role="alert" className="text-center text-sm font-bold text-red-800">{t(lang, `mpErr_${error}`)}</p>}
      </div>
    </div>
  );
}

/** Odadayken çevrimiçi arkadaşları tek dokunuşla çağırma. Arkadaşı olmayana görünmez. */
export function CallFriends({ roomId }: { roomId: string }) {
  const lang = useGame((s) => s.lang);
  const { view, busy, called, call, refresh } = useFriends();
  const inRoom = useNet((s) => s.room?.players.length ?? 0);
  useEffect(() => { if (view?.handle) void refresh(); }, [inRoom]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!view?.friends.length) return null;
  const online = view.friends.filter((f) => f.status === 'online');
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold">{t(lang, 'frOnline')}</h3>
      {!online.length ? <p className="text-xs">{t(lang, 'frNoneOnline')}</p> : (
        <ul className="flex flex-wrap gap-1.5">
          {online.map((f) => {
            const done = called[`${roomId}:${f.handle}`];
            return (
              <li key={f.handle}>
                <button disabled={busy || done} onClick={() => { sfx.click(); void call(f.handle); }}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold active:scale-95 ${done ? 'bg-black/10' : 'bg-red-800 text-white shadow'}`}>
                  {done ? <Check size={14} /> : <Swords size={14} />} @{f.handle}{done && ` · ${t(lang, 'frCalled')}`}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Arkadaşım beni odasına çağırdı: hangi ekranda olursam olayım üstte belirir; soru açıkken bekler. */
export function InviteToast({ quiet }: { quiet: boolean }) {
  const lang = useGame((s) => s.lang);
  const { accept, dismiss } = useFriends();
  const first = useFriends((s) => s.view?.invites[0]);
  const show = first && !quiet ? first : null;
  useEffect(() => { if (show) { sfx.joker(); haptic('correct'); } }, [show?.code, show?.handle]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={show.code} role="alert" initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -120, opacity: 0 }} transition={{ type: 'spring', damping: 18 }}
          className="fixed inset-x-3 top-[max(env(safe-area-inset-top),0.75rem)] z-40 mx-auto flex max-w-sm items-center gap-2 rounded-2xl border-4 border-amber-900 bg-amber-100 p-2.5 text-stone-900 shadow-2xl">
          <BannerFlag bannerId={show.banner} width={34} />
          <span className="min-w-0 flex-1 text-sm font-bold leading-tight">{t(lang, 'frCalls', { a: `@${show.handle}` })}</span>
          <button onClick={() => { sfx.conquer(); accept(show); }} className="rounded-xl bg-red-800 px-3 py-2.5 text-sm font-extrabold text-white active:scale-95">{t(lang, 'mpJoin')}</button>
          <button onClick={() => { sfx.click(); dismiss(show); }} aria-label={t(lang, 'close')} className="rounded-lg p-2.5 active:scale-90"><X size={17} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
