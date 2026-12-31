import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useBoard } from '../multiplayer/board';
import { attackableRegions, inPlay, nearestOwnedNeighbor, pName, settleBlocks } from '../utils/engine';
import { REALM_MAP } from '../data/realms';
import { getBanner } from '../data/banners';
import { chooseBotCapital, thinkDelay } from '../utils/botAI';
import { CapitalChoice } from './CapitalChoice';
import { conquestConfetti, grandConfetti } from '../utils/effects';
import type { FxEvent } from '../types';
import { FLIGHT, INTRO, lifeOf, plantAt, TRAVEL, walks } from '../map3d/timing';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';
import { GameMap } from './GameMap';
import { TopBar } from './TopBar';
import { RegionActionPanel } from './RegionActionPanel';
import { DuelModal } from './DuelModal';
import { preloadDuel } from './DuelScene';
import { RivalWatch } from './RivalWatch';
import { perkText } from './Council';
import { t } from '../utils/i18n';
import { ORDER_SECONDS } from '../config/gameBalance';
import { RevealCard } from './RevealCard';
import { askLeave } from './LeaveDialog';
import { SayButton } from './Words';

/** Bu görüntü haritada kaç saniye tek başına oynasın? Kendi fethim sonuna dek, rakibinki sancak dikilene dek. */
const holdOf = (fx: FxEvent, mine: boolean) =>
  (fx.kind === 'attack' || fx.kind === 'defend' || fx.kind === 'march' ? 0 : plantAt(fx) < 0 ? 0.9 : mine ? lifeOf(fx.kind) - 0.1 : plantAt(fx) + 0.8);

