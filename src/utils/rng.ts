/**
 * Oyun kurallarının tek şans kaynağı. Normalde Math.random'dır; arkadaş maçında
 * iki telefon aynı seed'le aynı zarı atsın diye withRng ile değiştirilir.
 */
export interface Rng { s: number }

let source: () => number = Math.random;
export const random = () => source();

/** mulberry32: küçük, hızlı ve her cihazda birebir aynı diziyi üretir. */
export function nextRandom(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** fn süresince (eşzamanlı) oyunun şansını bu üretece bağlar. */
export function withRng<T>(r: Rng, fn: () => T): T {
  const before = source;
  source = () => nextRandom(r);
  try { return fn(); } finally { source = before; }
}

/** Yanlı olmayan karıştırma; sort(() => rastgele) cihaza göre farklı sonuç verebilir. */
export function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** FNV-1a: kısa metinden 32 bitlik sayı. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
