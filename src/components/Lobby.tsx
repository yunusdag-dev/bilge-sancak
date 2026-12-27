import { useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, DoorOpen, Hourglass, Plus, Wrench } from 'lucide-react';
import { useGame } from '../store/useGame';
import { savedMatch, useNet } from '../multiplayer/net';
import { backend } from '../services';
import { BANNERS } from '../data/banners';
import type { GameLength } from '../types';
import { sfx } from '../utils/sound';
import { useBack } from '../utils/native';
import { useAuth } from '../utils/auth';
import { t } from '../utils/i18n';
import { ROUNDS } from '../config/gameBalance';
import { BannerFlag } from './Banner';
import { Seg } from './Seg';

/** Arkadaşla oyna: oda kur, 6 haneli kodla katıl, sancak seç, ev sahibi başlatsın. */
export function Lobby() {
  const { lang, goMenu } = useGame();
  const { room, busy, error, create, join, setBanner, start, resume, leave } = useNet();
  const [name, setName] = useState(() => useAuth.getState().name?.slice(0, 16) ?? '');
  const [code, setCode] = useState('');
  const [bannerId, setBannerId] = useState(BANNERS[0].id);
  const [length, setLength] = useState<GameLength>('normal');
  const [bots, setBots] = useState('1');
  const [copied, setCopied] = useState(false);
  const saved = !room && savedMatch();

  const profile = (banner = bannerId) => ({ name: name.trim() || t(lang, 'mpDefaultName'), banner });
  const back = () => { sfx.click(); if (room) leave(); else goMenu(); };
  useBack(true, back);

  const self = room?.players.find((p) => p.me);
  const maxBots = room ? BANNERS.length - room.players.length : 0;

  return (
    <div className="sea flex h-full flex-col items-center justify-center-safe overflow-y-auto px-5 py-10">
      <div className="parchment w-full max-w-sm space-y-3 rounded-2xl border-4 border-amber-900 p-4 shadow-2xl">
        <div className="flex items-center gap-2">
          <button onClick={back} aria-label={t(lang, room ? 'mpLeave' : 'back')} className="rounded-full bg-amber-900/15 p-2 active:scale-90">
            <ArrowLeft size={16} />
          </button>
          <h2 className="font-display text-xl font-extrabold">{t(lang, 'multiplayer')}</h2>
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
            {backend().online && <p className="text-xs opacity-80">{t(lang, 'pvLobby')}</p>}
            <button onClick={() => { sfx.conquer(); void create(profile(), length); }} disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-800 py-3 font-extrabold text-white shadow active:scale-95 disabled:opacity-50">
              <Plus size={18} /> {t(lang, 'mpCreate')}
            </button>
            <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !busy) { sfx.click(); void join(profile(), code); } }} className="flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder={t(lang, 'mpCode')} aria-label={t(lang, 'mpCode')} autoCapitalize="characters" autoComplete="off"
                className="min-w-0 flex-1 select-text rounded-lg border-2 border-amber-900/40 bg-amber-50/80 px-3 py-2 text-center text-base font-extrabold tracking-[0.25em] outline-none placeholder:text-sm placeholder:tracking-normal focus:border-amber-900" />
              <button disabled={code.length !== 6 || busy} className="flex items-center gap-2 rounded-xl bg-amber-900 px-4 font-bold text-amber-50 disabled:opacity-40 active:scale-95">
                {busy ? <Hourglass size={16} className="animate-spin" /> : <DoorOpen size={16} />} {t(lang, 'mpJoin')}
              </button>
            </form>
          </>
        ) : (
          <>
            <button onClick={() => navigator.clipboard?.writeText(room.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}
              className="flex w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-amber-900/50 bg-amber-50/60 py-2 active:scale-95">
              <span className="text-2xl font-extrabold tracking-[0.3em]">{room.code}</span>
              {copied ? <Check size={18} className="text-emerald-700" /> : <Copy size={18} aria-label={t(lang, 'mpCopy')} />}
            </button>

            <ul className="space-y-1.5">
              {room.players.map((p) => (
                <li key={p.seat} className="flex h-12 items-center gap-2 rounded-lg bg-black/10 px-2 text-sm">
                  <BannerFlag bannerId={p.banner} width={34} />
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}{p.me && ` (${t(lang, 'you')})`}</span>
                  {p.host && <Crown size={16} className="text-amber-700" />}
                </li>
              ))}
            </ul>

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

            {self.host ? (
              <>
                <Seg label={t(lang, 'length')} value={length} onChange={(v) => setLength(v as GameLength)}
                  items={(['short', 'normal', 'long'] as const).map((k) => [k, t(lang, 'lenRounds', { n: ROUNDS[k] })])} />
                <Seg label={t(lang, 'mpBots')} value={String(Math.min(Number(bots), maxBots))} onChange={setBots}
                  items={Array.from({ length: maxBots + 1 }, (_, i) => [String(i), String(i)] as [string, string])} />
                <button disabled={busy || room.players.length < 2} onClick={() => { sfx.conquer(); void start(length, Math.min(Number(bots), maxBots)); }}
                  className="w-full rounded-xl bg-red-800 py-3 font-extrabold text-white active:scale-95 disabled:opacity-40">{t(lang, 'start')}</button>
                {room.players.length < 2 && <p className="text-center text-xs font-semibold opacity-75">{t(lang, 'mpNeedTwo')}</p>}
              </>
            ) : <p className="py-2 text-center text-sm font-bold">{t(lang, 'mpForHost')}</p>}
          </>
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
