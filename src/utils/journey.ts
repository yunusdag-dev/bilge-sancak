/** Fetih Yolculuğu'nun kuralları: bölüm maçının kurulması, yıldızlar ve ilerleme. */
import type { GameState, Kind } from '../types';
import { BANNERS } from '../data/banners';
import { CHAPTERS, CHAPTER_MAP, type Chapter } from '../data/journey';
import { JOURNEY_LEVELS, STAR_LEAD } from '../config/gameBalance';
import { newMatchState, scoreOf } from './engine';
import { recall } from './seen';
import { KINDS } from '../data/questions/exam';

export interface Journey {
  bannerId: string;
  stars: Record<string, number>; // bölüm id -> en iyi yıldız; kaydı olan bölüm geçilmiştir
  exam: Kind | null; // yeni bölümlerin soru türü; null: genel. Yıldızlar iki türde ortaktır
}

export const newJourney = (): Journey => ({ bannerId: BANNERS[0].id, stars: {}, exam: null });

/** İlk bölüm açıktır; sonrakiler bir öncekini kazanınca açılır. */
export const isUnlocked = (j: Journey, id: string) => {
  const i = CHAPTERS.findIndex((c) => c.id === id);
  return i === 0 || (i > 0 && !!j.stars[CHAPTERS[i - 1].id]);
};
export const nextChapter = (id: string): Chapter | undefined => CHAPTERS[CHAPTERS.findIndex((c) => c.id === id) + 1];

/** Bozuk ya da eski kayıttan yalnızca geçerli olanı alır. */
export function readJourney(raw: unknown): Journey {
  const j = newJourney();
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Journey, unknown>>;
  if (BANNERS.some((b) => b.id === r.bannerId)) j.bannerId = r.bannerId as string;
  if (KINDS.includes(r.exam as Kind)) j.exam = r.exam as Kind;
  const stars = (r.stars && typeof r.stars === 'object' ? r.stars : {}) as Record<string, unknown>;
  for (const c of CHAPTERS) {
    const n = stars[c.id];
    if (!isUnlocked(j, c.id) || typeof n !== 'number' || !(n >= 1)) break; // arada boşluk olamaz
    j.stars[c.id] = Math.min(3, Math.floor(n));
  }
  return j;
}

/** Bölümün maçı. Başkentlerin yeri önerilir; oyuncu olduğu gibi başlar ya da değiştirir. seen: her modda sorulmuş olanlar (utils/seen.ts). */
export function newChapterGame(id: string, bannerId: string, seen: string[], exam: Kind | null = null): GameState {
  const chapter = CHAPTER_MAP[id]!;
  const level = JOURNEY_LEVELS[id];
  const g = newMatchState([bannerId], level.bots, level.botLevel, 'normal', chapter.rivals?.filter((b) => b !== bannerId));
  Object.assign(g, { chapter: id, maxRounds: level.rounds, usedQuestionIds: recall(seen, exam), ...(exam ? { exam } : {}) });
  for (const p of g.players) p.retreats = level.retreats;
  return g;
}

/** 0: kaybetti. Rakiplerin hepsi elendiyse üç yıldız. */
export function starsOf(g: GameState): number {
  if (g.phase !== 'ended' || g.winnerId !== 'p0') return 0;
  const best = Math.max(0, ...g.players.filter((p) => p.id !== 'p0' && p.alive).map((p) => scoreOf(g, p)));
  const lead = best ? scoreOf(g, g.players[0]) / best : Infinity;
  return lead >= STAR_LEAD[1] ? 3 : lead >= STAR_LEAD[0] ? 2 : 1;
}

/** Biten bölümü işler. Aynı maç iki kez işlense de sonuç değişmez; daha kötü sonuç eskisini silmez. */
export function recordChapter(j: Journey, g: GameState): Journey {
  if (!g.chapter || g.phase !== 'ended') return j;
  const n = starsOf(g);
  return n && isUnlocked(j, g.chapter) ? { ...j, stars: { ...j.stars, [g.chapter]: Math.max(n, j.stars[g.chapter] ?? 0) } } : j;
}
