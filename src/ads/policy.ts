/**
 * Ne zaman reklam gösterilir? Kural: oyuncuyu bölme.
 *  - Harita, soru ve düello sırasında hiçbir reklam yok; afiş (banner) ve açılış reklamı yok.
 *  - Ödüllü reklam yalnızca oyuncu isterse: maç başına en çok 3 ücretsiz joker.
 *  - Geçiş reklamı yalnızca maç bitip menüye dönerken ve seyrek.
 */
export const REWARDED_PER_MATCH = 3;
export const FIRST_FREE_MATCHES = 1; // yeni oyuncunun ilk maçı reklamsız
export const MIN_GAP_MS = 6 * 60_000;

export interface AdMemory {
  matches: number; // biten maç sayısı
  lastAdAt: number;
}

export function mayShowInterstitial(m: AdMemory, o: { now: number; watchedRewarded: boolean }): boolean {
  return !o.watchedRewarded // bu maçta kendi isteğiyle izlediyse ayrıca gösterme
    && m.matches > FIRST_FREE_MATCHES
    && o.now - m.lastAdAt >= MIN_GAP_MS;
}
