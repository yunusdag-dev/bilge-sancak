/**
 * İsteğe bağlı ödüllü reklam teklifleri. Yalnız bota karşı maçta ve Fetih Yolculuğu'nda; soru ekrandayken hiçbiri görünmez.
 * Ödül yalnız jokerdir: yıldız ya da sıralama puanı vermez. Reklam yoksa teklif de yoktur.
 */
import { useState } from 'react';
import { Clapperboard, Gift } from 'lucide-react';
import type { DuelJoker, GameState, Lang } from '../types';
import { useAds, watchRewarded } from '../ads';
import { REWARDED_PER_MATCH } from '../ads/policy';
import { DUEL_JOKERS } from '../config/gameBalance';
import { useGame, useGamePick } from '../store/useGame';
import { sfx } from '../utils/sound';
import { t } from '../utils/i18n';

function Offer({ lang, label, small, onEarned }: { lang: Lang; label: string; small?: boolean; onEarned: () => void }) {
  const busy = useAds((s) => s.busy);
  const [none, setNone] = useState(false);
  const watch = () => {
    sfx.click();
    setNone(false);
    void watchRewarded().then((ok) => { if (ok) { sfx.joker(); onEarned(); } else setNone(true); });
  };
  return (
    <div className={small ? 'mt-1.5' : 'w-full max-w-sm'}>
      <button disabled={busy} onClick={watch} className={`flex w-full items-center justify-center gap-2 gilt gilt-violet font-bold disabled:opacity-60 ${small ? 'gilt-s px-3 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'}`}>
        <Clapperboard size={small ? 14 : 18} className="shrink-0" /> {label}
      </button>
      {none && <p role="status" className="mt-1 text-center text-xs font-semibold text-amber-200">{t(lang, 'adNone')}</p>}
    </div>
  );
}

const canOffer = (ready: boolean) => ready && navigator.onLine;

/** Maç bitince: yolculukta kaybettiyse yardımla yeniden dene, öteki maçlarda sonraki maça hediye joker. `retry`: bölümü yeniden başlatır. */
export function EndOffer({ game, lang, retry }: { game: GameState; lang: Lang; retry: () => void }) {
  const ready = useAds((s) => s.ready);
  const { gift, earnGift } = useGamePick('gift', 'earnGift');
  const lost = !!game.chapter && game.winnerId !== 'p0';
  if (gift) return <p role="status" className="flex items-center justify-center gap-2 text-sm font-bold text-amber-200"><Gift size={16} /> {t(lang, 'giftReady', { j: t(lang, `joker_${gift}`) })}</p>;
  if (!canOffer(ready)) return null;
  return lost
    ? <Offer lang={lang} label={t(lang, 'adHelp')} onEarned={retry} />
    : <Offer lang={lang} label={t(lang, 'adGift')} onEarned={earnGift} />;
}

/** Düello jokerlerinin hepsi bitti mi? */
export const outOfJokers = (jokers: Record<DuelJoker, number>) => DUEL_JOKERS.every((k) => jokers[k] <= 0);

/** Saldırı emrinden önce: jokeri biten oyuncuya bir tane. */
export function JokerOffer({ game, lang }: { game: GameState; lang: Lang }) {
  const ready = useAds((s) => s.ready);
  const rewardJoker = useGame((s) => s.rewardJoker);
  const left = REWARDED_PER_MATCH - (game.adJokers ?? 0);
  if (!canOffer(ready) || left <= 0 || !outOfJokers(game.players[0].jokers)) return null;
  return <Offer small lang={lang} label={t(lang, 'adRefill', { n: left })} onEarned={() => rewardJoker('fifty')} />;
}
