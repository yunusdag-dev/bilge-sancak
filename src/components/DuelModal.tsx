import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Castle, Check, Coins, Crown, DoorOpen, Flag, Flame, Hammer, Swords, Undo2, X } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { DIFFICULTY_NAMES, KIND_NAMES, outcomeKey, t, topicName } from '../utils/i18n';
import { ANSWER_SHOW, BENCH_PAY, DUEL_SCENE, NEXT_SECONDS, PHASE_PAY, RAID_GOLD, RESULT_SECONDS, REWARDS, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { duelWait } from '../utils/botAI';
import { expertCategory, frontRunner } from '../utils/engine';
import type { DuelJoker, GameState, Lang, Peer, SiegePhase, Tactic } from '../types';
import { BannerBadge } from './Banner';
import { JOKER_ICONS } from './jokerIcons';
import { sfx } from '../utils/sound';
import { startedAt } from '../utils/clock';
import { haptic } from '../utils/native';
import { coinFlight, goldenHit, shatter } from '../utils/effects';
import { canSwap, staged } from '../utils/round';
import { useMapSettings } from '../map3d/settings';
import { calm, DuelScene, sideways, type Act } from './DuelScene';
import { Countdown } from './Countdown';
import { WaitNote } from './WaitNote';
import { FieldPick, pickerName, TAP_GUARD_MS } from './FieldPick';
import { RaceRows, wonOnTime } from './RaceRows';

const DIFF_STYLE = {
  easy: 'bg-[#35621f] text-white',
  medium: 'bg-[#b8670a] text-white',
  hard: 'bg-[#8f1620] text-white',
} as const;

const PHASE_ICON = { contest: Swords, fort: Castle, breach: Hammer, keep: DoorOpen, storm: Flag } as const;
const TACTICS: { id: Tactic; icon: typeof Swords; style: string }[] = [
  { id: 'assault', icon: Swords, style: 'gilt-red' },
  { id: 'elite', icon: Crown, style: 'gilt-violet' },
  { id: 'raid', icon: Coins, style: 'gilt-gold' },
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
            className={`flex flex-1 items-center justify-center gap-1 ${done ? 'gilt gilt-s gilt-green py-1' : i === now ? 'gilt gilt-s py-1' : 'rounded-[0.6rem] border-[1.5px] border-[#8a5c22]/50 bg-[#7a4a1a]/10 py-1 text-[#5a3512]'}`}>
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
    <div className="gilt gilt-s gilt-red mb-2.5 px-2.5 py-1.5">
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

/** Soruyu benimle aynı anda cevaplayanlar: düşünen, cevaplayan ve sonunda kimin bildiği canlı görünür. */
function Peers({ peers, game, lang, told, openedAt }: { peers: Peer[]; game: GameState; lang: Lang; told: boolean; openedAt: number }) {
  // Botların cevabı kendi süresinde gelir
  const [, tick] = useState(0);
  useEffect(() => {
    if (told || !openedAt) return;
    const ids = peers.flatMap((p) => (p.ms ? [setTimeout(() => tick((n) => n + 1), Math.max(0, openedAt + p.ms - Date.now()) + 20)] : []));
    return () => ids.forEach(clearTimeout);
  }, [openedAt, told]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!peers.length) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#5a3512]">
      <span>{t(lang, told ? 'peersTold' : 'peersNow')}</span>
      {peers.map(({ id, knew, said, ms }) => {
        const done = said || (!!ms && Date.now() >= openedAt + ms);
        return (
          <span key={id} className={`flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 ${done && !told ? 'bg-[#c98a22]/35' : 'bg-[#7a4a1a]/12'}`}>
            <BannerBadge bannerId={game.players.find((p) => p.id === id)!.bannerId} size={18} />
            {told ? (knew ? <Check size={14} strokeWidth={3} className="text-[#2c5a14]" aria-label={t(lang, 'peerKnew')} /> : <X size={14} strokeWidth={3} className="text-[#8f1620]" aria-label={t(lang, 'peerMissed')} />)
              : done ? t(lang, 'peerSaid') : <span className="animate-pulse">{t(lang, 'peerThinks')}…</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Şıkların altında "Doğru!" kutusunun kapladığı yer (px, kartın alt boşluğuyla). */
const VERDICT_ROOM = 122;
/** Açıklanış adımı: kart iner, askerler çarpışır; bitince sonuç kartı gelir. */
const CUT = 1.5;

/** Kazanılan altın sıfırdan sayarak yükselir; yazıyı React değil doğrudan kendisi değiştirir. */
function CountUp({ to, wait }: { to: number; wait: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const from = performance.now() + wait;
    const loop = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - from) / 600));
      if (el.current) el.current.textContent = `+${Math.round(to * k)}`;
      if (k < 1) raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [to, wait]);
  return <span ref={el} className="tabular-nums" />;
}

export function DuelModal() {
  const { duel, game, lang, answerDuel, closeDuel, playJoker, retreat, myId, online } = useBoard();
  const seconds = duel?.seconds ?? 0;
  const choice = duel?.choice ?? null;
  const startRef = useRef(performance.now());
  const answered = !!duel?.result || !!duel?.waiting;
  const myMs = useRef(0);
  const answeredAt = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const qid = duel && `${duel.question.id}-${duel.stage}-${duel.used.includes('swap')}`;

  useEffect(() => {
    startRef.current = performance.now();
  }, [qid]);
  // Süre duvar saatiyle işler: uygulamadan çıkıp dönen oyuncunun sorusu beklemez
  const clock = `${myId}-${game?.volley?.seed ?? 0}-${game?.volley?.n ?? 0}-${qid}`;
  const openedAt = useMemo(() => (duel && !duel.result ? startedAt(clock) : 0), [clock]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bot da benimle aynı soruyu düşünür: sonuç, o da cevaplayana dek açıklanmaz (kayıttan dönünce beklenmez)
  const [told, setTold] = useState<string | null>(duel?.result ? qid : null);
  const rivalBot = duel?.botResult && game?.players.find((p) => p.id === duel.botId && p.isBot) ? duel.botResult : null;
  const contest = duel?.contest ?? null;
  // Soru herkese aynı anda soruldu: hepsi cevaplamadan kimsenin sonucu açılmaz
  const rivalMs = Math.max(rivalBot?.timeMs ?? 0, ...(duel?.peers ?? []).map((p) => p.ms ?? 0));
  const idle = !!duel?.idle; // savaşım yok, soruyu altın için cevaplıyorum
  useEffect(() => {
    if (!duel?.result || told === qid) return;
    // Rakip yoksa da renk dokunur dokunmaz yanmaz: önce kısa bir merak anı. Süre dolduysa ya da çekilindiyse beklenmez
    const wait = duel.result.outcome === 'retreated' ? 0 : rivalMs ? duelWait(myMs.current, rivalMs) : choice === null ? 0 : Math.max(0, ANSWER_SHOW.suspenseMs - (performance.now() - answeredAt.current));
    const id = setTimeout(() => setTold(qid), wait);
    return () => clearTimeout(id);
  }, [qid, !!duel?.result]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = told === qid ? duel?.result : null;
  // Açıklanış üç adımdır: 0 seçtiğim şık renklenir, 1 doğru şık yanar, 2 sonuç kartı ve düğmeler gelir
  const [show, setShow] = useState<{ qid: string | null; step: number }>({ qid: duel?.result ? qid : null, step: 2 });
  const step = show.qid === qid ? show.step : 0;
  const settled = !!res && step === 2;
  const shownAt = useRef(0);
  // Sahne: kim kazandı ve bu soru savaşı bitirdi mi? Yarışta kazanan son soruda belli olur
  const resumed = useRef(!!duel?.result);
  const out = contest ? contest.outcome : res?.outcome;
  const iWin = !res || !duel || idle ? false : contest ? (contest.winnerId === undefined ? choice === duel.question.correctIndex : contest.winnerId === myId) : (duel.attackerId === myId) === res.attackerWins;
  const over = !!res && !idle && (contest ? !!contest.winnerId : ['captured', 'capitalFell', 'failed', 'repelled'].includes(res.outcome));
  const stage = !!duel && !idle && staged(duel);
  const cut = stage && !!res && res.outcome !== 'retreated' && contest?.winnerId !== null && (over || sideways()) && !calm();
  const low = useMapSettings((s) => s.perf);
  useEffect(() => {
    if (!res || !duel || step === 2) return;
    shownAt.current = performance.now();
    if (res.outcome === 'retreated' && choice === null) return setShow({ qid, step: 2 });
    const right = choice === duel.question.correctIndex;
    const a = setTimeout(() => setShow({ qid, step: 1 }), right ? 0 : ANSWER_SHOW.truthMs);
    const b = setTimeout(() => setShow({ qid, step: cut ? CUT : 2 }), right ? ANSWER_SHOW.rightMs : ANSWER_SHOW.wrongMs);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [!!res, qid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (settled) shownAt.current = performance.now(); }, [settled]);
  useEffect(() => {
    if (step !== CUT) return;
    shownAt.current = performance.now();
    const id = setTimeout(() => setShow({ qid, step: 2 }), over ? DUEL_SCENE.finalMs : DUEL_SCENE.clashMs);
    return () => clearTimeout(id);
  }, [step === CUT]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Beklemek istemeyen ekrana dokunur. */
  const hurry = () => { if (res && step < 2 && performance.now() - shownAt.current > 450) setShow({ qid, step: step < CUT && cut ? CUT : 2 }); };
  // Cevap verilince kartın boyu sabitlenir: jokerler ve öteki şıklar kalkarken pencere yukarıdan daralmasın
  const [held, setHeld] = useState<{ qid: string | null; h: number }>({ qid: null, h: 0 });
  const options = useRef<HTMLDivElement>(null);
  const hold = () => {
    const h = card.current?.offsetHeight;
    if (!h) return;
    // "Doğru!" kutusu jokerlerden yüksekse yeri şimdiden, yavaşça açılır: sonuç anında şıklar kaymaz
    const below = card.current!.getBoundingClientRect().bottom - options.current!.getBoundingClientRect().bottom;
    setHeld({ qid: qid ?? null, h });
    requestAnimationFrame(() => requestAnimationFrame(() => setHeld({ qid: qid ?? null, h: h + Math.max(0, Math.ceil(VERDICT_ROOM - below)) })));
  };
  useEffect(() => {
    if (!res || !online) return;
    // Bağlantı o an kopuksa karar gitmez: gidene dek yinelenir
    let again = 0;
    const id = setTimeout(() => { closeDuel(); again = window.setInterval(() => closeDuel(), 2000); }, (duel?.attackerId === myId && res.outcome === 'breached' ? RESULT_SECONDS : NEXT_SECONDS) * 1000);
    return () => { clearTimeout(id); clearInterval(again); };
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
  const youAttack = idle ? false : contest ? duel?.defenderId !== me?.id : duel?.attackerId === me?.id;
  const myWins = res ? idle || (youAttack ? res.attackerWins : !res.attackerWins) : false;
  const myGold = res && me ? res.gold[me.id] ?? 0 : 0;
  const myBonus = res && me ? res.bonus?.[me.id] ?? 0 : 0;
  const streakBefore = useRef(0);
  if (me && duel && !duel.result) streakBefore.current = me.streak;

  const iRetreated = !!youAttack && res?.outcome === 'retreated';

  // Sonuç sesleri: Saldırı zaferi vs Savunma zaferi vs Seri bonusu ayrı sesler!
  useEffect(() => {
    let coins = 0;
    if (!res || !duel || iRetreated) return;
    const correct = choice === duel.question.correctIndex;
    haptic(correct ? 'correct' : 'wrong');
    const chosen = () => card.current?.querySelector('[data-mine]') ?? null;
    const frame = requestAnimationFrame(() => (correct ? goldenHit(chosen()) : shatter(chosen() ?? card.current, card.current)));
    if (correct) {
      if (!youAttack && myWins && !idle) sfx.defendSuccess();
      else sfx.correct();
      coins = window.setTimeout(() => {
        if (myBonus > 0) sfx.streak();
        else sfx.gold();
        coinFlight(chosen(), card.current?.querySelector('[data-gold]') ?? null);
      }, 320);
    } else {
      sfx.wrong();
    }
    return () => { cancelAnimationFrame(frame); window.clearTimeout(coins); };
  }, [!!res]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!duel || !game || !me) return null;

  const q = duel.question;
  const right = choice === q.correctIndex;
  const removed = duel.removed;
  const defender = game.players.find((p) => p.id === duel.defenderId);
  const bot = game.players.find((p) => p.id === duel.botId);
  const myPerk = getBanner(me.bannerId).perk;
  const attacker = game.players.find((p) => p.id === duel.attackerId)!;
  const defPerk = !idle && defender && defender.isBot === attacker.isBot ? getBanner(defender.bannerId) : null; // hız yalnızca denk taraflar arasında sayılır
  const capital = game.regions[duel.regionId].isCapital;

  const pick = (i: number) => {
    if (answered || removed.includes(i) || performance.now() - startRef.current < TAP_GUARD_MS) return;
    myMs.current = Math.max(0, Math.min(seconds * 1000, Date.now() - openedAt));
    answeredAt.current = performance.now();
    hold();
    sfx.click();
    haptic('pick');
    answerDuel(i, myMs.current);
  };
  const joker = (kind: DuelJoker) => {
    if (playJoker(kind)) { sfx.joker(); haptic('pick'); }
  };

  // Benim askerim hep soldadır. Yarışta karşımda bölgenin sahibi, yoksa sıradaki yarışçı; yarış bitince kazanan
  const foes = contest ? contest.ids.filter((id) => id !== me.id) : [];
  const foe = idle ? null : contest ? (res && contest.winnerId && contest.winnerId !== me.id ? contest.winnerId : foes.includes(duel.defenderId ?? '') ? duel.defenderId : foes[0]) : youAttack ? duel.defenderId : duel.attackerId;
  const foeBanner = game.players.find((p) => p.id === foe)?.bannerId;
  const attacks = (id: string | null | undefined) => (contest ? id !== duel.defenderId : id === duel.attackerId);
  const kind: Act['kind'] | null = !res ? null : res.outcome === 'retreated' ? 'leave' : contest?.winnerId === null ? null : over ? (step >= CUT ? 'final' : null) : !sideways() || step >= CUT ? 'clash' : null;
  const taken = out === 'captured' || out === 'capitalFell';
  const act: Act | null = stage && kind ? {
    key: `${qid}-${kind}`, kind, win: iWin, instant: resumed.current,
    text: t(lang, out === 'capitalFell' ? 'sceneCapital' : taken ? 'sceneTaken' : attacks(iWin ? me.id : foe) ? 'sceneWon' : 'sceneHeld'),
  } : null;

  const head = (
    <>
      {!foeBanner && (
        <div className="mb-2 flex items-center gap-2">
          <BannerBadge bannerId={me.bannerId} size={28} />
          <span className="font-display engraved min-w-0 flex-1 truncate text-lg font-extrabold leading-tight">{idle ? t(lang, 'idleTitle') : REGION_MAP[duel.regionId]?.name[lang]}</span>
          <span className="gilt gilt-s gilt-red flex shrink-0 items-center gap-1 px-2 py-0.5 text-[11px] font-bold">{idle ? <><Coins size={13} /> {t(lang, 'gold')}</> : <><Swords size={13} /> {t(lang, 'duelAttack')}</>}</span>
        </div>
      )}
      {idle ? <p className="mb-2 text-xs font-semibold">{t(lang, 'idleInfo')}</p> : contest ? <RaceSteps now={duel.stage} total={contest.total} lang={lang} /> : <SiegeSteps siege={duel.siege} capital={capital} keepDown={duel.phase !== 'keep' && game.regions[duel.regionId].shields === 1} phase={duel.phase} won={!!res?.attackerWins} lang={lang} />}
    </>
  );

  return (
    <AnimatePresence>
      <motion.div className={`fixed inset-0 z-50 flex wide-safe items-end justify-center ${foeBanner ? 'bg-[#0b0706]' : 'bg-gradient-to-t from-black/75 to-black/10'} wide:items-center`} onClick={foeBanner ? undefined : hurry} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {foeBanner && <DuelScene me={{ bannerId: me.bannerId, name: getBanner(me.bannerId).short[lang], role: `${t(lang, 'you')} · ${t(lang, attacks(me.id) ? 'sideAttack' : 'sideDefend')}` }}
          rival={{ bannerId: foeBanner, name: getBanner(foeBanner).short[lang], role: t(lang, attacks(foe) ? 'sideAttack' : 'sideDefend') }}
          others={foes.filter((id) => id !== foe).map((id) => game.players.find((p) => p.id === id)!.bannerId)}
          place={REGION_MAP[duel.regionId]?.name[lang] ?? ''} act={act} skip={settled} low={low} onTap={hurry} />}
        <motion.div
          ref={card}
          initial={{ y: 80, scale: 0.9, opacity: 0 }} animate={{ y: step === CUT ? window.innerHeight : 0, scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          onClick={hurry}
          style={held.qid === qid && held.h ? { minHeight: `min(${held.h}px, calc(100dvh - 3rem))`, transition: 'min-height 0.35s ease-out' } : undefined}
          className={`sheet framed relative max-h-[calc(100dvh_-_max(env(safe-area-inset-top),0.5rem))] w-full max-w-lg overflow-y-auto p-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] shadow-2xl wide:flex wide:max-h-[calc(100dvh_-_0.75rem)] wide:max-w-[min(66vw,46rem)] wide:gap-3.5 wide:overflow-hidden wide:p-2`}
        >
          {duel.pick ? <FieldPick key={qid} duel={duel} game={game} myId={me.id} lang={lang} head={head} clock={clock} /> : <>
          {/* Yan modda solda soru, sağda şıklar; dik modda alt alta */}
          <div className="wide:min-w-0 wide:flex-1 wide:overflow-y-auto">
          {head}

          {/* rozetler */}
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-[#2b190d] px-2.5 py-1 text-[#ffe3ad]">{game.exam ? `${KIND_NAMES[game.exam][lang]} · ` : ''}{topicName(lang, q)}</span>
            {(contest || duel.pickedBy) && <span className="rounded-full bg-amber-900 px-2.5 py-1 text-amber-50">{!duel.pickedBy ? t(lang, 'fieldGame') : duel.pickedBy === me.id ? t(lang, 'fieldMine') : t(lang, 'fieldBy', { a: pickerName(game, duel.pickedBy, lang) })}</span>}
            <span className={`rounded-full px-2.5 py-1 ${DIFF_STYLE[q.difficulty]}`}>{DIFFICULTY_NAMES[q.difficulty][lang]}</span>
            <span className="flex items-center gap-1 rounded-full bg-gradient-to-b from-[#ffe08a] to-[#c98a22] px-2.5 py-1 text-[#2c1500]"><Coins size={12} />{REWARDS[q.difficulty] * PHASE_PAY[duel.phase] * (idle ? BENCH_PAY : 1)}</span>
            {q.category === expertCategory(myPerk, game.exam) && <span className="rounded-full bg-[#2c5a14] px-2.5 py-1 text-white">{t(lang, 'perkExpert', { n: Math.round(myPerk.categoryBonus * 100) })}</span>}
            {youAttack && !contest && !game.chapter && frontRunner(game)?.id === me.id && <span className="rounded-full bg-orange-800 px-2.5 py-1 text-white">{t(lang, 'frontRunner')}</span>}
            {defPerk?.perk.defenceSeconds && <span className="rounded-full bg-sky-900 px-2.5 py-1 text-white">{t(lang, 'perkRivalDefence', { a: defPerk.name[lang], n: defPerk.perk.defenceSeconds.toLocaleString(lang) })}</span>}
          </div>

          {/* Kısa ekranda biten sayacın yeri karar düğmelerine kalır */}
          <div className={settled ? '[@media(max-height:680px)_and_(orientation:portrait)]:hidden' : ''}>
          <Countdown key={qid} start={openedAt} seconds={seconds} stopped={answered} onTimeUp={() => { hold(); myMs.current = seconds * 1000; answerDuel(null, myMs.current); }} />
          </div>

          <Peers peers={duel.peers ?? []} game={game} lang={lang} told={!!res} openedAt={openedAt} />
          <p className={`mb-3 text-[17px] ${settled ? '' : 'min-h-[3.5rem]'} font-bold leading-snug`}>{q.question}</p>
          </div>

          <div className="wide:-m-1.5 wide:min-w-0 wide:flex-[1.15] wide:overflow-y-auto wide:p-1.5">
          <div key={qid} ref={options}>
            <AnimatePresence initial={false}>
            {q.options.map((o, i) => {
              // Rakip cevaplamadan doğru şık gösterilmez; ben de cevapladıysam, savunurken bile, sonunda görürüm
              const isCorrect = !!res && i === q.correctIndex && (step > 0 || choice === i);
              const isWrong = !!res && choice === i && i !== q.correctIndex;
              const mineWaiting = !res && answered && choice === i;
              const gone = removed.includes(i);
              const other = !!res && !isCorrect && !isWrong;
              if (settled && other) return null; // yer sonuca kalsın: öteki şıklar yavaşça kapanır
              return (
                <motion.div key={i} exit={{ height: 0, opacity: 0, paddingBottom: 0 }} transition={{ duration: 0.3 }} className={`pb-2 wide:pb-1.5 ${other ? 'overflow-hidden' : ''}`}>
                <motion.button
                  data-mine={choice === i || undefined}
                  whileTap={answered ? undefined : { scale: 0.96 }}
                  animate={isWrong ? { x: [0, -8, 8, -6, 6, 0] } : isCorrect ? { scale: choice === i ? [1, 1.06, 1] : [1, 1.04, 1, 1.04, 1] } : mineWaiting ? { scale: [1, 1.02, 1] } : { scale: 1 }}
                  transition={mineWaiting ? { duration: 0.7, repeat: Infinity } : { duration: isCorrect && choice !== i ? 0.9 : 0.45 }}
                  disabled={gone}
                  aria-disabled={answered || undefined}
                  onClick={() => pick(i)}
                  className={`flex w-full min-h-[3rem] wide:min-h-[2.5rem] wide:py-1 wide:leading-tight items-center gap-2.5 px-2 py-1 text-left text-[15px] font-semibold
                    ${gone ? 'invisible' : ''}
                    slip ${mineWaiting ? 'slip-gold' : isCorrect ? `slip-green ${choice === i ? 'shadow-[0_0_18px_#f59e0b]' : ''}` : isWrong ? 'slip-red' : answered ? 'opacity-45' : 'active:brightness-110'}`}
                >
                  <span className="seal flex h-8 w-8 shrink-0 items-center justify-center font-display text-sm font-extrabold">{'ABCD'[i]}</span>
                  <span className="min-w-0 flex-1">{o}</span>
                  {isCorrect && choice !== i && <span className="shrink-0 rounded-full bg-[#2c5a14] px-2 py-0.5 text-[11px] font-extrabold text-white">{t(lang, 'rightAnswer')}</span>}
                  {isCorrect && <Check size={22} strokeWidth={3} className="shrink-0" />}
                  {isWrong && <X size={22} strokeWidth={3} className="shrink-0" />}
                </motion.button>
                </motion.div>
              );
            })}
            </AnimatePresence>
          </div>

          {!answered && (
            <div className="mt-1.5 grid grid-cols-4 gap-2 wide:mt-1">
              {(['fifty', 'time', 'swap', 'double'] as const).map((k) => {
                const Icon = JOKER_ICONS[k];
                const used = duel.used.includes(k);
                const locked = k === 'swap' && !canSwap(duel);
                return (
                  <button key={k} onClick={() => joker(k)} disabled={used || locked || me.jokers[k] <= 0} title={t(lang, `jokerInfo_${k}`, { n: TIME_JOKER_SECONDS })}
                    className={`relative flex flex-col items-center gilt gilt-s gap-1 px-1 py-2 wide:gap-0.5 wide:py-1.5 text-[11px] font-bold leading-tight ${used ? 'gilt-green' : ''}`}>
                    <Icon size={18} /> {t(lang, `joker_${k}`)}
                    <span className="absolute -right-1.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border border-[#5d380a] bg-gradient-to-b from-[#ffe9a0] to-[#c98a22] px-1 text-[11px] font-extrabold text-[#2c1500] [text-shadow:none]">{me.jokers[k]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!answered && youAttack && !contest && (
            <button onClick={() => { if (retreat()) sfx.click(); }} disabled={me.retreats <= 0}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border-[1.5px] border-[#8a5c22]/60 bg-[#7a4a1a]/10 px-3 py-2 text-left wide:mt-1.5 wide:py-1 wide:leading-tight active:scale-95 disabled:opacity-50">
              <Undo2 size={18} className="shrink-0" />
              <span className="shrink-0 text-sm font-extrabold">{t(lang, 'retreat')}</span>
              <span className="text-xs font-semibold">{me.retreats > 0 ? t(lang, 'retreatInfo', { n: me.retreats }) : t(lang, 'retreatNone')}</span>
            </button>
          )}

          {(duel.waiting || (duel.result && !res)) && (
            online && duel.waiting ? <div className="mt-3"><WaitNote idle={t(lang, 'answerOpening')} /></div> : <div role="status" className="mt-3 animate-pulse text-center text-sm font-bold">
              {duel.peers?.some((p) => !p.said && !p.ms) ? t(lang, 'mpWaitRival') : bot?.isBot && !contest ? t(lang, 'rivalThinking', { name: getBanner(bot.bannerId).name[lang] }) : bot || contest ? t(lang, 'mpWaitRival') : t(lang, 'answerOpening')}
            </div>
          )}

          {/* sonuç */}
          {res && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`mt-1 rounded-lg border-[1.5px] p-3 text-center wide:mt-0 wide:p-2 wide:leading-tight ${right && !iRetreated ? 'border-[#4c7a2a]/60 bg-[#5f9a35]/15' : 'border-[#8a5c22]/60 bg-[#7a4a1a]/10'}`}>
              <motion.div initial={{ scale: iRetreated ? 1 : 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                className={`font-display text-3xl font-extrabold leading-tight wide:text-2xl ${iRetreated ? 'text-stone-800' : right ? 'text-[#2c5a14]' : 'text-[#8f1620]'}`}>
                {iRetreated ? t(lang, 'retreatTitle') : choice === null ? t(lang, 'timeUp') : right ? t(lang, 'correct') : t(lang, 'wrong')}
              </motion.div>
              {right && myGold > 0 && (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-lg font-extrabold text-yellow-800 wide:text-base">
                  <span data-gold className="flex items-center gap-1"><Coins size={18} /> <CountUp to={myGold} wait={700} /> {t(lang, 'gold')}</span>
                  {streakBefore.current > 0 && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.3, 1] }} transition={{ delay: 0.5, duration: 0.4 }} className="flex items-center gap-1 rounded-full bg-orange-700 px-2.5 py-0.5 text-xs text-white">
                      <Flame size={13} /> {t(lang, 'streakNow', { n: streakBefore.current + 1 })}{myBonus > 0 && ` +${myBonus}`}
                    </motion.span>
                  )}
                </div>
              )}
              {settled && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={{ duration: 0.3 }} className="-mx-1.5 overflow-hidden px-1.5 pb-3">
              {contest && (
                <div className="mt-2 grid gap-1.5">
                  <RaceRows game={game} contest={contest} myId={me.id} lang={lang} />
                  {contest.winnerId !== undefined && (
                    <div className={`font-display text-lg font-extrabold ${contest.winnerId === me.id ? 'text-[#2c5a14]' : 'text-[#8f1620]'}`}>
                      {contest.winnerId === me.id ? t(lang, 'raceWon') : contest.winnerId ? t(lang, 'raceLost', { a: getBanner(game.players.find((p) => p.id === contest.winnerId)!.bannerId).name[lang] }) : t(lang, 'raceNone')}
                    </div>
                  )}
                  {contest.winnerId === me.id && <div className="text-sm font-semibold">{youAttack ? t(lang, outcomeKey(contest.outcome!)) : t(lang, 'raceKept')}</div>}
                  {wonOnTime(contest) && <div className="text-xs font-semibold">{t(lang, 'raceTie')}</div>}
                </div>
              )}
              {!contest && !idle && <div className="text-sm font-semibold">{!youAttack && res.outcome === 'retreated' ? t(lang, 'out_repelled') : t(lang, (duel.phase === 'storm' || duel.phase === 'keep') && !res.attackerWins && res.outcome !== 'retreated' ? (duel.stage > 1 ? 'breachKept' : 'breachLost') : res.outcome === 'shieldDown' && capital ? 'out_keepDown' : outcomeKey(res.outcome))}</div>}
              {!contest && !myWins && !iRetreated && right && <div className="mt-1 text-sm font-bold text-red-900">{t(lang, 'out_outpaced')}</div>}
              {bot && duel.botResult && (
                <div className="mt-1 text-xs opacity-75">
                  {duel.botResult.passed ? t(lang, 'oppRetreated', { name: getBanner(bot.bannerId).name[lang] }) : duel.botResult.correct ? t(lang, 'oppCorrect', { name: getBanner(bot.bannerId).name[lang] }) : t(lang, 'oppWrong', { name: getBanner(bot.bannerId).name[lang] })}
                </div>
              )}
              {q.explanation && <div className={game.exam ? 'mt-1.5 rounded-lg bg-amber-900/10 px-2 py-1.5 text-sm font-semibold' : 'mt-1 text-xs italic opacity-80'}>{q.explanation}</div>}
              {youAttack && res.outcome === 'breached' ? (
                <div className="mt-2.5 grid gap-2.5 pb-1.5 wide:mt-1.5 wide:gap-1">
                  {TACTICS.map(({ id, icon: Icon, style }) => (
                    <button key={id} onClick={() => close(id)}
                      className={`gilt flex items-center gap-3 px-3 py-1.5 wide:py-1 text-left ${style}`}>
                      <Icon size={20} className="shrink-0" />
                      <span>
                        <span className="block text-sm font-extrabold">{t(lang, `tac_${id}` as 'tac_raid')}</span>
                        <span className="block text-xs font-semibold opacity-90">{id === 'assault' && capital ? t(lang, 'tac_assault_capital', { n: game.regions[duel.regionId].shields }) : t(lang, `tac_${id}_info` as 'tac_raid_info', { n: RAID_GOLD })}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <button onClick={() => close()} className="gilt gilt-gold gilt-rivets mb-1.5 mt-2.5 w-full py-2.5 font-extrabold">
                  {t(lang, contest ? (contest.winnerId === undefined ? 'raceNext' : 'proceed') : youAttack && (res.outcome === 'fortressBroken' || (res.outcome === 'shieldDown' && capital)) ? 'nextStage' : 'proceed')}
                </button>
              )}
              </motion.div>}
            </motion.div>
          )}
          </div>
          </>}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
