import { useState } from 'react';
import { motion } from 'framer-motion';
import { Clapperboard, Coins, Gift, X } from 'lucide-react';
import { useGame } from '../store/useGame';
import { useAds, watchRewarded } from '../ads';
import { REWARDED_PER_MATCH } from '../ads/policy';
import { useBoard } from '../multiplayer/board';
import { REALMS, type Realm } from '../data/realms';
import { REALM_REGIONS, REGION_MAP } from '../data/regions';
import { getBanner } from '../data/banners';
import { expertCategory, fortCount, fortQuota, incomeOf, realmProgress, inPlay, vassalsIn } from '../utils/engine';
import { CHEST_PER_MATCH, EXTRA_TIME_PERK, FORTRESS_DISCOUNT, JOKERS, JOKER_EVERY, JOKER_PRICES, TIME_JOKER_SECONDS } from '../config/gameBalance';
import { sfx } from '../utils/sound';
import { useBack } from '../utils/native';
import { CATEGORY_NAMES, t } from '../utils/i18n';
import type { Banner, Exam, Lang } from '../types';
import { BannerBadge } from './Banner';
import { JOKER_ICONS } from './jokerIcons';

export function perkText(lang: Lang, r: Realm): string {
  const parts = [t(lang, 'perkGold', { n: r.gold })];
  if (r.joker) parts.push(t(lang, 'perkJoker', { n: JOKER_EVERY, j: t(lang, `joker_${r.joker}`) }));
  if (r.cheapFort) parts.push(t(lang, 'perkFort', { n: FORTRESS_DISCOUNT }));
  if (r.extraTime) parts.push(t(lang, 'perkTime', { n: EXTRA_TIME_PERK }));
  return parts.join(' · ');
}

/** Devletin uzmanlığı ve üstünlüğü, satır satır; `joins`: kaç fethe komşu bölge de katılır. */
export function statePerks(lang: Lang, { perk }: Banner, joins: number, exam?: Exam): string[] {
  const out = [t(lang, 'perkCategory', { c: CATEGORY_NAMES[expertCategory(perk, exam)][lang], n: Math.round(perk.categoryBonus * 100) })];
  if (perk.joker) out.push(t(lang, 'perkStart', { j: t(lang, `joker_${perk.joker}`), n: perk.jokerEvery! }));
  if (joins) out.push(t(lang, 'perkVassals', { n: joins }));
  if (perk.gold) out.push(t(lang, 'perkGold', { n: perk.gold }));
  if (perk.seconds) out.push(t(lang, 'perkTime', { n: perk.seconds }));
  if (perk.fortDiscount) out.push(t(lang, 'perkFort', { n: perk.fortDiscount }));
  if (perk.defenceSeconds) out.push(t(lang, 'perkDefence', { n: perk.defenceSeconds.toLocaleString(lang) }));
  return out;
}

