import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Castle, Coins, Flame, Swords, Shield, Zap } from 'lucide-react';
import { useGame } from '../store/useGame';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { CATEGORY_NAMES, DIFFICULTY_NAMES, outcomeKey, t } from '../utils/i18n';
import { REWARDS } from '../utils/rules';
import type { DuelJoker } from '../types';
import { JOKER_ICONS } from './jokerIcons';
import { sfx } from '../utils/sound';
import { haptic } from '../utils/native';
import { BannerBadge } from './Banner';

const DIFF_STYLE = {
  easy: 'bg-emerald-600 text-white',
  medium: 'bg-amber-500 text-black',
  hard: 'bg-red-700 text-white',
} as const;

export function DuelModal() {
  const { duel, game, lang, answerDuel, closeDuel, playJoker } = useGame();
  const [elapsed, setElapsed] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const seconds = duel?.seconds ?? 0;
  const startRef = useRef(performance.now());
  const lastTick = useRef(-1);
  const answered = !!duel?.result;
  const qid = duel && `${duel.question.id}-${duel.stage}-${duel.used.includes('swap')}`;

  useEffect(() => {
    startRef.current = performance.now();
    lastTick.current = -1;
    setElapsed(0);
    setChoice(null);
  }, [qid]);

  useEffect(() => {
    if (!duel || answered) return;
    let raf = 0;
    const loop = () => {
      const e = performance.now() - startRef.current;
      if (e >= seconds * 1000) {
        setElapsed(seconds * 1000);
        sfx.wrong();
        answerDuel(null, seconds * 1000);
        return;
      }
      const secsLeft = Math.ceil(seconds - e / 1000);
      if (secsLeft <= 3 && secsLeft !== lastTick.current) { lastTick.current = secsLeft; sfx.tick(); }
      setElapsed(e);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [qid, answered, seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = duel?.result;
  const me = game?.players[0];
  const youAttack = duel?.attackerId === me?.id;
  const myWins = res ? (youAttack ? res.attackerWins : !res.attackerWins) : false;
  const myGold = res && me ? res.gold[me.id] ?? 0 : 0;

  // Sonuç sesleri: Saldırı zaferi vs Savunma zaferi vs Seri bonusu ayrı sesler!
  useEffect(() => {
    if (!res || !duel) return;
    const correct = choice === duel.question.correctIndex;
    haptic(correct ? 'correct' : 'wrong');
    if (correct) {
      if (!youAttack && myWins) sfx.defendSuccess();
      else sfx.correct();
      setTimeout(() => {
        if ((res.streakBonus ?? 0) > 0) sfx.streak();
        else sfx.gold();
      }, 320);
    } else {
      sfx.wrong();
    }
  }, [!!res]); // eslint-disable-line react-hooks/exhaustive-deps

  const attackerBanner = useMemo(() => duel && game ? getBanner(game.players.find((p) => p.id === duel.attackerId)!.bannerId) : null, [duel, game]);
  if (!duel || !game || !me || !attackerBanner) return null;

  const q = duel.question;
  const removed = duel.removed;
  const besieged = duel.stage > 1 ? 2 : 1;
  const defender = game.players.find((p) => p.id === duel.defenderId);
  const bot = game.players.find((p) => p.id === duel.botId);
  const pct = Math.max(0, 1 - elapsed / (seconds * 1000));
  const secs = Math.ceil(pct * seconds);
  const myPerk = getBanner(me.bannerId).perk;
  const defPerk = defender ? getBanner(defender.bannerId) : null;
  const barColor = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#fbbf24' : '#ef4444';

  const pick = (i: number) => {
    if (answered || removed.includes(i)) return;
    setChoice(i);
    answerDuel(i, performance.now() - startRef.current);
  };
  const joker = (kind: DuelJoker) => {
    if (playJoker(kind)) sfx.joker();
  };

  return (
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div
          initial={{ y: 80, scale: 0.9, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className={`parchment max-h-[100dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-4 p-3.5 pb-[max(env(safe-area-inset-bottom),0.9rem)] shadow-2xl sm:rounded-3xl ${youAttack ? 'border-red-900' : 'border-sky-900'}`}
        >
          {/* başlık */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BannerBadge bannerId={attackerBanner.id} size={30} />
              <motion.span animate={{ rotate: [0, -14, 14, 0], scale: [1, 1.3, 1] }} transition={{ duration: 0.6 }}>
                {youAttack ? <Swords size={20} className="text-red-800" /> : <Shield size={20} className="text-sky-900" />}
              </motion.span>
              {defender ? <BannerBadge bannerId={defender.bannerId} size={30} /> : <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-stone-500 text-white"><Shield size={16} /></span>}
            </div>
            <div className="min-w-0 text-right">
              <div className="font-display truncate text-sm font-extrabold">{REGION_MAP[duel.regionId]?.name[lang]}</div>
              <div className={`text-[11px] font-bold ${youAttack ? 'text-red-900' : 'text-sky-900'}`}>
                {youAttack ? t(lang, 'duelAttack') : t(lang, 'duelDefend')}
              </div>
            </div>
          </div>

          {duel.siege && (
            <div className="mb-2 flex items-center gap-2 rounded-lg bg-stone-800 px-3 py-1.5 text-sm font-bold text-amber-100">
              <Castle size={16} className="shrink-0" /> {t(lang, `${youAttack ? 'siegeStage' : 'siegeDefend'}${besieged}`)}
            </div>
          )}

          {/* rozetler */}
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-stone-800 px-2.5 py-1 text-amber-100">{CATEGORY_NAMES[q.category][lang]}</span>
            <span className={`rounded-full px-2.5 py-1 ${DIFF_STYLE[q.difficulty]}`}>{DIFFICULTY_NAMES[q.difficulty][lang]}</span>
            <span className="flex items-center gap-1 rounded-full bg-yellow-500 px-2.5 py-1 text-black"><Coins size={12} />{REWARDS[q.difficulty]}</span>
            {q.category === myPerk.category && <span className="rounded-full bg-emerald-800 px-2.5 py-1 text-white">{t(lang, 'perkExpert', { n: Math.round(myPerk.categoryBonus * 100) })}</span>}
            {defPerk?.perk.defenceSeconds && <span className="rounded-full bg-sky-900 px-2.5 py-1 text-white">{t(lang, 'perkRivalDefence', { a: defPerk.name[lang], n: defPerk.perk.defenceSeconds.toLocaleString(lang) })}</span>}
            <span className="ml-auto flex items-center gap-1 text-xs font-extrabold tabular-nums"><Zap size={13} className="text-amber-700" />{secs}s</span>
          </div>

          {/* geri sayım çubuğu */}
          <div className="mb-3 h-3 overflow-hidden rounded-full bg-black/25">
            <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: barColor, transition: 'background 0.3s' }} />
          </div>

          <p className="mb-3 min-h-[3.5rem] text-[17px] font-bold leading-snug">{q.question}</p>

          <div className="grid gap-2">
            {q.options.map((o, i) => {
              const isCorrect = answered && i === q.correctIndex;
              const isWrong = answered && choice === i && i !== q.correctIndex;
              const gone = removed.includes(i);
              return (
                <motion.button
                  key={i}
                  whileTap={{ scale: 0.96 }}
                  animate={isWrong ? { x: [0, -8, 8, -6, 6, 0] } : isCorrect ? { scale: [1, 1.04, 1] } : {}}
                  disabled={answered || gone}
                  onClick={() => pick(i)}
                  className={`flex min-h-[3rem] items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-[15px] font-semibold transition-colors
                    ${gone ? 'invisible' : ''}
                    ${isCorrect ? 'border-emerald-700 bg-emerald-400 text-emerald-950' : isWrong ? 'border-red-800 bg-red-400 text-red-950' : 'border-amber-900/50 bg-amber-50/70 active:bg-amber-200'}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-900 text-xs font-extrabold text-amber-100">{'ABCD'[i]}</span>
                  {o}
                </motion.button>
              );
            })}
          </div>

          {!answered && (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {(['fifty', 'time', 'swap', 'double'] as const).map((k) => {
                const Icon = JOKER_ICONS[k];
                const used = duel.used.includes(k);
                return (
                  <button key={k} onClick={() => joker(k)} disabled={used || me.jokers[k] <= 0} title={t(lang, `jokerInfo_${k}`)}
                    className={`relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-bold leading-tight text-white shadow active:scale-95 ${used ? 'bg-emerald-800' : 'bg-indigo-800 disabled:opacity-40'}`}>
                    <Icon size={18} /> {t(lang, `joker_${k}`)}
                    <span className="absolute -right-1 -top-1.5 rounded-full bg-amber-400 px-1.5 text-[11px] font-extrabold text-black">{me.jokers[k]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* sonuç */}
          {res && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl border-2 border-amber-900/60 bg-amber-100/80 p-3 text-center">
              <div className={`font-display text-xl font-extrabold ${myWins ? 'text-emerald-800' : 'text-red-800'}`}>
                {choice === null ? t(lang, 'timeUp') : choice === q.correctIndex ? t(lang, 'correct') : t(lang, 'wrong')}
              </div>
              <div className="text-sm font-semibold">{t(lang, outcomeKey(res.outcome))}</div>
              {bot && duel.botResult && (
                <div className="mt-1 text-xs opacity-75">
                  {duel.botResult.correct ? t(lang, 'oppCorrect', { name: getBanner(bot.bannerId).name[lang] }) : t(lang, 'oppWrong', { name: getBanner(bot.bannerId).name[lang] })}
                </div>
              )}
              {myGold > 0 && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} className="mt-1 flex items-center justify-center gap-2 font-extrabold text-yellow-700">
                  <span className="flex items-center gap-1"><Coins size={16} /> +{myGold} {t(lang, 'gold')}</span>
                  {(res.streakBonus ?? 0) > 0 && (
                    <span className="flex items-center gap-0.5 rounded-full bg-orange-600 px-2 py-0.5 text-[11px] text-white">
                      <Flame size={12} /> +{res.streakBonus}
                    </span>
                  )}
                </motion.div>
              )}
              {q.explanation && <div className="mt-1 text-xs italic opacity-80">{q.explanation}</div>}
              <button onClick={() => { sfx.click(); closeDuel(); }} className="mt-2.5 w-full rounded-xl bg-amber-900 py-3 font-bold text-amber-50 shadow active:scale-95">
                {t(lang, res.outcome === 'fortressBroken' ? 'nextStage' : 'proceed')}
              </button>
            </motion.div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