/** Harita ekranı: gerçekçi harita + taktik sefer önizlemesi + Orta Çağ sesleri + düello. */
export function MapScreen() {
  const { game, lang, duel, watch: seen, scene, planning, late, stand, gated, arrive, timeUp, wake, fx, nextScene, clearFx, realmNotice, clearRealmNotice, goMenu, settleOthers, myId, online, link } = useBoard();
  const [focus, setFocus] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hurry, setHurry] = useState(false); // "Hızlı geç": sıra bana gelene dek rakiplerin soruları oynatılmaz

  // Geri tuşu: düelloda kaçış yok; önce seçim kalkar, sonra menüye dönülür (maç kayıtlı)
  useBack(true, () => {
    if (duel) { if (online) askLeave('online', goMenu); return; } // arkadaş maçında rakip bekleniyor olabilir: oyuncu ekranda hapsolmasın
    if (selected) setSelected(null);
    else askLeave(online ? 'online' : 'match', goMenu);
  });

  const select = useCallback((id: string | null) => { if (id) sfx.click(); setSelected(id); }, []);
  // Savaşın gecikmeli sesleri: ekran kapanırsa menüde çalmasınlar
  const timers = useRef(new Set<number>());
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.current.delete(id); fn(); }, ms);
    timers.current.add(id);
  };

  const me = game?.players.find((p) => p.id === myId);
  const myTurn = planning;

  // Önceki olayın görüntüsü bitmeden sıradaki sahne başlamaz
  const [played, setPlayed] = useState(0);
  const hold = fx ? holdOf(fx, fx.bannerId === me?.bannerId) : 0;
  const busy = !!fx && hold > 0 && played !== fx.id && !hurry;
  useEffect(() => {
    if (!fx || !hold) return;
    const id = setTimeout(() => setPlayed(fx.id), hold * 1000);
    return () => clearTimeout(id);
  }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const watch = busy ? null : seen;
  useEffect(() => { if (!busy && (scene?.kind === 'open' || scene?.kind === 'fx')) nextScene(); }, [busy, scene?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arkadaşlarımı sonsuza dek bekletmem: süre dolunca o tur pas geçilir, başkent kendiliğinden seçilir. Uygulama arkadayken de sayar.
  const [clock, setClock] = useState<number | null>(null);
  useEffect(() => {
    if (!late) return setClock(null);
    const from = Date.now();
    setClock(ORDER_SECONDS);
    const id = setInterval(() => {
      if (document.hidden) return; // süre dolduysa oyuncu dönünce işlenir
      const left = Math.max(0, ORDER_SECONDS - Math.floor(Math.max(0, Date.now() - from) / 1000));
      setClock(left);
      if (!left) timeUp();
    }, 1000);
    return () => clearInterval(id);
  }, [late]); // eslint-disable-line react-hooks/exhaustive-deps
  const attackable = useMemo(
    () => (game && myTurn ? attackableRegions(game, myId) : []),
    [game, myTurn, myId],
  );

  const dimmed = useMemo(() => {
    if (game?.phase === 'pickCapital' && (!online || game.players[game.currentPlayer].id === myId)) {
      const blocks = settleBlocks(game, game.players[game.currentPlayer].id); // başkent kurulamayan yer sönük görünür
      return new Set(Object.keys(blocks).filter((id) => blocks[id] && game.regions[id].owner === null && inPlay(game, id)));
    }
    if (!game || !myTurn) return null;
    const open = new Set(attackable);
    return new Set(Object.keys(game.regions).filter((id) => game.regions[id].owner !== myId && !open.has(id) && inPlay(game, id)));
  }, [game, myTurn, myId, online, attackable]);

  // Rakibin seferi: birlik hedefe yürür ve sorusu bitene dek orada bekler. Aynı kuşatmanın sonraki sorusunda baştan yürümez.
  const camped = useRef<string | null>(null);
  const marchKey = watch && game && !duel && !(hurry && watch.id > 0) && watch.fromId !== watch.regionId
    ? `${watch.attackerId}:${watch.fromId}>${watch.regionId}:${game.round}` : null;
  const march = useMemo(() => {
    const bannerId = game?.players.find((p) => p.id === watch?.attackerId)?.bannerId;
    if (!marchKey || !watch || !bannerId) return null;
    const arrived = camped.current === marchKey;
    const fx: FxEvent = { id: -performance.now(), kind: 'march', regionId: watch.regionId, fromId: watch.fromId, bannerId, arrived };
    return { fx, arrivesAt: arrived ? 0 : performance.now() + TRAVEL * 1000 };
  }, [marchKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!march) return;
    let id = 0;
    if (!march.fx.arrived) {
      sfx.march();
      id = window.setTimeout(() => sfx.skirmish(0.6), TRAVEL * 1000);
    }
    return () => { clearTimeout(id); camped.current = marchKey; };
  }, [march]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownFx = march && (!fx || fx.kind === 'attack') ? march.fx : fx;

  // Seçtiğim hedefin, izlenen seferin ya da açılan bütün emirlerin okları
  const [opened, setOpened] = useState(0);
  const routes = useMemo(() => {
    if (!game) return [];
    const line = (id: string, fromId: string | undefined, toId: string) => {
      const bannerId = game.players.find((p) => p.id === id)?.bannerId;
      return bannerId && fromId && fromId !== toId ? [{ fromId, toId, color: id === myId ? '#ffd24a' : getBanner(bannerId).color }] : [];
    };
    if (scene?.kind === 'reveal') return opened === scene.id ? scene.orders!.flatMap((o) => (o.order.type === 'attack' ? line(o.id, o.fromId, o.order.regionId) : [])) : [];
    if (watch) return line(watch.attackerId, watch.fromId, watch.regionId);
    return myTurn && selected && attackable.includes(selected) ? line(myId, nearestOwnedNeighbor(game, myId, selected) ?? undefined, selected) : [];
  }, [game, myTurn, selected, attackable, watch?.id, watch?.regionId, scene?.id, opened]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (myTurn || duel) setHurry(false); }, [myTurn, !!duel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hurry && watch && watch.id > 0) nextScene(); }, [hurry, watch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Birlik yürürken ya da gülle uçarken soru bekler; süre, soru penceresi açılınca başlar
  const [seenFx, setSeenFx] = useState(fx?.id ?? 0);
  const intro = !!fx && fx.id !== seenFx && fx.kind in INTRO && !!duel && !duel.result && !duel.waiting && duel.choice == null;
  useEffect(() => {
    if (!intro) return;
    const id = setTimeout(() => setSeenFx(fx!.id), INTRO[fx!.kind]! * 1000);
    return () => clearTimeout(id);
  }, [intro, fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arkadaş maçında soru iki telefonda birden açılır: hazır olduğumu bildirir, ötekini beklerim
  const coming = gated && !intro;
  useEffect(() => { if (coming) arrive(); }, [coming, duel?.question.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Orta Çağ ses efektleri ve konfeti (Saldırı vs Savunma ayrı sesler)
  useEffect(() => {
    if (!fx || !game) return;
    let clash = 0; // birlik hedefe varınca kılıçlar çarpışır
    const meet = () => { clash = window.setTimeout(() => { sfx.skirmish(); if (mine || fx.kind === 'defend') haptic('clash'); }, (walks(fx) ? TRAVEL : 0) * 1000); };
    const mine = fx.bannerId === me?.bannerId;
    const colors = fx.bannerId ? [getBanner(fx.bannerId).color, getBanner(fx.bannerId).accent, '#ffd24a'] : ['#ffd24a'];
    switch (fx.kind) {
      case 'attack':
        if (mine) { sfx.march(); haptic('march'); } // Oyuncu saldırırken buton zaten attackCharge çalar
        else sfx.attackCharge(); // rakibin adım sesi, birliği yürürken çalınır
        meet();
        break;
      case 'defend':
        haptic('warn');
        sfx.defendBrace(); // Rakip sana saldırınca kale uyarı çanı + kalkan kilitleme!
        meet();
        break;
      case 'breach':
        // Ses ve titreşim, haritada güllenin çarptığı anda
        sfx.catapult();
        later(() => { haptic('boom'); sfx.wallBreak(); }, FLIGHT * 1000);
        break;
      case 'capture':
        // Sancak yere saplandığı anda
        later(() => {
          sfx.plant();
          sfx.conquer();
          haptic('heavy');
          if (mine) { sfx.cheer(); conquestConfetti(colors); }
        }, plantAt(fx) * 1000);
        break;
      case 'capital':
        sfx.march();
        later(() => { haptic('boom'); sfx.downfall(); if (mine) sfx.cheer(); }, TRAVEL * 1000);
        later(() => { sfx.plant(); haptic('heavy'); if (mine) grandConfetti(colors); }, plantAt(fx) * 1000);
        later(sfx.fanfare, plantAt(fx) * 1000 + 250);
        break;
      case 'build':
        if (mine) haptic('build');
        else sfx.build();
        break;
      case 'repel':
        // Zafer sesi yalnızca kendi savunmanda; başarısız saldırıda kılıç kalkana çarpar
        if (mine && game.regions[fx.regionId].owner === myId) { sfx.defendSuccess(); haptic('clash'); }
        else sfx.skirmish();
        break;
    }
    const id = setTimeout(clearFx, lifeOf(fx.kind) * 1000);
    return () => { clearTimeout(id); clearTimeout(clash); };
  }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Başkent seçilince ve düello başlayınca harita oraya gider; düello bitince yerinde kalır
  const myCapital = me?.capitalId ?? null;
  const picking = game?.phase === 'pickCapital';
  const settler = picking ? (online ? myId : game!.players[game!.currentPlayer].id) : null;
  // Bota karşı maç başlamadan sorulur: başkentleri oyun mu belirlesin, oyuncu mu?
  const [choosing, setChoosing] = useState(false);
  useEffect(() => { if (game) preloadDuel([...game.players].sort((a, b) => Number(b === me) - Number(a === me)).map((p) => p.bannerId)); }, [!!game]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!picking) setChoosing(false); }, [picking]);
  const asking = picking && !online && !choosing && settler === myId;
  useEffect(() => {
    // Sırası gelenin en uygun başkenti önerilir; oyuncu başka yer seçebilir
    const seat = settler && game ? chooseBotCapital(game, game.players.find((p) => p.id === settler)!) : null;
    setFocus(seat ?? myCapital);
    if (seat) setSelected(seat);
  }, [myCapital, settler]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (duel) setFocus(duel.regionId);
  }, [duel?.regionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Diyar tamamlanınca kısa kutlama
  useEffect(() => {
    if (!realmNotice) return;
    if (realmNotice.playerId === myId) sfx.fanfare();
    const id = setTimeout(clearRealmNotice, 5000);
    return () => clearTimeout(id);
  }, [realmNotice, clearRealmNotice, myId]);

  if (!game) return null;
  const noticeRealm = realmNotice && REALM_MAP[realmNotice.realmId];

  return (
    <div className="flex h-full flex-col wide:grid wide:grid-cols-[minmax(0,1fr)_calc(var(--side)_+_env(safe-area-inset-right))] wide:grid-rows-[auto_minmax(0,1fr)]">
      <TopBar />
      {online && link !== 'open' && <div role="status" className={`bg-red-800 py-1 text-center text-xs font-bold text-white ${duel ? 'fixed inset-x-0 top-0 z-[60] pt-[max(env(safe-area-inset-top),0.25rem)]' : 'wide:z-20 wide:col-start-1 wide:row-start-1 wide:self-start'}`}>{t(lang, 'mpReconnecting')}</div>}
      <div className="relative min-h-0 flex-1 wide:col-start-1 wide:row-span-2 wide:row-start-1">
        <GameMap
          game={game}
          lang={lang}
          selectedId={selected}
          highlight={attackable}
          dimmed={dimmed}
          routes={routes}
          fx={shownFx}
          follow={!hurry}
          myTurn={myTurn}
          paused={!!duel && !intro}
          focusId={focus}
          myBannerId={me?.bannerId}
          onSelect={select}
        />
        <AnimatePresence mode="wait">
          {game.log[0] && !realmNotice && (
            <motion.div key={game.log[0]} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-1/2 top-2 max-w-[92%] -translate-x-1/2 plate px-3 py-1 text-center text-[11px] font-semibold text-[#ffe3ad] [--c:#3a2214] [--d:#1d1009]">
              {game.log[0]}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {realmNotice && noticeRealm && (
            <motion.div key={realmNotice.realmId} role="status" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
              className="sheet framed framed-s pointer-events-none absolute inset-x-4 top-14 mx-auto max-w-sm px-4 py-2 text-center font-bold shadow-2xl">
              {realmNotice.playerId === myId
                ? t(lang, 'realmDone', { m: noticeRealm.name[lang], p: perkText(lang, noticeRealm) })
                : t(lang, 'realmDoneRival', { a: pName(lang, game.players.find((p) => p.id === realmNotice.playerId)), m: noticeRealm.name[lang] })}
            </motion.div>
          )}
        </AnimatePresence>
        {stand && (
          <button type="button" disabled={stand === 'over'} onClick={() => { sfx.click(); wake(); }}
            className="gilt !absolute inset-x-4 top-20 z-10 mx-auto max-w-sm px-4 py-3 text-center text-sm font-bold">
            {t(lang, stand === 'back' ? 'botPlaysBack' : 'botPlaysOver')}
          </button>
        )}
        {online && game.phase !== 'ended' && <SayButton lang={lang} />}
        {scene?.kind === 'reveal' && (
          <RevealCard key={scene.id} game={game} orders={scene.orders!} lang={lang} myId={myId} onOpen={() => setOpened(scene.id)} onDone={nextScene}
            thinkMs={online ? 0 : thinkDelay(game.players.find((p) => p.isBot)?.botLevel ?? 'medium')} />
        )}
        {watch && !duel && !(hurry && watch.id > 0) && <RivalWatch key={`${watch.id}-${watch.steps[0]?.question.question ?? watch.regionId}`} watch={watch} arrivesAt={march?.arrivesAt ?? 0} onSkip={() => setHurry(true)} />}
      </div>
      {asking && <CapitalChoice game={game} lang={lang} onAuto={settleOthers} onPick={() => setChoosing(true)} onBack={goMenu} />}
      <RegionActionPanel selectedId={selected} attackable={attackable} clock={clock} onDone={() => setSelected(null)} />
      {coming && <div role="status" className="pointer-events-none fixed inset-x-6 bottom-24 z-40 mx-auto max-w-sm animate-pulse plate px-4 py-2 text-center text-sm font-bold text-[#ffe3ad] [--c:#3a2214] [--d:#1d1009]">{t(lang, 'gateWait')}</div>}
      {duel && !intro && !gated && <DuelModal />}
    </div>
  );
}
