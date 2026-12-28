/** Fetih Yolculuğu'nun bölümleri: nerede geçer, kim nereden başlar. Zorluk sayıları config/gameBalance.ts içindedir. */
import type { Lang } from '../types';
import { REALM_REGIONS } from './regions';
import type { RegionTag } from './questions/journey';

export type ChapterId = 'ortadogu' | 'horasan' | 'anadolu' | 'kuzey' | 'avrupa' | 'cihan';

export interface Chapter {
  id: ChapterId;
  name: Record<Lang, string>;
  story: Record<Lang, string>;
  area: Set<string>; // oynanan bölgeler
  tag?: RegionTag; // soruların bölge etiketi; yoksa her bölgeden sorulur
  /** Oyuncunun ve rakiplerin önerilen başkentleri (en az üç komşulu, birbirinden uzak); oyuncu değiştirebilir. Yoksa herkes kendi tarihî topraklarında başlar. */
  seats?: string[];
  rivals?: string[]; // tercih sırası; oyuncunun devleti buradaysa sıradaki gelir. Yoksa rastgele
}

const realms = (...names: string[]) => new Set(names.flatMap((r) => REALM_REGIONS[r]));

export const CHAPTERS: Chapter[] = [
  {
    id: 'ortadogu', tag: 'ortadogu', name: { tr: 'Orta Doğu', en: 'Middle East' },
    story: { tr: 'Bağdat\'tan yola çık, Nil\'e uzanan yolu aç.', en: 'Set out from Baghdad and open the road to the Nile.' },
    area: realms('sham', 'iraq', 'arabia', 'nile'), seats: ['baghdad', 'said'], rivals: ['mamluk', 'safavid'],
  },
  {
    id: 'horasan', tag: 'horasan', name: { tr: 'Horasan', en: 'Khorasan' },
    story: { tr: 'İpek Yolu\'nun kervanları güçlü olanı izler.', en: 'The caravans of the Silk Road follow the strong.' },
    area: realms('persia', 'iraq', 'caucasus', 'arabia'), seats: ['isfahan', 'azerbaijan', 'yemen'], rivals: ['ottoman', 'mamluk', 'safavid'],
  },
  {
    id: 'anadolu', tag: 'anadolu', name: { tr: 'Anadolu ve Rumeli', en: 'Anatolia and Rumelia' },
    story: { tr: 'İki kıtanın kapısı tek sancak altında birleşsin.', en: 'Unite the gate of two continents under one banner.' },
    area: realms('anatolia', 'rumelia', 'steppe'), seats: ['central', 'albania', 'crimea'], rivals: ['habsburg', 'russia', 'ottoman'],
  },
  {
    id: 'kuzey', tag: 'kuzey', name: { tr: 'Kuzey Bozkırları', en: 'Northern Steppes' },
    story: { tr: 'Karlı ovalarda üç rakip seni bekliyor.', en: 'Three rivals await on the snowy plains.' },
    area: realms('rus', 'steppe', 'lehistan', 'scandinavia'), seats: ['kazan', 'sweden', 'poland', 'donbass'], rivals: ['france', 'habsburg', 'russia', 'ottoman'],
  },
  {
    id: 'avrupa', tag: 'avrupa', name: { tr: 'Avrupa', en: 'Europe' },
    story: { tr: 'Krallıkların en güçlüleri aynı masada.', en: 'The mightiest kingdoms share one table.' },
    area: realms('britain', 'iberia', 'france', 'germany', 'italy', 'rumelia', 'lehistan'),
    seats: ['castile', 'greece', 'switzerland', 'ireland', 'poland'], rivals: ['ottoman', 'habsburg', 'france', 'russia', 'mamluk'],
  },
  {
    id: 'cihan', name: { tr: 'Cihan Seferi', en: 'World Campaign' },
    story: { tr: 'Bütün harita, üç usta rakip. Son söz bilginin.', en: 'The whole map, three master rivals. Knowledge has the last word.' },
    area: new Set(Object.values(REALM_REGIONS).flat()),
  },
];

export const CHAPTER_MAP = Object.fromEntries(CHAPTERS.map((c) => [c.id, c])) as Record<string, Chapter | undefined>;
