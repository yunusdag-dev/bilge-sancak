import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Castle, Check, Coins, Crown, DoorOpen, Flag, Flame, Hammer, Swords, Shield, Undo2, Zap } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { DIFFICULTY_NAMES, EXAM_NAMES, outcomeKey, t, topicName } from '../utils/i18n';
import { PHASE_PAY, RAID_GOLD, RESULT_SECONDS, REWARDS, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { duelWait } from '../utils/botAI';
import { expertCategory, frontRunner } from '../utils/engine';
import type { DuelJoker, Lang, SiegePhase, Tactic } from '../types';
import { JOKER_ICONS } from './jokerIcons';
import { sfx } from '../utils/sound';
import { haptic } from '../utils/native';
import { goldenHit, shatter } from '../utils/effects';
import { canSwap } from '../utils/round';
import { BannerBadge } from './Banner';
import { RaceRows, wonOnTime } from './RaceRows';

const DIFF_STYLE = {
  easy: 'bg-emerald-600 text-white',
  medium: 'bg-amber-500 text-black',
  hard: 'bg-red-700 text-white',
} as const;

const PHASE_ICON = { contest: Swords, fort: Castle, breach: Hammer, keep: DoorOpen, storm: Flag } as const;
const TACTICS: { id: Tactic; icon: typeof Swords; style: string }[] = [
  { id: 'assault', icon: Swords, style: 'bg-red-800 text-white' },
  { id: 'elite', icon: Crown, style: 'bg-indigo-800 text-white' },
  { id: 'raid', icon: Coins, style: 'bg-amber-500 text-black' },
];

/** Kuşatma adımları: (kale) → gedik → (başkentte iç kale) → fetih. keepDown: iç kale önceki bir hamlede yıkılmıştı. */
function SiegeSteps({ siege, capital, keepDown, phase, won, lang }: { siege: boolean; capital: boolean; keepDown: boolean; phase: SiegePhase; won: boolean; lang: Lang }) {
  const steps: SiegePhase[] = [...(siege ? ['fort' as const] : []), 'breach', ...(capital ? ['keep' as const] : []), 'storm'];
  const now = steps.indexOf(phase);
  return (
    <ol className="mb-2 flex gap-1.5 text-xs font-bold">
      {steps.map((s, i) => {
        const done = i < now || (i === now && won) || (s === 'keep' && keepDown);
        const Icon = done ? Check : capital && s === 'storm' ? Crown : PHASE_ICON[s];
        return (
          <li key={s} aria-current={i === now ? 'step' : undefined}
            className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 ${done ? 'bg-emerald-700 text-white' : i === now ? 'bg-stone-800 text-amber-100' : 'bg-black/10 text-stone-700'}`}>
            <Icon size={14} className="shrink-0" /> {i + 1}. {t(lang, capital && s === 'storm' ? 'step_throne' : `step_${s}`)}
          </li>
        );
      })}
    </ol>
  );
}

/** Yarışın kaçıncı sorusu ve kuralı. */
function RaceSteps({ now, total, lang }: { now: number; total: number; lang: Lang }) {
  return (
    <div className="mb-2 rounded-lg bg-red-900 px-2.5 py-1.5 text-white">
      <div className="flex items-center justify-between text-sm font-extrabold">
        <span>{t(lang, 'raceTitle')}</span>
        <span className="flex items-center gap-1.5 text-xs">{t(lang, 'raceQ', { n: now, m: total })}
          <span className="flex gap-1" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < now ? 'bg-amber-300' : 'bg-white/30'}`} />)}</span>
        </span>
      </div>
      <div className="text-xs font-semibold">{t(lang, 'raceRule')}</div>
    </div>
  );
}

/**
 * Geri sayım. Çubuğu her karede React yerine doğrudan boyar: yalnızca GPU'nun taşıdığı bir
 * ölçekleme değişir, soru ekranı saniyede 60 kez yeniden kurulmaz (telefonda ısınma ve ses kesilmesi yapıyordu).
 */
function Countdown({ start, seconds, stopped, onTimeUp }: { start: React.RefObject<number>; seconds: number; stopped: boolean; onTimeUp: () => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(seconds);
  const timeUp = useRef(onTimeUp);
  timeUp.current = onTimeUp;

  useEffect(() => {
    if (stopped) return;
    let raf = 0;
    let last = -1;
    const loop = () => {
      const remain = Math.max(0, seconds - (performance.now() - start.current) / 1000);
      const pct = remain / seconds;
      if (bar.current) {
        bar.current.style.transform = `scaleX(${pct})`;
        bar.current.style.background = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#fbbf24' : '#ef4444';
      }
      const s = Math.ceil(remain);
      if (s !== last) {
        if (s > 0 && s <= 3) { sfx.tick(); haptic('tick'); }
        last = s;
        setLeft(s);
      }
      if (remain <= 0) return timeUp.current();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [start, seconds, stopped]);

  return (
    <div className="mb-3 flex items-center gap-2">
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-black/25">
        <div ref={bar} className="h-full origin-left rounded-full" />
      </div>
      <span className="flex w-10 items-center justify-end gap-1 text-xs font-extrabold tabular-nums"><Zap size={13} className="text-amber-700" />{left}s</span>
    </div>
  );
}

export function DuelModal() {
  const { duel, game, lang, answerDuel, closeDuel, playJoker, retreat, myId, online } = useBoard();
  const seconds = duel?.seconds ?? 0;
  const choice = duel?.choice ?? null;
  const startRef = useRef(performance.now());
  const answered = !!duel?.result || !!duel?.waiting;
  const myMs = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const qid = duel && `${duel.question.id}-${duel.stage}-${duel.used.includes('swap')}`;

  useEffect(() => {
    startRef.current = performance.now();
  }, [qid]);

  // Bot da benimle aynı soruyu düşünür: sonuç, o da cevaplayana dek açıklanmaz (kayıttan dönünce beklenmez)
  const [told, setTold] = useState<string | null>(duel?.result ? qid : null);
  const rivalBot = duel?.botResult && game?.players.find((p) => p.id === duel.botId && p.isBot) ? duel.botResult : null;
  const contest = duel?.contest ?? null;
  const rivalMs = contest ? Math.max(0, ...Object.values(contest.bots).map((a) => a.timeMs)) : rivalBot?.timeMs ?? 0;
  useEffect(() => {
    if (!duel?.result || told === qid) return;
    const id = setTimeout(() => setTold(qid), rivalMs && duel.result.outcome !== 'retreated' ? duelWait(myMs.current, rivalMs) : 0);
    return () => clearTimeout(id);
  }, [qid, !!duel?.result]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = told === qid ? duel?.result : null;
  const shownAt = useRef(0);
  useEffect(() => { if (res) shownAt.current = performance.now(); }, [!!res]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!res || !online) return;
    const id = setTimeout(() => closeDuel(), RESULT_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [!!res, qid]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Şıkka iki kez dokunan, yerine gelen düğmeye farkında olmadan basmasın. */
  const close = (tactic?: Tactic) => {
    if (performance.now() - shownAt.current < 450) return;
    if (tactic === 'raid') sfx.gold();
    else if (tactic) sfx.attackCharge();
    else sfx.click();
    closeDuel(tactic);
  };
  const me = game?.players.find((p) => p.id === myId);
  const youAttack = contest ? duel?.defenderId !== me?.id : duel?.attackerId === me?.id;
  const myWins = res ? (youAttack ? res.attackerWins : !res.attackerWins) : false;
  const myGold = res && me ? res.gold[me.id] ?? 0 : 0;
  const myBonus = res && me ? res.bonus?.[me.id] ?? 0 : 0;

  const iRetreated = !!youAttack && res?.outcome === 'retreated';

  // Sonuç sesleri: Saldırı zaferi vs Savunma zaferi vs Seri bonusu ayrı sesler!
  useEffect(() => {
    if (!res || !duel || iRetreated) return;
    const correct = choice === duel.question.correctIndex;
    haptic(correct ? 'correct' : 'wrong');
    // Sonuç yerleşince (öteki şıklar kalkınca) vurulan şıkkın yerinde
    const chosen = () => card.current?.querySelector('[data-mine]') ?? null;
    const frame = requestAnimationFrame(() => (correct ? goldenHit(chosen()) : shatter(chosen() ?? card.current, card.current)));
    if (correct) {
      if (!youAttack && myWins) sfx.defendSuccess();
      else sfx.correct();
      setTimeout(() => {
        if (myBonus > 0) sfx.streak();
        else sfx.gold();
      }, 320);
    } else {
      sfx.wrong();
    }
    return () => cancelAnimationFrame(frame);
  }, [!!res]); // eslint-disable-line react-hooks/exhaustive-deps

  const attackerBanner = useMemo(() => duel && game ? getBanner(game.players.find((p) => p.id === duel.attackerId)!.bannerId) : null, [duel, game]);
  if (!duel || !game || !me || !attackerBanner) return null;

  const q = duel.question;
  const removed = duel.removed;
  const defender = game.players.find((p) => p.id === duel.defenderId);
  const bot = game.players.find((p) => p.id === duel.botId);
  const myPerk = getBanner(me.bannerId).perk;
  const attacker = game.players.find((p) => p.id === duel.attackerId)!;
  const defPerk = defender && defender.isBot === attacker.isBot ? getBanner(defender.bannerId) : null; // hız yalnızca denk taraflar arasında sayılır
  const capital = game.regions[duel.regionId].isCapital;

  const pick = (i: number) => {
    if (answered || removed.includes(i)) return;
    myMs.current = Math.min(seconds * 1000, performance.now() - startRef.current);
    sfx.click();
    haptic('pick');
    answerDuel(i, myMs.current);
  };
  const joker = (kind: DuelJoker) => {
    if (playJoker(kind)) { sfx.joker(); haptic('pick'); }
  };

  return (
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-50 flex wide-safe items-end justify-center bg-black/80 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div
          ref={card}
          initial={{ y: 80, scale: 0.9, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          className={`parchment max-h-[calc(100dvh_-_max(env(safe-area-inset-top),0.5rem))] w-full max-w-lg overflow-y-auto rounded-t-3xl border-4 p-3.5 pb-[max(env(safe-area-inset-bottom),0.9rem)] shadow-2xl sm:rounded-3xl wide:flex wide:max-h-[calc(100dvh_-_0.75rem)] wide:max-w-4xl wide:gap-3.5 wide:overflow-hidden wide:rounded-2xl wide:p-3 ${youAttack ? 'border-red-900' : 'border-sky-900'}`}
        >
          {/* Yan modda solda soru, sağda şıklar; dik modda alt alta */}
          <div className="wide:min-w-0 wide:flex-1 wide:overflow-y-auto">
          {/* başlık */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BannerBadge bannerId={contest ? me.bannerId : attackerBanner.id} size={30} />
              <motion.span animate={{ rotate: [0, -14, 14, 0], scale: [1, 1.3, 1] }} transition={{ duration: 0.6 }}>
                {youAttack ? <Swords size={20} className="text-red-800" /> : <Shield size={20} className="text-sky-900" />}
              </motion.span>
              {contest ? contest.ids.filter((id) => id !== me.id).map((id) => <BannerBadge key={id} bannerId={game.players.find((p) => p.id === id)!.bannerId} size={30} />) : defender ? <BannerBadge bannerId={defender.bannerId} size={30} /> : <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-stone-500 text-white"><Shield size={16} /></span>}
            </div>
            <div className="min-w-0 text-right">
              <div className="font-display truncate text-sm font-extrabold">{REGION_MAP[duel.regionId]?.name[lang]}</div>
              <div className={`text-[11px] font-bold ${youAttack ? 'text-red-900' : 'text-sky-900'}`}>
                {youAttack ? t(lang, 'duelAttack') : t(lang, 'duelDefend')}
              </div>
            </div>
          </div>

          {contest ? <RaceSteps now={duel.stage} total={contest.total} lang={lang} /> : <SiegeSteps siege={duel.siege} capital={capital} keepDown={duel.phase !== 'keep' && game.regions[duel.regionId].shields === 1} phase={duel.phase} won={!!res?.attackerWins} lang={lang} />}

          {/* rozetler */}
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-stone-800 px-2.5 py-1 text-amber-100">{game.exam ? `${EXAM_NAMES[game.exam]} · ` : ''}{topicName(lang, q)}</span>
            <span className={`rounded-full px-2.5 py-1 ${DIFF_STYLE[q.difficulty]}`}>{DIFFICULTY_NAMES[q.difficulty][lang]}</span>
            <span className="flex items-center gap-1 rounded-full bg-yellow-500 px-2.5 py-1 text-black"><Coins size={12} />{REWARDS[q.difficulty] * PHASE_PAY[duel.phase]}</span>
            {q.category === expertCategory(myPerk, game.exam) && <span className="rounded-full bg-emerald-800 px-2.5 py-1 text-white">{t(lang, 'perkExpert', { n: Math.round(myPerk.categoryBonus * 100) })}</span>}
            {youAttack && !contest && !game.chapter && frontRunner(game)?.id === me.id && <span className="rounded-full bg-orange-800 px-2.5 py-1 text-white">{t(lang, 'frontRunner')}</span>}
            {defPerk?.perk.defenceSeconds && <span className="rounded-full bg-sky-900 px-2.5 py-1 text-white">{t(lang, 'perkRivalDefence', { a: defPerk.name[lang], n: defPerk.perk.defenceSeconds.toLocaleString(lang) })}</span>}
          </div>

          <Countdown key={qid} start={startRef} seconds={seconds} stopped={answered} onTimeUp={() => { myMs.current = seconds * 1000; answerDuel(null, myMs.current); }} />

          <p className={`mb-3 text-[17px] ${res ? '' : 'min-h-[3.5rem]'} font-bold leading-snug`}>{q.question}</p>
          </div>

          <div className="wide:-m-1.5 wide:min-w-0 wide:flex-[1.15] wide:overflow-y-auto wide:p-1.5">
          <div className="grid gap-2 wide:gap-1.5">
            {q.options.map((o, i) => {
              // Rakip cevaplamadan doğru şık gösterilmez; rakibin sırasında (savunurken) bilemediysem hiç gösterilmez
              const isCorrect = !!res && i === q.correctIndex && (youAttack || choice === i);
              const isWrong = !!res && choice === i && i !== q.correctIndex;
              const mineWaiting = !res && answered && choice === i;
              const gone = removed.includes(i);
              if (res && !isCorrect && !isWrong) return null; // sonuçta yer karar düğmelerine kalsın
              return (
                <motion.button
                  key={`${q.id}-${i}`}
                  data-mine={choice === i || undefined}
                  whileTap={{ scale: 0.96 }}
                  animate={isWrong ? { x: [0, -8, 8, -6, 6, 0] } : isCorrect ? { scale: [1, 1.04, 1] } : {}}
                  disabled={answered || gone}
                  onClick={() => pick(i)}
                  className={`flex min-h-[3rem] wide:min-h-[2.5rem] wide:py-1 wide:leading-tight items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-[15px] font-semibold transition-colors
                    ${gone ? 'invisible' : ''}
                    ${mineWaiting ? 'border-amber-900 bg-amber-300' : isCorrect ? 'border-emerald-700 bg-emerald-400 text-emerald-950' : isWrong ? 'border-red-800 bg-red-400 text-red-950' : 'border-amber-900/50 bg-amber-50/70 active:bg-amber-200'}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-900 text-xs font-extrabold text-amber-100">{'ABCD'[i]}</span>
                  {o}
                </motion.button>
              );
            })}
          </div>

          {!answered && (
            <div className="mt-3 grid grid-cols-4 gap-1.5 wide:mt-2">
              {(['fifty', 'time', 'swap', 'double'] as const).map((k) => {
                const Icon = JOKER_ICONS[k];
                const used = duel.used.includes(k);
                const locked = k === 'swap' && !canSwap(duel);
                return (
                  <button key={k} onClick={() => joker(k)} disabled={used || locked || me.jokers[k] <= 0} title={t(lang, `jokerInfo_${k}`, { n: TIME_JOKER_SECONDS })}
                    className={`relative flex flex-col items-center gap-1 rounded-xl px-1 py-2 wide:gap-0.5 wide:py-1.5 text-[11px] font-bold leading-tight text-white shadow active:scale-95 ${used ? 'bg-emerald-800' : 'bg-indigo-800 disabled:opacity-40'}`}>
                    <Icon size={18} /> {t(lang, `joker_${k}`)}
                    <span className="absolute -right-1 -top-1.5 rounded-full bg-amber-400 px-1.5 text-[11px] font-extrabold text-black">{me.jokers[k]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!answered && youAttack && !contest && (
            <button onClick={() => { if (retreat()) sfx.click(); }} disabled={me.retreats <= 0}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-900/50 px-3 py-2 text-left wide:mt-1.5 wide:py-1 wide:leading-tight active:scale-95 disabled:opacity-50">
              <Undo2 size={18} className="shrink-0" />
              <span className="shrink-0 text-sm font-extrabold">{t(lang, 'retreat')}</span>
              <span className="text-xs font-semibold">{me.retreats > 0 ? t(lang, 'retreatInfo', { n: me.retreats }) : t(lang, 'retreatNone')}</span>
            </button>
          )}

          {(duel.waiting || (duel.result && !res)) && (
            <div role="status" className="mt-3 animate-pulse text-center text-sm font-bold">
              {bot?.isBot && !contest ? t(lang, 'rivalThinking', { name: getBanner(bot.bannerId).name[lang] }) : t(lang, 'mpWaitRival')}
            </div>
          )}

          {/* sonuç */}
          {res && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-2xl border-2 border-amber-900/60 bg-amber-100/80 p-3 text-center wide:mt-1.5 wide:p-2 wide:leading-tight">
              <div className={`font-display text-xl font-extrabold ${iRetreated ? 'text-stone-800' : (contest ? choice === q.correctIndex : myWins) ? 'text-emerald-800' : 'text-red-800'}`}>
                {iRetreated ? t(lang, 'retreatTitle') : choice === null ? t(lang, 'timeUp') : choice === q.correctIndex ? t(lang, 'correct') : t(lang, 'wrong')}
              </div>
              {contest && (
                <div className="mt-2 grid gap-1.5">
                  <RaceRows game={game} contest={contest} myId={me.id} lang={lang} />
                  {contest.winnerId !== undefined && (
                    <div className={`font-display text-lg font-extrabold ${contest.winnerId === me.id ? 'text-emerald-800' : 'text-red-800'}`}>
                      {contest.winnerId === me.id ? t(lang, 'raceWon') : contest.winnerId ? t(lang, 'raceLost', { a: getBanner(game.players.find((p) => p.id === contest.winnerId)!.bannerId).name[lang] }) : t(lang, 'raceNone')}
                    </div>
                  )}
                  {contest.winnerId === me.id && <div className="text-sm font-semibold">{youAttack ? t(lang, outcomeKey(contest.outcome!)) : t(lang, 'raceKept')}</div>}
                  {wonOnTime(contest) && <div className="text-xs font-semibold">{t(lang, 'raceTie')}</div>}
                </div>
              )}
              {!contest && <div className="text-sm font-semibold">{!youAttack && res.outcome === 'retreated' ? t(lang, 'out_repelled') : t(lang, (duel.phase === 'storm' || duel.phase === 'keep') && !res.attackerWins && res.outcome !== 'retreated' ? (duel.stage > 1 ? 'breachKept' : 'breachLost') : res.outcome === 'shieldDown' && capital ? 'out_keepDown' : outcomeKey(res.outcome))}</div>}
              {!contest && !myWins && !iRetreated && choice === q.correctIndex && <div className="mt-1 text-sm font-bold text-red-900">{t(lang, 'out_outpaced')}</div>}
              {bot && duel.botResult && (
                <div className="mt-1 text-xs opacity-75">
                  {duel.botResult.passed ? t(lang, 'oppRetreated', { name: getBanner(bot.bannerId).name[lang] }) : duel.botResult.correct ? t(lang, 'oppCorrect', { name: getBanner(bot.bannerId).name[lang] }) : t(lang, 'oppWrong', { name: getBanner(bot.bannerId).name[lang] })}
                </div>
              )}
              {myGold > 0 && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} className="mt-1 flex items-center justify-center gap-2 font-extrabold text-yellow-700">
                  <span className="flex items-center gap-1"><Coins size={16} /> +{myGold} {t(lang, 'gold')}</span>
                  {myBonus > 0 && (
                    <span className="flex items-center gap-0.5 rounded-full bg-orange-600 px-2 py-0.5 text-[11px] text-white">
                      <Flame size={12} /> +{myBonus}
                    </span>
                  )}
                </motion.div>
              )}
              {q.explanation && (youAttack || choice === q.correctIndex) && <div className={game.exam ? 'mt-1.5 rounded-lg bg-amber-900/10 px-2 py-1.5 text-sm font-semibold' : 'mt-1 text-xs italic opacity-80'}>{q.explanation}</div>}
              {youAttack && res.outcome === 'breached' ? (
                <div className="mt-2.5 grid gap-1.5 wide:mt-1.5 wide:gap-1">
                  {TACTICS.map(({ id, icon: Icon, style }) => (
                    <button key={id} onClick={() => close(id)}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 wide:py-1 text-left shadow active:scale-95 ${style}`}>
                      <Icon size={20} className="shrink-0" />
                      <span>
                        <span className="block text-sm font-extrabold">{t(lang, `tac_${id}` as 'tac_raid')}</span>
                        <span className="block text-xs font-semibold opacity-90">{id === 'assault' && capital ? t(lang, 'tac_assault_capital', { n: game.regions[duel.regionId].shields }) : t(lang, `tac_${id}_info` as 'tac_raid_info', { n: RAID_GOLD })}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <button onClick={() => close()} className="mt-2.5 w-full rounded-xl bg-amber-900 py-3 font-bold text-amber-50 shadow active:scale-95">
                  {t(lang, contest ? (contest.winnerId === undefined ? 'raceNext' : 'proceed') : youAttack && (res.outcome === 'fortressBroken' || (res.outcome === 'shieldDown' && capital)) ? 'nextStage' : 'proceed')}
                </button>
              )}
            </motion.div>
          )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
