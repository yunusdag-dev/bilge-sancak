/** Hazır söz balonları (oyuncunun sancağı yanında) ve söz seçme düğmesi. Yalnız çevrimiçi maçta görünür. */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Volume2, VolumeX } from 'lucide-react';
import type { Lang } from '../types';
import { useNet } from '../multiplayer/net';
import { OWLS, owlOf, PHRASES, SAY_MS, SHOW_MS, useMuted } from '../multiplayer/words';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';
import { useBack } from '../utils/native';

function Owl({ n, size }: { n: number; size: number }) {
  return <span aria-hidden className="block shrink-0" style={{ width: size, height: size, backgroundImage: `url(${import.meta.env.BASE_URL}sozler/baykus.webp)`, backgroundSize: '300% 300%', backgroundPosition: `${(n % 3) * 50}% ${Math.floor(n / 3) * 50}%` }} />;
}

/** `right`: ekranın sağ yarısındaki oyuncunun balonu sola doğru açılır. */
export function Bubble({ playerId, lang, right }: { playerId: string; lang: Lang; right: boolean }) {
  const seat = Number(playerId.slice(1));
  const said = useNet((s) => s.said[seat]);
  const mine = useNet((s) => s.seat === seat);
  const muted = useMuted((s) => s.muted);
  const [over, setOver] = useState(0);
  useEffect(() => {
    if (!said) return;
    const id = setTimeout(() => setOver(said.id), SHOW_MS);
    return () => clearTimeout(id);
  }, [said]);
  const show = said && over !== said.id && (mine || !muted);
  const owl = said ? owlOf(said.word) : -1;
  return (
    <AnimatePresence>
      {show && (
        <motion.div key={said.id} role="status" aria-label={owl < 0 ? undefined : OWLS[owl][lang]} initial={{ scale: 0.4, opacity: 0, y: -8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.7, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          className={`speech pointer-events-none absolute top-full z-30 mt-2 ${right ? 'speech-r right-1 origin-top-right' : 'left-1 origin-top-left'} ${owl < 0 ? 'px-3 py-1.5' : 'p-1'}`}>
          {owl < 0 ? <span className="whitespace-nowrap text-sm font-extrabold">{PHRASES[said.word][lang]}</span> : <Owl n={owl} size={64} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SayButton({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const { muted, toggle } = useMuted();
  const say = useNet((s) => s.say);
  const link = useNet((s) => s.link);
  useBack(open, () => setOpen(false));
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setWaiting(false), SAY_MS);
    return () => clearTimeout(id);
  }, [waiting]);
  const send = (word: number) => { if (say(word)) { sfx.click(); setWaiting(true); } setOpen(false); };
  return (
    <>
      {open && <div className="absolute inset-0 z-10" onPointerDown={() => setOpen(false)} />}
      <div className="absolute bottom-3 left-3 z-10">
        <AnimatePresence>
          {open && (
            <motion.div role="dialog" aria-label={t(lang, 'words')} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="sheet framed framed-s absolute bottom-12 left-0 w-[min(19rem,calc(100vw-5.5rem))] origin-bottom-left space-y-2 p-2.5 shadow-2xl">
              <div className="grid grid-cols-5 gap-1">
                {OWLS.map((o, i) => (
                  <button key={i} aria-label={o[lang]} disabled={waiting} onClick={() => send(PHRASES.length + i)} className="flex aspect-square items-center justify-center rounded-lg active:scale-90 disabled:opacity-40"><Owl n={i} size={46} /></button>
                ))}
                <button aria-label={t(lang, muted ? 'wordsOpen' : 'wordsMute')} aria-pressed={muted} onClick={() => { sfx.click(); toggle(); }} className="flex aspect-square items-center justify-center rounded-lg active:scale-90">
                  <span className="medal flex h-9 w-9 items-center justify-center rounded-full">{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PHRASES.map((p, i) => <button key={i} disabled={waiting} onClick={() => send(i)} className="gilt gilt-s px-1 py-2 text-[13px] font-extrabold disabled:opacity-50">{p[lang]}</button>)}
              </div>
              {(muted || waiting) && <p className="text-center text-xs font-semibold">{t(lang, waiting ? 'wordsWait' : 'wordsMuted')}</p>}
            </motion.div>
          )}
        </AnimatePresence>
        <button aria-label={t(lang, 'words')} aria-expanded={open} disabled={link !== 'open'} onClick={() => { sfx.click(); setOpen(!open); }} className="medal flex h-10 w-10 items-center justify-center rounded-full drop-shadow-lg active:scale-90 disabled:opacity-40">
          <MessageCircle size={18} />
        </button>
      </div>
    </>
  );
}
