/**
 * Çevrimiçi maçta hazır sözler ve baykuş ifadeleri. Serbest yazı yoktur: telefonlar yalnız sözün sırasını yollar,
 * herkes kendi dilinde görür. Listenin sırası değişirse eski sürümdeki oyuncu başka söz görür; yenileri sona eklenir.
 */
import { create } from 'zustand';
import type { Lang } from '../types';

export const PHRASES: Record<Lang, string>[] = [
  { tr: 'Selam!', en: 'Hello!' },
  { tr: 'Bol şans!', en: 'Good luck!' },
  { tr: 'Güzel hamle!', en: 'Nice move!' },
  { tr: 'Az kalsın!', en: 'So close!' },
  { tr: 'Geliyorum!', en: 'Here I come!' },
  { tr: 'Zor soruydu!', en: 'That was tough!' },
  { tr: 'Teşekkürler!', en: 'Thanks!' },
  { tr: 'Tebrikler!', en: 'Well played!' },
];
/** Resimdeki sırayla (public/sozler/baykus.webp, 3x3). */
export const OWLS: Record<Lang, string>[] = [
  { tr: 'Gülen baykuş', en: 'Laughing owl' }, { tr: 'Göz kırpan baykuş', en: 'Winking owl' }, { tr: 'Şaşkın baykuş', en: 'Amazed owl' },
  { tr: 'Kızgın baykuş', en: 'Angry owl' }, { tr: 'Üzgün baykuş', en: 'Sad owl' }, { tr: 'Uykulu baykuş', en: 'Sleepy owl' },
  { tr: 'Gururlu baykuş', en: 'Proud owl' }, { tr: 'Düşünen baykuş', en: 'Thinking owl' }, { tr: 'Selam veren baykuş', en: 'Waving owl' },
];
const COUNT = PHRASES.length + OWLS.length;
export const isWord = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < COUNT;
/** Sözün baykuş resmindeki sırası; yazıysa -1. */
export const owlOf = (word: number) => (word >= PHRASES.length ? word - PHRASES.length : -1);

/** İki söz arasında beklenen süre; sunucunun mesaj sınırını da korur. */
export const SAY_MS = 5000;
/** Karşıdan bundan sık gelen söz gösterilmez: değiştirilmiş bir uygulama ekranı doldurmasın. */
export const HEAR_MS = 3000;
export const SHOW_MS = 3800;

export interface Said { id: number; word: number }

const KEY = 'bilge-sancak-sozler-kapali';
const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
/** Rakiplerin sözlerini sessize alma; telefonda hatırlanır. */
export const useMuted = create<{ muted: boolean; toggle: () => void }>()((set, get) => ({
  muted: read(),
  toggle: () => {
    const muted = !get().muted;
    try { if (muted) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* yalnız bu oturumda geçerli olur */ }
    set({ muted });
  },
}));
