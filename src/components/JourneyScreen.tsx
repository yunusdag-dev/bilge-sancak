import { useEffect, useRef } from 'react';
import { ArrowLeft, Lock, Play, RotateCcw, Star, Swords } from 'lucide-react';
import { keptGame, useGamePick } from '../store/useGame';
import { BANNERS, getBanner } from '../data/banners';
import { CHAPTERS } from '../data/journey';
import { EXAMS } from '../data/questions/exam';
import { JOURNEY_LEVELS } from '../config/gameBalance';
import type { Exam } from '../types';
import { isUnlocked } from '../utils/journey';
import { CATEGORY_NAMES, DIFFICULTY_NAMES, EXAM_NAMES, t } from '../utils/i18n';
import { sfx } from '../utils/sound';
import { useBack } from '../utils/native';
import { BannerFlag } from './Banner';
import { Seg } from './Seg';

export function Stars({ n, size = 16, label }: { n: number; size?: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex gap-0.5">
      {[1, 2, 3].map((i) => <Star key={i} size={size} className={i <= n ? 'text-amber-500' : 'text-stone-500/50'} fill={i <= n ? 'currentColor' : 'none'} />)}
    </span>
  );
}

/** Fetih Yolculuğu: sırayla açılan bölümler. */
export function JourneyScreen() {
  const s = useGamePick('lang', 'journey', 'goMenu', 'setJourneyBanner', 'setJourneyExam', 'startChapter', 'resumeGame', 'game', 'duel', 'parked');
  const { lang, journey, goMenu, setJourneyBanner, setJourneyExam, startChapter, resumeGame } = s;
  useBack(true, goMenu);
  const kept = keptGame(s, 'journey');
  // Sıradaki bölüm: yarım kalan, yoksa açık olup henüz geçilmeyen
  const current = kept?.chapter ?? CHAPTERS.find((c) => isUnlocked(journey, c.id) && !journey.stars[c.id])?.id;
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => { here.current?.scrollIntoView({ block: 'center' }); }, []);
  const total = Object.values(journey.stars).reduce((a, b) => a + b, 0);

  return (
    <div className="sea flex h-full flex-col">
      <header className="flex items-center gap-3 wide-safe px-4 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <button onClick={() => { sfx.click(); goMenu(); }} aria-label={t(lang, 'back')} className="rounded-full bg-black/50 p-2.5 text-amber-100 active:scale-90"><ArrowLeft size={18} /></button>
        <h1 className="font-display min-w-0 flex-1 text-xl font-extrabold text-amber-200">{t(lang, 'journey')}</h1>
        <span className="flex items-center gap-1 text-sm font-bold text-amber-200"><Star size={15} fill="currentColor" /> {total}/{CHAPTERS.length * 3}</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col wide-safe wide:flex-row wide:gap-4">
      {/* Listeyle kaymaz: hangi soruların geleceği bölüme girmeden hep görünür */}
      <div className="px-4 pb-3 wide:w-72 wide:shrink-0 wide:px-0">
        <div className="parchment mx-auto max-w-md rounded-xl border-2 border-amber-900 px-3 pb-2.5 pt-2">
          <Seg label={t(lang, 'questionKind')} value={journey.exam ?? 'general'} onChange={(v) => setJourneyExam(v === 'general' ? null : v as Exam)}
            items={[['general', t(lang, 'kindGeneral')], ...EXAMS.map((e) => [e, EXAM_NAMES[e]])]} />
          <p role="status" className="mt-1.5 text-xs font-semibold opacity-80">{journey.exam ? <>{t(lang, `exam_${journey.exam}`)}. {t(lang, 'examNote')}</> : t(lang, 'journeyGeneral')}</p>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] wide:px-0">
        <div className="mx-auto max-w-md wide:max-w-none">
          <div className="mb-1 text-xs font-bold text-amber-100/80">{t(lang, 'banner')}</div>
          <div className="mb-4 grid grid-cols-6 gap-1">
            {BANNERS.map((b) => (
              <button key={b.id} onClick={() => { sfx.click(); setJourneyBanner(b.id); }} aria-pressed={journey.bannerId === b.id} aria-label={b.name[lang]}
                className={`flex flex-col items-center rounded-lg border-2 py-1 active:scale-95 ${journey.bannerId === b.id ? 'border-amber-300 bg-amber-200/20' : 'border-transparent opacity-65'}`}>
                <BannerFlag bannerId={b.id} width={40} />
                <span className="mt-0.5 text-[10px] font-bold leading-tight text-amber-50">{b.short[lang]}</span>
              </button>
            ))}
          </div>

          <ol className="space-y-3">
            {CHAPTERS.map((c, i) => {
              const open = isUnlocked(journey, c.id);
              const stars = journey.stars[c.id] ?? 0;
              const level = JOURNEY_LEVELS[c.id];
              const paused = kept?.chapter === c.id ? kept : null;
              const fresh = level.categories.filter((k) => i > 0 && !JOURNEY_LEVELS[CHAPTERS[i - 1].id].categories.includes(k));
              return (
                <li key={c.id} ref={c.id === current ? here : undefined} aria-current={c.id === current ? 'step' : undefined}
                  className={`rounded-2xl border-2 p-3.5 ${open ? `parchment ${c.id === current ? 'border-amber-400 shadow-xl' : 'border-amber-900'}` : 'border-stone-600/60 bg-black/45 text-stone-300'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-extrabold leading-tight">{i + 1}. {c.name[lang]}</h2>
                    {open ? <Stars n={stars} size={18} label={t(lang, 'starsOf', { n: stars })} /> : <Lock size={18} aria-label={t(lang, 'locked')} />}
                  </div>
                  {open ? (
                    <>
                      <p className="mt-0.5 text-sm">{c.story[lang]}</p>
                      <p className="mt-1.5 text-xs font-semibold opacity-80">
                        {t(lang, 'chapterInfo', { n: level.bots, d: DIFFICULTY_NAMES[level.botLevel][lang], r: level.rounds })}
                        {!journey.exam && fresh.length > 0 && ` · ${t(lang, 'chapterNew', { c: fresh.map((k) => CATEGORY_NAMES[k][lang]).join(', ') })}`}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        {paused && (
                          <button onClick={() => { sfx.conquer(); resumeGame('journey'); }} className="flex flex-[2] items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-sm font-extrabold text-black active:scale-95">
                            <Play size={15} fill="currentColor" /> {t(lang, 'resumeRound', { n: paused.round, m: paused.maxRounds })}
                          </button>
                        )}
                        <button onClick={() => { sfx.conquer(); startChapter(c.id); }}
                          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold text-white active:scale-95 ${paused || stars ? 'bg-stone-600' : 'bg-red-800'}`}>
                          {paused || stars ? <RotateCcw size={15} /> : <Swords size={15} />} {t(lang, paused ? 'restart' : stars ? 'replay' : 'start')}
                        </button>
                      </div>
                      {paused && (paused.exam ?? null) !== journey.exam && (
                        <p className="mt-1.5 text-xs opacity-80">{t(lang, 'pausedKind', { k: paused.exam ? EXAM_NAMES[paused.exam] : t(lang, 'kindGeneral') })}</p>
                      )}
                      {paused && paused.players[0].bannerId !== journey.bannerId && (
                        <p className="mt-1.5 text-xs opacity-80">{t(lang, 'pausedAs', { a: getBanner(paused.players[0].bannerId).name[lang] })}</p>
                      )}
                    </>
                  ) : <p className="mt-0.5 text-xs">{t(lang, 'unlockHint', { c: CHAPTERS[i - 1].name[lang] })}</p>}
                </li>
              );
            })}
          </ol>
          <p className="mt-4 text-center text-xs text-amber-100/70">{t(lang, 'starInfo')}</p>
        </div>
      </div>
      </div>
    </div>
  );
}
