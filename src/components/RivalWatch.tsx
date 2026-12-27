import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, FastForward, Flag, Footprints, X } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { WATCH } from '../config/gameBalance';
import { watchDelay } from '../utils/botAI';
import { CATEGORY_NAMES, DIFFICULTY_NAMES, t } from '../utils/i18n';
import type { Watch } from '../types';
import { BannerBadge } from './Banner';

const VERDICT = {
  right: { style: 'bg-red-800 text-white', icon: Check },
  late: { style: 'bg-sky-900 text-white', icon: Check },
  wrong: { style: 'bg-emerald-800 text-white', icon: X },
  retreat: { style: 'bg-stone-700 text-white', icon: Flag },
} as const;

/** Rakibin sırası: önce ordusu yürür (kart küçük kalır, harita görünür), sonra sorusu görünür, düşünür, sonra yalnızca bilip bilmediği söylenir. Doğru şık bu bileşene hiç gelmez. */
export function RivalWatch({ watch, arrivesAt, onSkip }: { watch: Watch; arrivesAt: number; onSkip: () => void }) {
  const { game, lang, endWatch, myId } = useBoard();
  const [i, setI] = useState(0);
  const [told, setTold] = useState(false);
  const [walking, setWalking] = useState(() => arrivesAt > performance.now());
  const step = watch.steps[i];
  const rivals = game?.players.filter((p) => p.alive && p.id !== myId).length ?? 1;

  useEffect(() => {
    if (!walking) return;
    const id = setTimeout(() => setWalking(false), arrivesAt - performance.now());
    return () => clearTimeout(id);
  }, [walking, arrivesAt]);

  useEffect(() => {
    if (walking || !step?.verdict) return; // canlı rakip hâlâ düşünüyor
    if (!told) {
      const id = setTimeout(() => setTold(true), step.timeMs ? Math.max(WATCH.minMs, watchDelay(step.timeMs, rivals) - (i === 0 && arrivesAt ? WATCH.marchCreditMs : 0)) : 0);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => {
      if (i + 1 >= watch.steps.length) return endWatch();
      setI(i + 1);
      setTold(false);
    }, WATCH.verdictMs);
    return () => clearTimeout(id);
  }, [i, told, walking, step?.verdict]); // eslint-disable-line react-hooks/exhaustive-deps

  const rival = game?.players.find((p) => p.id === watch.attackerId);
  if (!rival || !step) return null;
  const name = getBanner(rival.bannerId).short[lang];
  const q = step.question;
  const verdict = told && step.verdict ? step.verdict : null;
  const Icon = verdict && VERDICT[verdict].icon;

  return (
    <motion.section aria-label={t(lang, 'watchTitle', { a: name, r: REGION_MAP[watch.regionId].name[lang] })}
      initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      className="parchment absolute inset-x-2 bottom-2 z-10 mx-auto max-w-lg rounded-2xl border-2 border-amber-900 p-3 shadow-2xl">
      <div className={`flex items-center gap-2 ${walking ? '' : 'mb-1.5'}`}>
        <BannerBadge bannerId={rival.bannerId} size={26} />
        <span className="min-w-0 flex-1 text-sm font-extrabold leading-tight">
          <span className="block truncate">{t(lang, 'watchTitle', { a: name, r: REGION_MAP[watch.regionId].name[lang] })}</span>
          {walking && <span className="flex items-center gap-1 text-xs font-bold text-amber-900"><Footprints size={13} className="animate-pulse" /> {t(lang, 'watchMarch')}</span>}
        </span>
        {watch.id > 0 && (
          <button onClick={onSkip} className="-my-1 flex shrink-0 items-center gap-1 rounded-lg bg-amber-900/15 px-3 py-2.5 text-xs font-bold active:scale-95">
            <FastForward size={14} /> {t(lang, 'watchSkip')}
          </button>
        )}
      </div>
      {!walking && <>
      <div className="mb-1 text-xs font-bold text-amber-900">
        {t(lang, `step_${step.phase}`)} · {CATEGORY_NAMES[q.category][lang]} · {DIFFICULTY_NAMES[q.difficulty][lang]}
      </div>
      <p className="text-[15px] font-bold leading-snug">{q.question}</p>
      <ul className="mt-2 grid grid-cols-2 gap-1.5 text-xs font-semibold">
        {q.options.map((o, k) => <li key={k} className="rounded-lg border border-amber-900/30 bg-amber-50/60 px-2 py-1.5"><b>{'ABCD'[k]}</b> {o}</li>)}
      </ul>
      <div role="status" className={`mt-2 flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-sm font-extrabold ${verdict ? VERDICT[verdict].style : 'bg-black/8'}`}>
        {verdict && Icon ? <><Icon size={16} className="shrink-0" /> {t(lang, `watch_${verdict}`)}</> : (
          <>
            {t(lang, 'watchThinking')}
            <span className="flex gap-1" aria-hidden>
              {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-900" style={{ animationDelay: `${d * 250}ms` }} />)}
            </span>
          </>
        )}
      </div>
      </>}
    </motion.section>
  );
}
