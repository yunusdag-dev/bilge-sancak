import { motion } from 'framer-motion';
import { Bomb, Castle, Coins, Crown, Flag, Hammer, Shuffle, Swords, SkipForward, Shield, ArrowRight } from 'lucide-react';
import { useBoard } from '../multiplayer/board';
import { answersNeeded, attackBlock, attackCost, canBuild as mayBuild, fortCount, fortQuota, fortressCost, historicSeats, inPlay, isStrategic, nearestOwnedNeighbor, realmProgress, resting, settleBlocks, siegeRing } from '../utils/engine';
import { GREAT_CITIES, REALM_MAP } from '../data/realms';
import { perkText } from './Council';
import { REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { CAPITAL_ROOM, CAPITAL_SIEGE, FORT_QUOTA } from '../config/gameBalance';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

interface Props {
  selectedId: string | null;
  attackable: string[];
  clock: number | null; // arkadaşlarım bekliyor: emrim ya da başkentim için kalan saniye
  onDone: () => void;
}

const btn = 'flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold shadow-lg transition active:scale-95 wide:basis-auto wide:whitespace-nowrap wide:py-2.5 disabled:opacity-40 disabled:active:scale-100';

/** Alt panel: seçili bölgeye göre Başkent Yap ya da bu turun emri (saldırı, kale, pas). Emir verilince değişmez. */
export function RegionActionPanel({ selectedId, attackable, clock, onDone }: Props) {
  const { game, lang, pickCapital, settleOthers, order, planning, scene, duel, myId, online } = useBoard();
  if (!game || game.phase === 'ended') return null;

  const me = game.players.find((p) => p.id === myId)!;
  const myTurn = planning;
  // Bota karşı maçta rakiplerin başkentini de oyuncu yerleştirebilir: sırası gelen, benden başkası olabilir
  const settler = game.players[game.currentPlayer];
  const picking = game.phase === 'pickCapital' && (!online || settler.id === myId);
  const forRival = picking && settler.id !== myId;
  const region = selectedId ? REGION_MAP[selectedId] : null;
  const st = selectedId ? game.regions[selectedId] : null;
  const owner = st ? game.players.find((p) => p.id === st.owner) : null;
  const banner = owner ? getBanner(owner.bannerId) : null;
  const isMine = st?.owner === me.id;
  const canAttack = !!selectedId && myTurn && attackable.includes(selectedId);
  const cost = fortressCost(game, me.id);
  const canBuild = isMine && myTurn && mayBuild(game, me.id, selectedId!);
  const forts = { n: fortCount(game, me.id), m: fortQuota(game, me.id) };
  const fortFull = forts.n >= forts.m;
  const realm = region ? REALM_MAP[region.realm] : null;
  const progress = realm ? realmProgress(game, me.id, realm.id) : null;
  const block = selectedId && myTurn && !isMine ? attackBlock(game, me.id, selectedId) : null;
  const price = canAttack ? attackCost(game, me.id, selectedId!) : 0;
  const settleBlock = picking && selectedId ? settleBlocks(game, settler.id)[selectedId] : 'taken';
  const settles = settleBlock === null;
  const attackFrom = canAttack && selectedId ? nearestOwnedNeighbor(game, me.id, selectedId) : null;

  const waiting = !me.alive ? t(lang, 'spectate') : scene || duel ? t(lang, 'playing') : t(lang, game.battles ? 'waitOthers' : 'orderWait');

  return (
    <div className="z-10 border-t-2 border-amber-700/70 bg-gradient-to-t from-[#1b1410] to-[#2a1d14] px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-2.5 wide:col-start-2 wide:row-start-2 wide:min-h-0 wide:overflow-y-auto wide:border-l wide:border-t-0 wide:pb-0 wide:pr-[max(env(safe-area-inset-right),0.75rem)]">
      <div className="mx-auto max-w-2xl wide:flex wide:min-h-full wide:flex-col">
      {region && st ? (
        <motion.div key={selectedId} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-2.5 flex items-center justify-between gap-2 wide:mb-0 wide:items-start">
          <div className="min-w-0">
            <div className="font-display truncate text-lg font-extrabold leading-tight text-amber-100">{region.name[lang]}</div>
            <div className="text-xs font-semibold text-amber-200">
              {realm!.name[lang]} {progress!.owned}/{progress!.total} · {perkText(lang, realm!)}{GREAT_CITIES.has(region.id) && ` · ${t(lang, 'greatCity')}`}
            </div>
            <div className="flex items-center gap-1 truncate text-xs text-amber-200/80">
              {attackFrom && REGION_MAP[attackFrom] ? (
                <span className="flex items-center gap-1 text-amber-300">
                  {REGION_MAP[attackFrom].name[lang]} <ArrowRight size={12} /> {region.name[lang]}
                </span>
              ) : (
                <span>{owner ? banner!.name[lang] : picking && historicSeats(game, settler)[0] === region.id
                  ? t(lang, game.chapter ? 'chapterSeat' : 'historicCapital', { r: region.name[lang] }) : t(lang, 'neutral')}</span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs text-amber-100">
            <span className="flex items-center gap-1 rounded-md bg-black/40 px-2 py-1"><Shield size={13} /> {st.shields}</span>
            {st.hasFortress && <span className="flex items-center gap-1 rounded-md bg-black/40 px-2 py-1"><Castle size={13} /></span>}
            {st.isCapital && <span className="flex items-center gap-1 rounded-md bg-black/40 px-2 py-1"><Crown size={13} /></span>}
          </div>
        </motion.div>
      ) : (
        <div className="mb-2.5 text-center text-xs text-amber-200/70">
          {picking ? t(lang, forRival ? 'pickRival' : 'pickCapital', { a: getBanner(settler.bannerId).name[lang] }) : game.phase === 'pickCapital' ? t(lang, 'botTurn', { name: getBanner(game.players[game.currentPlayer].bannerId).name[lang] }) : myTurn ? t(lang, 'orderHint') : waiting}
        </div>
      )}

      {/* Yan modda düğmeler sütunun dibinde, başparmağın altında durur; açıklamalar üstte kalır */}
      <div className="flex gap-2 wide:sticky wide:bottom-0 wide:order-2 wide:mt-auto wide:flex-wrap wide:gap-1.5 wide:bg-[#1b1410] wide:pb-[max(env(safe-area-inset-bottom),0.75rem)] wide:pt-2">
        {picking && (
          <button className={`${btn} bg-amber-500 text-black`} disabled={!settles}
            onClick={() => { sfx.conquer(); onDone(); pickCapital(selectedId!, forRival); }}>
            <Crown size={18} className="shrink-0" /> {t(lang, forRival ? 'placeRivalBtn' : online ? 'pickCapitalBtn' : 'startHereBtn', { a: getBanner(settler.bannerId).short[lang] })}
          </button>
        )}
        {picking && !online && (
          <button className={`${btn} bg-stone-700 text-amber-100`} disabled={!forRival && !settles}
            onClick={() => { sfx.click(); onDone(); if (forRival) settleOthers(); else pickCapital(selectedId!, true); }}>
            {forRival ? <Shuffle size={16} className="shrink-0" /> : <Flag size={16} className="shrink-0" />} {t(lang, forRival ? 'settleOthers' : 'placeRivals')}
          </button>
        )}
        {!picking && canAttack && (
          <button className={`${btn} bg-gradient-to-b from-red-700 to-red-900 text-white border border-red-400/40`}
            onClick={() => { sfx.attackCharge(); if (order({ type: 'attack', regionId: selectedId! })) onDone(); }}>
            <Swords size={18} /> {t(lang, price ? 'orderSiege' : 'orderAttack')}{price > 0 && <> · <Coins size={14} />{price}</>}
          </button>
        )}
        {!picking && canAttack && st!.hasFortress && me.jokers.catapult > 0 && (
          <button className={`${btn} bg-indigo-800 text-white`}
            onClick={() => { sfx.catapult(); if (order({ type: 'attack', regionId: selectedId!, catapult: true })) onDone(); }}>
            <Bomb size={18} /> {t(lang, 'catapultBtn')} ×{me.jokers.catapult}
          </button>
        )}
        {isMine && myTurn && (
          <button className={`${btn} bg-amber-500 text-black`} disabled={!canBuild}
            onClick={() => { sfx.build(); if (order({ type: 'build', regionId: selectedId! })) onDone(); }}>
            <Hammer size={18} /> {st!.hasFortress ? t(lang, 'fortressBuilt') : <>{t(lang, 'buildFortress')} {forts.n}/{forts.m} · <Coins size={14} />{cost}</>}
          </button>
        )}
        {!picking && myTurn && (
          <button className={`${btn} max-w-[7rem] bg-stone-700 text-amber-100 wide:max-w-none`} onClick={() => { sfx.click(); if (order({ type: 'pass' })) onDone(); }}>
            <SkipForward size={16} /> {t(lang, 'pass')}
          </button>
        )}
      </div>
      {isMine && myTurn && !st!.hasFortress && fortFull && (
        <div className="mt-1.5 text-center text-xs text-amber-200 wide:text-left">{t(lang, 'fortFull', { ...forts, k: FORT_QUOTA.perRegions, x: FORT_QUOTA.max })}</div>
      )}
      {canBuild && isStrategic(game, me.id, selectedId!) && (
        <div className="mt-1.5 text-center text-xs text-amber-200 wide:text-left">{t(lang, 'fortStrategic')}</div>
      )}
      {isMine && myTurn && !st!.hasFortress && !fortFull && me.gold < cost && (
        <div className="mt-1.5 text-center text-[11px] text-red-300 wide:text-left">{t(lang, 'notEnoughGold')} ({me.gold}/{cost})</div>
      )}
      {block && (
        <div className="mt-1.5 text-center text-xs text-amber-200 wide:text-left">
          {!inPlay(game, selectedId!) ? t(lang, 'outOfChapter') : block === 'ring' ? t(lang, 'siegeRing', siegeRing(game, me.id, selectedId!))
            : block === 'gold' ? t(lang, 'siegeGold', { n: CAPITAL_SIEGE.cost, m: me.gold }) : t(lang, block === 'rest' ? 'armyRests' : 'cantReach')}
        </div>
      )}
      {selectedId && !myTurn && !picking && !scene && game.phase === 'play' && <div role="status" className="text-center text-xs font-semibold text-amber-200 wide:mt-1.5 wide:text-left">{waiting}</div>}
      {clock !== null && (myTurn || picking) && <div role="status" className="mt-1.5 text-center text-xs font-extrabold text-red-300 wide:text-left">{t(lang, picking ? 'capitalClock' : 'orderClock', { n: clock })}</div>}
      {!selectedId && myTurn && resting(game, me) && <div className="text-center text-xs text-amber-200 wide:mt-1.5 wide:text-left">{t(lang, 'armyRests')}</div>}
      {picking && selectedId && !settles && <div role="status" className="mt-1.5 text-center text-xs text-amber-200 wide:text-left">{t(lang, !inPlay(game, selectedId) ? 'outOfChapter' : settleBlock === 'room' ? 'capitalRoom' : settleBlock === 'taken' ? 'capitalTaken' : 'capitalClose', { n: CAPITAL_ROOM })}</div>}
      {canAttack && (
        <div className="mt-1.5 text-center text-xs text-amber-200 wide:text-left">
          {t(lang, st!.shields > 1 ? (st!.isCapital ? 'capitalInfo' : 'shieldInfo') : st!.breach === me.id ? 'breachOpen' : 'needAnswers', { n: answersNeeded(game, me.id, selectedId!) })}
        </div>
      )}
      </div>
    </div>
  );
}
