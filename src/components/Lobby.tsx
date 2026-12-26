import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, DoorOpen, Hourglass, Plus, Wrench } from 'lucide-react';
import { useGame } from '../store/useGame';
import { BANNERS } from '../data/banners';
import { MAX_PLAYERS, type RoomState } from '../multiplayer/protocol';
import { Room, type RoomError } from '../multiplayer/room';
import type { GameLength } from '../types';
import { sfx } from '../utils/sound';
import { useBack } from '../utils/native';
import { useAuth } from '../utils/auth';
import { t } from '../utils/i18n';
import { BannerFlag } from './Banner';
import { Seg } from './Seg';

/** Çok oyunculu oda: kur, kodla katıl, sancak seç, hazır ol. Maç başlatma veritabanı bağlanınca açılacak. */
export function Lobby() {
  const { lang, goMenu } = useGame();
  const [name, setName] = useState(() => useAuth.getState().name?.slice(0, 16) ?? '');
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<RoomError | null>(null);
  const [copied, setCopied] = useState(false);
  const conn = useRef<Room | null>(null);

  const drop = () => {
    conn.current?.leave();
    conn.current = null;
  };
  useEffect(() => {
    window.addEventListener('pagehide', drop);
    return () => {
      window.removeEventListener('pagehide', drop);
      drop();
    };
  }, []);

  const handlers = {
    onState: (r: RoomState) => { setRoom(r); setJoining(false); },
    onError: (e: RoomError) => { conn.current = null; setRoom(null); setJoining(false); setError(e); },
  };
  const me = () => ({ name: name.trim() || t(lang, 'mpDefaultName'), bannerId: BANNERS[0].id });
  const create = () => { sfx.conquer(); setError(null); conn.current = Room.host(me(), handlers); };
  const join = () => { sfx.click(); setError(null); setJoining(true); conn.current = Room.join(code, me(), handlers); };
  const leave = () => { sfx.click(); drop(); setRoom(null); };
  const back = () => { if (room) leave(); else { sfx.click(); goMenu(); } };
  useBack(true, back);

  const selfId = conn.current?.selfId;
  const self = room?.players.find((p) => p.id === selfId);
  const isHost = !!room && room.hostId === selfId;

  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe overflow-y-auto px-5 py-10">
      <div className="parchment w-full max-w-sm space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <div className="flex items-center gap-2">
          <button onClick={back} aria-label={t(lang, 'back')} className="rounded-full bg-amber-900/15 p-2 active:scale-90">
            <ArrowLeft size={16} />
          </button>
          <h2 className="font-display text-xl font-extrabold">{t(lang, 'multiplayer')}</h2>
        </div>

        {!room || !self ? (
          <>
            <label className="block text-xs font-bold">
              {t(lang, 'mpName')}
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder={t(lang, 'mpDefaultName')}
                className="mt-1 w-full select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-base font-semibold outline-none focus:border-amber-900" />
            </label>
            <button onClick={create} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-800 py-3 font-extrabold text-white shadow active:scale-95">
              <Plus size={18} /> {t(lang, 'mpCreate')}
            </button>
            <form onSubmit={(e) => { e.preventDefault(); if (code.length === 5 && !joining) join(); }} className="flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                placeholder={t(lang, 'mpCode')} aria-label={t(lang, 'mpCode')} autoCapitalize="characters" autoComplete="off"
                className="min-w-0 flex-1 select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-center text-base font-extrabold tracking-[0.25em] outline-none placeholder:text-sm placeholder:tracking-normal focus:border-amber-900" />
              <button disabled={code.length !== 5 || joining} className="flex items-center gap-2 rounded-xl bg-amber-900 px-4 font-bold text-amber-50 disabled:opacity-40 active:scale-95">
                {joining ? <Hourglass size={16} className="animate-spin" /> : <DoorOpen size={16} />} {t(lang, 'mpJoin')}
              </button>
            </form>
            {error && <p role="alert" className="text-center text-sm font-bold text-red-800">{t(lang, `mpErr_${error}`)}</p>}
          </>
        ) : (
          <>
            <button onClick={() => navigator.clipboard?.writeText(room.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}
              className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-amber-900/50 bg-amber-50/60 py-2 active:scale-95">
              <span className="text-2xl font-extrabold tracking-[0.3em]">{room.code}</span>
              {copied ? <Check size={18} className="text-emerald-700" /> : <Copy size={18} aria-label={t(lang, 'mpCopy')} />}
            </button>

            <ul className="space-y-1.5">
              {Array.from({ length: MAX_PLAYERS }, (_, i) => room.players[i]).map((p, i) => (
                <li key={p?.id ?? i} className="flex h-12 items-center gap-2 rounded-lg bg-black/10 px-2 text-sm">
                  {p ? (
                    <>
                      <BannerFlag bannerId={p.bannerId} width={22} />
                      <span className="min-w-0 flex-1 truncate font-bold">{p.name}{p.id === selfId && ` (${t(lang, 'you')})`}</span>
                      {p.id === room.hostId ? <Crown size={16} className="text-amber-700" />
                        : <span className={`text-xs font-bold ${p.ready ? 'text-emerald-800' : 'opacity-60'}`}>{t(lang, p.ready ? 'mpReady' : 'mpWaiting')}</span>}
                    </>
                  ) : <span className="text-xs opacity-50">{t(lang, 'mpEmpty')}</span>}
                </li>
              ))}
            </ul>

            <div className="grid grid-cols-6 gap-1">
              {BANNERS.map((b) => {
                const taken = room.players.some((p) => p.bannerId === b.id && p.id !== selfId);
                return (
                  <button key={b.id} disabled={taken} aria-label={b.name[lang]} onClick={() => { sfx.click(); conn.current?.setBanner(b.id); }}
                    className={`flex justify-center rounded-xl border-2 p-1.5 active:scale-95 disabled:opacity-25 ${self.bannerId === b.id ? 'border-amber-900 bg-amber-200' : 'border-transparent'}`}>
                    <BannerFlag bannerId={b.id} width={30} />
                  </button>
                );
              })}
            </div>

            {isHost ? (
              <>
                <Seg label={t(lang, 'length')} value={room.length} onChange={(v) => conn.current?.setLength(v as GameLength)}
                  items={[['short', t(lang, 'len_short')], ['normal', t(lang, 'len_normal')], ['long', t(lang, 'len_long')]]} />
                <button disabled className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white opacity-40">{t(lang, 'start')}</button>
              </>
            ) : (
              <button onClick={() => { sfx.click(); conn.current?.setReady(!self.ready); }}
                className={`w-full rounded-xl py-3 font-extrabold text-white active:scale-95 ${self.ready ? 'bg-stone-600' : 'bg-emerald-700'}`}>
                {t(lang, self.ready ? 'mpNotReady' : 'mpReady')}
              </button>
            )}
          </>
        )}

        <p className="flex items-start gap-2 rounded-lg bg-amber-900/10 p-2 text-xs">
          <Wrench size={14} className="mt-0.5 shrink-0" /> {t(lang, 'mpNote')}
        </p>
      </div>
    </div>
  );
}
