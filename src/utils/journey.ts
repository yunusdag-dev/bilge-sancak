/** Fetih Yolculuğu'nun kuralları: bölüm maçının kurulması, yıldızlar ve ilerleme. */
import type { GameState, Lang } from '../types';
import { BANNERS, getBanner } from '../data/banners';
import { CHAPTERS, CHAPTER_MAP, type Chapter } from '../data/journey';
import { JOURNEY_LEVELS, JOURNEY_SEEN_MAX, STAR_LEAD } from '../config/gameBalance';
import { newMatchState, scoreOf, setCapital } from './engine';
import { levelOf } from '../data/questions/journey';

export interface Journey {
  bannerId: string;
  stars: Record<string, number>; // bölüm id -> en iyi yıldız; kaydı olan bölüm geçilmiştir
  seen: string[]; // son sorulan sorular
}

export const newJourney = (): Journey => ({ bannerId: BANNERS[0].id, stars: {}, seen: [] });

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
  const stars = (r.stars && typeof r.stars === 'object' ? r.stars : {}) as Record<string, unknown>;
  for (const c of CHAPTERS) {
    const n = stars[c.id];
    if (!isUnlocked(j, c.id) || typeof n !== 'number' || !(n >= 1)) break; // arada boşluk olamaz
    j.stars[c.id] = Math.min(3, Math.floor(n));
  }
  if (Array.isArray(r.seen)) j.seen = r.seen.filter((x): x is string => typeof x === 'string').slice(-JOURNEY_SEEN_MAX);
  return j;
}

/** Bölümün maçı. Başkentler hazır yerleşir, oyuncu doğrudan ilk hamlesini yapar. */
export function newChapterGame(id: string, bannerId: string, seen: string[], lang: Lang): GameState {
  const chapter = CHAPTER_MAP[id]!;
  const level = JOURNEY_LEVELS[id];
  const g = newMatchState([bannerId], level.bots, level.botLevel, 'normal', chapter.rivals?.filter((b) => b !== bannerId));
  Object.assign(g, { chapter: id, maxRounds: level.rounds, usedQuestionIds: seen.filter((q) => levelOf(q)) });
  g.players.forEach((p, i) => {
    p.retreats = level.retreats;
    setCapital(g, p.id, chapter.seats?.[i] ?? getBanner(p.bannerId).home, lang);
  });
  g.phase = 'play';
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
  const fresh = new Set(g.usedQuestionIds);
  return {
    ...j,
    stars: n && isUnlocked(j, g.chapter) ? { ...j.stars, [g.chapter]: Math.max(n, j.stars[g.chapter] ?? 0) } : j.stars,
    seen: [...j.seen.filter((q) => !fresh.has(q)), ...g.usedQuestionIds].slice(-JOURNEY_SEEN_MAX),
  };
}
