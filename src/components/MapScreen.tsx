import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useBoard } from '../multiplayer/board';
import { attackableRegions, inPlay, nearestOwnedNeighbor, pName } from '../utils/engine';
import { REALM_MAP } from '../data/realms';
import { getBanner } from '../data/banners';
import { thinkDelay } from '../utils/botAI';
import { conquestConfetti, grandConfetti } from '../utils/effects';
import type { FxEvent } from '../types';
import { FLIGHT, INTRO, lifeOf, plantAt, TRAVEL } from '../map3d/timing';
import { sfx } from '../utils/sound';
import { haptic, useBack } from '../utils/native';
import { GameMap } from './GameMap';
import { TopBar } from './TopBar';
import { RegionActionPanel } from './RegionActionPanel';
import { DuelModal } from './DuelModal';
import { RivalWatch } from './RivalWatch';
import { perkText } from './Council';
import { t } from '../utils/i18n';

/** Harita ekranı: gerçekçi harita + taktik sefer önizlemesi + Orta Çağ sesleri + düello. */
export function MapScreen() {
  const { game, lang, duel, watch, fx, botAct, endWatch, clearFx, realmNotice, clearRealmNotice, goMenu, myId, online, link } = useBoard();
  const [focus, setFocus] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hurry, setHurry] = useState(false); // "Hızlı geç": sıra bana gelene dek rakiplerin soruları oynatılmaz

  // Geri tuşu: düelloda kaçış yok; önce seçim kalkar, sonra menüye dönülür (maç kayıtlı)
  useBack(true, () => {
    if (duel) return;
    if (selected) setSelected(null);
    else goMenu();
  });

  const me = game?.players.find((p) => p.id === myId);
  const myTurn = !!game && game.phase === 'play' && game.players[game.currentPlayer].id === myId && !duel;
  const attackable = useMemo(
    () => (game && myTurn ? attackableRegions(game, myId) : []),
    [game, myTurn, myId],
  );

  const dimmed = useMemo(() => {
    if (!game || !myTurn) return null;
    const open = new Set(attackable);
    return new Set(Object.keys(game.regions).filter((id) => game.regions[id].owner !== myId && !open.has(id) && inPlay(game, id)));
  }, [game, myTurn, myId, attackable]);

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
    if (!march.fx.arrived) sfx.march();
    return () => { camped.current = marchKey; };
  }, [march]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownFx = march && (!fx || fx.kind === 'attack') ? march.fx : fx;

  // Seçili saldırılabilir hedef için canlı sefer önizleme oku
  const previewRoute = useMemo(() => {
    if (watch && game) {
      const rival = game.players.find((p) => p.id === watch.attackerId);
      return rival && watch.fromId !== watch.regionId ? { fromId: watch.fromId, toId: watch.regionId, color: getBanner(rival.bannerId).accent } : null;
    }
    if (!game || !myTurn || !selected || !attackable.includes(selected)) return null;
    const fromId = nearestOwnedNeighbor(game, myId, selected);
    if (!fromId) return null;
    return { fromId, toId: selected, color: '#ffd24a' };
  }, [game, myTurn, selected, attackable, watch?.id, watch?.regionId]);

  useEffect(() => { if (myTurn || duel) setHurry(false); }, [myTurn, !!duel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hurry && watch && watch.id > 0) endWatch(); }, [hurry, watch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Birlik yürürken ya da gülle uçarken soru bekler; süre, soru penceresi açılınca başlar
  const [seenFx, setSeenFx] = useState(fx?.id ?? 0);
  const intro = !!fx && fx.id !== seenFx && fx.kind in INTRO && !!duel && !duel.result && !duel.waiting && duel.choice == null;
  useEffect(() => {
    if (!intro) return;
    const id = setTimeout(() => setSeenFx(fx!.id), INTRO[fx!.kind]! * 1000);
    return () => clearTimeout(id);
  }, [intro, fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = game?.players[game.currentPlayer];
  // Kendi fethimin sancağı dikilirken sıradaki rakip bekler
  const celebrating = !!fx && plantAt(fx) >= 0 && fx.bannerId === me?.bannerId;
  useEffect(() => {
    if (!game || game.phase !== 'play' || duel || watch || celebrating || !cur?.isBot) return;
    const id = setTimeout(botAct, thinkDelay(cur.botLevel ?? 'medium', game.players.filter((p) => p.alive && p.isBot).length));
    return () => clearTimeout(id);
  }, [game?.currentPlayer, game?.round, game?.phase, !!duel, !!watch, celebrating]); // eslint-disable-line react-hooks/exhaustive-deps

  // Orta Çağ ses efektleri ve konfeti (Saldırı vs Savunma ayrı sesler)
  useEffect(() => {
    if (!fx || !game) return;
    const mine = fx.bannerId === me?.bannerId;
    const colors = fx.bannerId ? [getBanner(fx.bannerId).color, getBanner(fx.bannerId).accent, '#ffd24a'] : ['#ffd24a'];
    switch (fx.kind) {
      case 'attack':
        if (mine) sfx.march(); // Oyuncu saldırırken buton zaten attackCharge çalar
        else sfx.attackCharge(); // rakibin adım sesi, birliği yürürken çalınır
        break;
      case 'defend':
        haptic('warn');
        sfx.defendBrace(); // Rakip sana saldırınca kale uyarı çanı + kalkan kilitleme!
        break;
      case 'breach':
        // Ses ve titreşim, haritada güllenin çarptığı anda
        sfx.catapult();
        setTimeout(() => { haptic('heavy'); sfx.wallBreak(); }, FLIGHT * 1000);
        break;
      case 'capture':
        // Sancak yere saplandığı anda
        setTimeout(() => {
          sfx.plant();
          sfx.conquer();
          haptic('heavy');
          if (mine) { sfx.cheer(); conquestConfetti(colors); }
        }, plantAt(fx) * 1000);
        break;
      case 'capital':
        sfx.march();
        setTimeout(() => { haptic('heavy'); sfx.wallBreak(); if (mine) sfx.cheer(); }, TRAVEL * 1000);
        setTimeout(() => { sfx.plant(); haptic('heavy'); if (mine) grandConfetti(colors); }, plantAt(fx) * 1000);
        setTimeout(sfx.fanfare, plantAt(fx) * 1000 + 250);
        break;
      case 'build':
        if (!mine) sfx.build();
        break;
      case 'repel':
        // Zafer sesi yalnızca kendi savunmanda; başarısız saldırıda kılıç kalkana çarpar
        if (mine && game.regions[fx.regionId].owner === myId) sfx.defendSuccess();
        else sfx.sword();
        break;
    }
    const id = setTimeout(clearFx, lifeOf(fx.kind) * 1000);
    return () => clearTimeout(id);
  }, [fx?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Başkent seçilince ve düello başlayınca harita oraya gider; düello bitince yerinde kalır
  const myCapital = me?.capitalId ?? null;
  const picking = game?.phase === 'pickCapital';
  const home = getBanner(me?.bannerId ?? '').home;
  useEffect(() => {
    setFocus(myCapital ?? (picking ? home : null));
    if (picking) setSelected(home); // tarihî başkent önerilir; oyuncu başka yer seçebilir
  }, [myCapital, picking, home]);
  useEffect(() => {
    if (duel) setFocus(duel.regionId);
  }, [duel?.regionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Diyar tamamlanınca kısa kutlama
  useEffect(() => {
    if (!realmNotice) return;
    if (realmNotice.playerId === myId) sfx.fanfare();
    const id = setTimeout(clearRealmNotice, 5000);
    return () => clearTimeout(id);
  }, [realmNotice, clearRealmNotice]);

  if (!game) return null;
  const noticeRealm = realmNotice && REALM_MAP[realmNotice.realmId];

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      {online && link !== 'open' && <div role="status" className="bg-red-800 py-1 text-center text-xs font-bold text-white">{t(lang, 'mpReconnecting')}</div>}
      <div className="relative min-h-0 flex-1">
        <GameMap
          game={game}
          lang={lang}
          selectedId={selected}
          highlight={attackable}
          dimmed={dimmed}
          previewRoute={previewRoute}
          fx={shownFx}
          follow={!hurry}
          myTurn={myTurn}
          focusId={focus}
          myBannerId={me?.bannerId}
          onSelect={(id) => { if (id) sfx.click(); setSelected(id); }}
        />
        <AnimatePresence mode="wait">
          {game.log[0] && !realmNotice && (
            <motion.div key={game.log[0]} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-1/2 top-2 max-w-[92%] -translate-x-1/2 rounded-full border border-amber-700/60 bg-black/75 px-3 py-1 text-center text-[11px] font-semibold text-amber-100 shadow-lg">
              {game.log[0]}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {realmNotice && noticeRealm && (
            <motion.div key={realmNotice.realmId} role="status" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
              className="parchment pointer-events-none absolute inset-x-4 top-14 mx-auto max-w-sm rounded-xl border-2 border-amber-900 px-4 py-3 text-center font-bold shadow-2xl">
              {realmNotice.playerId === myId
                ? t(lang, 'realmDone', { m: noticeRealm.name[lang], p: perkText(lang, noticeRealm) })
                : t(lang, 'realmDoneRival', { a: pName(lang, game.players.find((p) => p.id === realmNotice.playerId)), m: noticeRealm.name[lang] })}
            </motion.div>
          )}
        </AnimatePresence>
        {watch && !duel && !(hurry && watch.id > 0) && <RivalWatch key={`${watch.id}-${watch.steps[0].question.question}`} watch={watch} arrivesAt={march?.arrivesAt ?? 0} onSkip={() => setHurry(true)} />}
      </div>
      <RegionActionPanel selectedId={selected} attackable={attackable} onDone={() => setSelected(null)} />
      {duel && !intro && <DuelModal />}
    </div>
  );
}