/** Divan: diyar bonuslarının ilerlemesi ve joker pazarı. */
export function Council({ onClose }: { onClose: () => void }) {
  const { game, lang, planning, buyJoker, myId, online } = useBoard();
  const rewardJoker = useGame((s) => s.rewardJoker);
  const chest = useGame((s) => s.chest);
  const takeFromChest = useGame((s) => s.takeFromChest);
  const ads = useAds();
  const [tab, setTab] = useState<'realms' | 'market'>('realms');
  useBack(true, onClose);
  if (!game) return null;
  const me = game.players.find((p) => p.id === myId)!;
  const state = getBanner(me.bannerId);
  const canBuy = planning;
  const rows = REALMS.filter((r) => inPlay(game, REALM_REGIONS[r.id][0])).map((r) => ({ r, ...realmProgress(game, me.id, r.id) }))
    .sort((a, b) => b.owned / b.total - a.owned / a.total);

  // Ücretsiz joker yalnızca bota karşı maçta: arkadaş maçında iki taraf eşit kalsın
  const chestLeft = CHEST_PER_MATCH - (game.chestJokers ?? 0);
  const chestOpen = !online && planning && chestLeft > 0;
  const adsLeft = REWARDED_PER_MATCH - (game.adJokers ?? 0);
  const adOffer = ads.ready && !online && game.phase === 'play' && adsLeft > 0 && navigator.onLine;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center wide-safe bg-black/70 px-3 py-6 wide:py-2">
      <div role="dialog" aria-label={t(lang, 'council')} onClick={(e) => e.stopPropagation()}
        className="parchment flex max-h-full w-full max-w-md wide:max-w-3xl flex-col rounded-2xl border-4 border-amber-900 shadow-2xl">
        <div className="flex items-center gap-1.5 p-3 pb-2">
          {(['realms', 'market'] as const).map((k) => (
            <button key={k} onClick={() => { sfx.click(); setTab(k); }} aria-pressed={tab === k}
              className={`font-display rounded-lg px-3 py-1.5 text-base font-extrabold ${tab === k ? 'bg-amber-900 text-amber-50' : 'bg-amber-900/10'}`}>{t(lang, k)}</button>
          ))}
          <button onClick={() => { sfx.click(); onClose(); }} aria-label={t(lang, 'close')} className="ml-auto rounded-full bg-amber-900/15 p-2 active:scale-90"><X size={16} /></button>
        </div>
        <div className="flex gap-4 px-4 pb-2 text-xs font-bold">
          <span className="flex items-center gap-1"><Coins size={13} /> {me.gold}</span>
          <span>{t(lang, 'incomePerTurn', { n: incomeOf(game, me.id) })}</span>
          <span>{t(lang, 'fortUse', { n: fortCount(game, me.id), m: fortQuota(game, me.id) })}</span>
        </div>

        <div className="flex items-center gap-2 px-4 pb-2">
          <BannerBadge bannerId={state.id} size={30} />
          <p className="text-xs font-semibold"><b>{state.perk.name[lang]}:</b> {statePerks(lang, state, vassalsIn(game, me), game.exam).join(' · ')}</p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-amber-900/25 p-3">
          {tab === 'realms' ? (
            <ul className="space-y-2 wide:grid wide:grid-cols-2 wide:gap-2 wide:space-y-0">
              {rows.map(({ r, owned, total }) => (
                <li key={r.id} className={`rounded-xl p-2.5 ${owned === total ? 'bg-emerald-800 text-emerald-50' : 'bg-black/8'}`}>
                  <div className="flex justify-between text-sm font-extrabold"><span>{r.name[lang]}</span><span className="tabular-nums">{owned}/{total}</span></div>
                  <div className="my-1 h-1.5 overflow-hidden rounded-full bg-black/15">
                    <div className={`h-full ${owned === total ? 'bg-emerald-300' : 'bg-amber-800'}`} style={{ width: `${(owned / total) * 100}%` }} />
                  </div>
                  <div className="text-xs font-semibold">{perkText(lang, r)}</div>
                  <div className="mt-0.5 text-[11px] opacity-75">
                    {REALM_REGIONS[r.id].map((id) => REGION_MAP[id].name[lang]).join(', ')}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-2 wide:grid wide:grid-cols-2 wide:gap-2 wide:space-y-0">
              {JOKERS.map((k) => {
                const Icon = JOKER_ICONS[k];
                return (
                  <li key={k} className="flex items-center gap-3 rounded-xl bg-black/8 p-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-900 text-white"><Icon size={20} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold">{t(lang, `joker_${k}`)} <span className="opacity-60">×{me.jokers[k]}</span></div>
                      <div className="text-xs">{t(lang, `jokerInfo_${k}`, { n: TIME_JOKER_SECONDS })}</div>
                      {chestOpen && k !== 'catapult' && chest[k] > 0 && (
                        <button onClick={() => { if (takeFromChest(k)) sfx.joker(); }}
                          className="mr-1.5 mt-1 inline-flex items-center gap-1 rounded-lg bg-indigo-900 px-2 py-1.5 text-[11px] font-bold text-amber-100 active:scale-95">
                          <Gift size={12} /> {t(lang, 'chestTake', { n: chest[k] })}
                        </button>
                      )}
                      {adOffer && k !== 'catapult' && (
                        <button disabled={ads.busy} onClick={() => { sfx.click(); void watchRewarded().then((ok) => { if (ok) { rewardJoker(k); sfx.joker(); } }); }}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg border border-indigo-900/50 px-2 py-1 text-[11px] font-bold text-indigo-900 disabled:opacity-40 active:scale-95">
                          <Clapperboard size={12} /> {t(lang, 'adJoker', { n: adsLeft })}
                        </button>
                      )}
                    </div>
                    <button disabled={!canBuy || me.gold < JOKER_PRICES[k]} onClick={() => { if (buyJoker(k)) sfx.gold(); }}
                      aria-label={`${t(lang, 'buy')}: ${t(lang, `joker_${k}`)}`}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 py-2 text-sm font-extrabold text-black disabled:opacity-40 active:scale-95">
                      <Coins size={14} /> {JOKER_PRICES[k]}
                    </button>
                  </li>
                );
              })}
              {!canBuy && <li className="text-center text-xs font-semibold opacity-75">{t(lang, 'marketClosed')}</li>}
            </ul>
          )}
        </div>
      </div>
    </motion.div>
  );
}
