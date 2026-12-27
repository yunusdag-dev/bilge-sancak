import { Crown } from 'lucide-react';
import { getBanner } from '../data/banners';
import { t } from '../utils/i18n';
import type { Contest, GameState, Lang } from '../types';
import { BannerBadge } from './Banner';

/** Yarışın durumu: çok bilen üstte, eşitlikte hızlı olan. */
export function RaceRows({ game, contest, myId, lang }: { game: GameState; contest: Contest; myId: string; lang: Lang }) {
  const of = (id: string) => contest.score[id] ?? { correct: 0, ms: 0 };
  // Süre üstünlüğü olan savunan daha geç bitirip kazanmış olabilir: kazanan hep en üstte durur
  const ids = [...contest.ids].sort((a, b) => Number(b === contest.winnerId) - Number(a === contest.winnerId) || of(b).correct - of(a).correct || of(a).ms - of(b).ms);
  return (
    <ul className="grid gap-1">
      {ids.map((id) => {
        const p = game.players.find((x) => x.id === id)!;
        const won = contest.winnerId === id;
        return (
          <li key={id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-bold ${won ? 'bg-emerald-800 text-white' : 'bg-black/8'}`}>
            <BannerBadge bannerId={p.bannerId} size={22} />
            <span className="min-w-0 flex-1 truncate text-left">{id === myId ? t(lang, 'you') : getBanner(p.bannerId).short[lang]}</span>
            {won && <Crown size={14} className="shrink-0" />}
            <span className="shrink-0 text-xs tabular-nums">{t(lang, 'raceRow', { n: of(id).correct, s: (of(id).ms / 1000).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Kazananı belirleyen süreyse oyuncu bilsin. */
export const wonOnTime = ({ winnerId, ids, score }: Contest) => !!winnerId && ids.some((id) => id !== winnerId && score[id].correct === score[winnerId].correct);
